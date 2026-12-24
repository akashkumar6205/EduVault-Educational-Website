import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import { auth, googleProvider } from "../config/firebase";
import { syncUserProfile } from "../services/api";
import { setActiveBookmarkUser, syncBookmarksForUser } from "../utils/bookmarkStorage";
import {
  SESSION_EXPIRED_EVENT,
  SESSION_EXPIRED_MESSAGE,
  clearSessionStart,
  getSessionRemainingMs,
  getSessionStartMs,
  isSessionExpired,
  recordSessionStart,
} from "../utils/sessionPolicy";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [dbUser, setDbUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [roleLoading, setRoleLoading] = useState(false);
  const [roleSyncError, setRoleSyncError] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState(null);
  const syncInFlightRef = useRef({ uid: null, promise: null });
  const expiryLogoutInFlightRef = useRef(false);

  const clearClientSessionState = useCallback(() => {
    setUser(null);
    setDbUser(null);
    setRoleSyncError(null);
    setActiveBookmarkUser(null);
    clearSessionStart();
    try {
      localStorage.removeItem("eduvault_current_path");
      localStorage.removeItem("eduvault_current_view");
      sessionStorage.removeItem("eduvault_pending_guest_action");
    } catch (_) {}
  }, []);

  const performAutoLogout = useCallback(
    async (message = SESSION_EXPIRED_MESSAGE) => {
      if (expiryLogoutInFlightRef.current) return;
      expiryLogoutInFlightRef.current = true;
      try {
        await signOut(auth);
      } catch (err) {
        console.warn("[AuthContext] Auto-logout signOut warning:", err?.message || err);
      } finally {
        clearClientSessionState();
        setError(message);
        setLoading(false);
        setRoleLoading(false);
        expiryLogoutInFlightRef.current = false;
      }
    },
    [clearClientSessionState]
  );

  const syncRoleFromBackend = useCallback(async (firebaseUser, forceRefresh = false) => {
    if (!firebaseUser) {
      setDbUser(null);
      setRoleSyncError(null);
      setRoleLoading(false);
      setActiveBookmarkUser(null);
      syncInFlightRef.current = { uid: null, promise: null };
      return null;
    }

    if (
      !forceRefresh &&
      syncInFlightRef.current.uid === firebaseUser.uid &&
      syncInFlightRef.current.promise
    ) {
      return syncInFlightRef.current.promise;
    }

    setRoleLoading(true);
    setRoleSyncError(null);
    setActiveBookmarkUser(firebaseUser.uid);

    const runSync = async () => {
      try {
        let lastErr = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const shouldForceTokenRefresh = forceRefresh || attempt > 0;
            const idToken = await firebaseUser.getIdToken(shouldForceTokenRefresh);
            const response = await syncUserProfile({}, idToken);
            const profile = response?.data || null;
            setDbUser(profile);
            setRoleSyncError(null);
            // Sync user-scoped bookmarks in background after profile sync
            syncBookmarksForUser(firebaseUser.uid).catch(() => {});
            return profile;
          } catch (syncErr) {
            lastErr = syncErr;
            const status = syncErr?.response?.status;
            if (status === 403 || attempt === 1) {
              break;
            }
            await new Promise((resolve) => setTimeout(resolve, 700));
          }
        }
        console.warn("[AuthContext] Could not sync user role with backend:", lastErr?.message);
        setRoleSyncError(lastErr?.response?.data?.message || lastErr?.message || "Sync failed");
        setDbUser(null);
        // Still load user's local/server bookmarks if possible
        syncBookmarksForUser(firebaseUser.uid).catch(() => {});
        return null;
      } finally {
        if (syncInFlightRef.current.uid === firebaseUser.uid) {
          syncInFlightRef.current = { uid: null, promise: null };
        }
        setRoleLoading(false);
      }
    };

    const promise = runSync();
    syncInFlightRef.current = { uid: firebaseUser.uid, promise };
    return promise;
  }, []);

  useEffect(() => {
    // Check if user is returning from a redirect sign-in
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          recordSessionStart(result.user.uid, Date.now());
          setUser(result.user);
        }
      })
      .catch((err) => {
        console.error("Redirect result error:", err);
        if (err.code && err.code !== "auth/credential-already-in-use") {
          if (err.code === "auth/configuration-not-found") {
            setError(
              "Google Sign-in is not enabled in your Firebase project. Please enable 'Google' under Authentication > Sign-in method in Firebase Console."
            );
          } else {
            setError(err.message);
          }
        }
      });

    // Listen for auth state changes
    const unsubscribe = onAuthStateChanged(
      auth,
      async (currentUser) => {
        if (currentUser && isSessionExpired(currentUser)) {
          await performAutoLogout();
          return;
        }
        if (currentUser) {
          const startMs = getSessionStartMs(currentUser);
          if (startMs) {
            recordSessionStart(currentUser.uid, startMs);
          }
        } else {
          clearSessionStart();
        }
        setUser(currentUser);
        setLoading(false);
        await syncRoleFromBackend(currentUser);
      },
      (err) => {
        console.error("Auth state error:", err);
        setError(err.message);
        setDbUser(null);
        setLoading(false);
        setRoleLoading(false);
      }
    );

    return () => unsubscribe();
  }, [syncRoleFromBackend, performAutoLogout]);

  // Enforce fixed 7-day auto-logout while session is active, on tab wake-up, and on 401 expiry events
  useEffect(() => {
    if (!user) return;

    const checkSessionValidity = () => {
      if (isSessionExpired(user)) {
        performAutoLogout();
        return true;
      }
      return false;
    };

    if (checkSessionValidity()) return;

    const remainingMs = getSessionRemainingMs(user);
    // Clamp timer delay safely inside 32-bit signed int max (~24.8 days)
    const timeoutDelay = Math.max(0, Math.min(remainingMs, 2147483647));
    const timer = setTimeout(() => {
      checkSessionValidity();
    }, timeoutDelay);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "hidden") return;
      checkSessionValidity();
    };

    const handleBackendSessionExpired = () => {
      performAutoLogout();
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener(SESSION_EXPIRED_EVENT, handleBackendSessionExpired);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleBackendSessionExpired);
    };
  }, [user, performAutoLogout]);

  // Retry backend role sync automatically when connection/tab recovers after a failed sync
  useEffect(() => {
    if (!user || dbUser || roleLoading) return;

    const handleRetry = () => {
      if (auth.currentUser && !syncInFlightRef.current.promise) {
        syncRoleFromBackend(auth.currentUser, true);
      }
    };

    window.addEventListener("focus", handleRetry);
    window.addEventListener("online", handleRetry);
    return () => {
      window.removeEventListener("focus", handleRetry);
      window.removeEventListener("online", handleRetry);
    };
  }, [user, dbUser, roleLoading, syncRoleFromBackend]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setError(null);

    try {
      const result = await signInWithPopup(auth, googleProvider);
      recordSessionStart(result.user.uid, Date.now());
      setUser(result.user);
      setSigningIn(false);
      await syncRoleFromBackend(result.user);
      return result.user;
    } catch (err) {
      console.error("Google sign-in error:", err);

      if (err.code === "auth/popup-blocked") {
        console.warn("Popup blocked by browser. Automatically falling back to redirect flow...");
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          console.error("Redirect fallback failed:", redirectErr);
          setError(
            "Popup was blocked by your browser. Please allow popups for this site in your address bar, or try again."
          );
          setSigningIn(false);
          throw redirectErr;
        }
      } else if (err.code === "auth/popup-closed-by-user") {
        setError("Sign-in was cancelled (popup closed).");
        setSigningIn(false);
      } else if (err.code === "auth/unauthorized-domain") {
        const currentHost = typeof window !== "undefined" ? window.location.hostname : "your current domain";
        setError(
          `Current domain '${currentHost}' is not authorized in Firebase Console. Please click 'Add domain' and add '${currentHost}' to Authorized Domains in Firebase Authentication Settings.`
        );
        setSigningIn(false);
      } else if (err.code === "auth/configuration-not-found") {
        setError(
          "Google Sign-in is not enabled in your Firebase project. Please enable 'Google' under Authentication > Sign-in method in Firebase Console."
        );
        setSigningIn(false);
      } else {
        setError(err.message || "Failed to sign in with Google.");
        setSigningIn(false);
      }
      throw err;
    }
  }, [syncRoleFromBackend]);

  const logout = useCallback(async () => {
    setError(null);
    try {
      await signOut(auth);
      clearClientSessionState();
    } catch (err) {
      console.error("Sign-out error:", err);
      setError(err.message || "Failed to sign out.");
      throw err;
    }
  }, [clearClientSessionState]);

  const clearError = useCallback(() => setError(null), []);
  const refreshUserProfile = useCallback(
    () => syncRoleFromBackend(auth.currentUser, true),
    [syncRoleFromBackend]
  );

  const isAdmin = Boolean(dbUser?.isAdmin || dbUser?.role === "admin");

  const value = useMemo(
    () => ({
      user,
      dbUser,
      isAdmin,
      loading,
      roleLoading,
      roleSyncError,
      signingIn,
      error,
      signInWithGoogle,
      logout,
      clearError,
      refreshUserProfile,
    }),
    [
      user,
      dbUser,
      isAdmin,
      loading,
      roleLoading,
      roleSyncError,
      signingIn,
      error,
      signInWithGoogle,
      logout,
      clearError,
      refreshUserProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
