import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import { auth, googleProvider } from "../config/firebase";
import { syncUserProfile } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [dbUser, setDbUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [roleLoading, setRoleLoading] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState(null);

  const syncRoleFromBackend = useCallback(async (firebaseUser) => {
    if (!firebaseUser) {
      setDbUser(null);
      setRoleLoading(false);
      return null;
    }

    setRoleLoading(true);
    try {
      const response = await syncUserProfile();
      const profile = response?.data || null;
      setDbUser(profile);
      return profile;
    } catch (syncErr) {
      console.warn("[AuthContext] Could not sync user role with backend:", syncErr?.message);
      setDbUser(null);
      return null;
    } finally {
      setRoleLoading(false);
    }
  }, []);

  useEffect(() => {
    // Check if user is returning from a redirect sign-in
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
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
  }, [syncRoleFromBackend]);

  const signInWithGoogle = async () => {
    setSigningIn(true);
    setError(null);

    try {
      const result = await signInWithPopup(auth, googleProvider);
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
  };

  const logout = async () => {
    setError(null);
    try {
      await signOut(auth);
      setUser(null);
      setDbUser(null);
    } catch (err) {
      console.error("Sign-out error:", err);
      setError(err.message || "Failed to sign out.");
      throw err;
    }
  };

  const clearError = () => setError(null);

  const isAdmin = Boolean(dbUser?.isAdmin || dbUser?.role === "admin");

  const value = {
    user,
    dbUser,
    isAdmin,
    loading,
    roleLoading,
    signingIn,
    error,
    signInWithGoogle,
    logout,
    clearError,
    refreshUserProfile: () => syncRoleFromBackend(auth.currentUser),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
