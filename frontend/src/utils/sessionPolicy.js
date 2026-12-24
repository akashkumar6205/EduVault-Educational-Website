export const SESSION_DURATION_DAYS = 7;
export const SESSION_DURATION_MS = SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000;
export const SESSION_STORAGE_KEY = "eduvault_session_started_at";
export const SESSION_EXPIRED_EVENT = "eduvault_session_expired";
export const SESSION_EXPIRED_MESSAGE =
  "Your 7-day session has expired. Please sign in again with Google.";

function readStoredSession(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.uid === "string" &&
      typeof parsed.signedInAt === "number" &&
      Number.isFinite(parsed.signedInAt)
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage read/parse errors
  }
  return null;
}

export function recordSessionStart(
  uid,
  signedInAt = Date.now(),
  storage = typeof localStorage !== "undefined" ? localStorage : null
) {
  if (!uid || !storage) return;
  const safeTime = Number.isFinite(signedInAt) ? signedInAt : Date.now();
  try {
    storage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ uid, signedInAt: safeTime })
    );
  } catch {
    // Ignore storage write errors
  }
}

export function clearSessionStart(
  storage = typeof localStorage !== "undefined" ? localStorage : null
) {
  if (!storage) return;
  try {
    storage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage remove errors
  }
}

/**
 * Resolves the authoritative sign-in timestamp (ms) for a Firebase user.
 * Prefers Firebase's server-issued `metadata.lastSignInTime` and falls back to
 * `localStorage` for the matching UID.
 */
export function getSessionStartMs(
  firebaseUser,
  nowMs = Date.now(),
  storage = typeof localStorage !== "undefined" ? localStorage : null
) {
  if (!firebaseUser?.uid) return null;

  const lastSignInStr = firebaseUser?.metadata?.lastSignInTime;
  const parsedLastSignIn = lastSignInStr ? Date.parse(lastSignInStr) : NaN;
  if (Number.isFinite(parsedLastSignIn) && parsedLastSignIn > 0) {
    return parsedLastSignIn;
  }

  const stored = readStoredSession(storage);
  if (stored && stored.uid === firebaseUser.uid) {
    return stored.signedInAt;
  }

  recordSessionStart(firebaseUser.uid, nowMs, storage);
  return nowMs;
}

export function getSessionRemainingMs(
  firebaseUser,
  nowMs = Date.now(),
  storage = typeof localStorage !== "undefined" ? localStorage : null
) {
  const startMs = getSessionStartMs(firebaseUser, nowMs, storage);
  if (startMs === null) return 0;
  return startMs + SESSION_DURATION_MS - nowMs;
}

export function isSessionExpired(
  firebaseUser,
  nowMs = Date.now(),
  storage = typeof localStorage !== "undefined" ? localStorage : null
) {
  if (!firebaseUser) return false;
  return getSessionRemainingMs(firebaseUser, nowMs, storage) <= 0;
}
