import {
  isFirebaseAdminConfigured,
  verifyFirebaseIdToken,
} from "../config/firebaseAdmin.js";
import { isAdminEmail } from "../utils/adminAccess.js";

export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

export function isDecodedTokenSessionExpired(decoded, nowSeconds = Math.floor(Date.now() / 1000)) {
  const authTime = Number(decoded?.auth_time);
  if (!Number.isFinite(authTime) || authTime <= 0) {
    return false;
  }
  return nowSeconds - authTime >= SESSION_MAX_AGE_SECONDS;
}

function extractBearerToken(authHeader) {
  if (typeof authHeader !== "string") return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

function isDevAuthAllowed() {
  return process.env.NODE_ENV === "development" && process.env.ALLOW_DEV_AUTH === "true";
}

function buildDevUser(headers) {
  const devUserId = headers["x-user-id"];
  if (!devUserId || typeof devUserId !== "string" || !devUserId.trim()) {
    return null;
  }
  return {
    uid: devUserId.trim(),
    email: typeof headers["x-user-email"] === "string" ? headers["x-user-email"].trim() : "",
    emailVerified: false,
    displayName:
      typeof headers["x-user-name"] === "string" && headers["x-user-name"].trim()
        ? headers["x-user-name"].trim()
        : "EduVault Student",
    photoURL: "",
    tokenVerified: false,
  };
}

function mapDecodedTokenToUser(decoded) {
  return {
    uid: decoded.uid || decoded.user_id || decoded.sub,
    email: decoded.email || "",
    emailVerified: decoded.email_verified === true,
    displayName: decoded.name || decoded.displayName || "",
    photoURL: decoded.picture || "",
    tokenVerified: true,
  };
}

/**
 * Authentication Middleware
 * Cryptographically verifies Firebase ID tokens via Firebase Admin SDK.
 * Unverified JWT parsing is disabled; dev header fallback requires explicit
 * NODE_ENV=development and ALLOW_DEV_AUTH=true.
 */
export const requireAuth = async (req, res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);

    if (!token) {
      if (isDevAuthAllowed()) {
        const devUser = buildDevUser(req.headers);
        if (devUser) {
          req.user = devUser;
          return next();
        }
      }

      return res.status(401).json({
        success: false,
        message: "Authentication required. Please provide a valid Bearer token.",
      });
    }

    if (!isFirebaseAdminConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Authentication service is not configured.",
      });
    }

    const decoded = await verifyFirebaseIdToken(token);
    if (isDecodedTokenSessionExpired(decoded)) {
      return res.status(401).json({
        success: false,
        code: "SESSION_EXPIRED",
        message: "Session expired after 7 days. Please sign in again with Google.",
      });
    }

    const mappedUser = mapDecodedTokenToUser(decoded);
    if (!mappedUser.uid) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
      });
    }

    req.user = mappedUser;
    return next();
  } catch (_) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token.",
    });
  }
};

/**
 * Optional Auth Middleware
 * Verifies Bearer token if present and populates req.user,
 * but allows unauthenticated requests to proceed with req.user unset.
 */
export const optionalAuth = async (req, res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);

    if (token) {
      if (isFirebaseAdminConfigured()) {
        const decoded = await verifyFirebaseIdToken(token);
        if (!isDecodedTokenSessionExpired(decoded)) {
          const mappedUser = mapDecodedTokenToUser(decoded);
          if (mappedUser.uid) {
            req.user = mappedUser;
          }
        }
      }
      return next();
    }

    if (isDevAuthAllowed()) {
      const devUser = buildDevUser(req.headers);
      if (devUser) {
        req.user = devUser;
      }
    }
  } catch (_) {
    // Ignore invalid/expired optional tokens; keep req.user unset
  }

  return next();
};

/**
 * Admin Authorization Middleware
 * Strictly requires a cryptographically verified Firebase token whose verified email
 * matches ADMIN_EMAILS / ADMIN_EMAIL in backend .env.
 */
export const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  if (!req.user.tokenVerified || !req.user.emailVerified) {
    return res.status(403).json({
      success: false,
      message: "Admin access requires a verified Firebase sign-in session.",
    });
  }

  if (!isAdminEmail(req.user.email)) {
    return res.status(403).json({
      success: false,
      message: "Access denied. Only configured admin accounts can manage resources.",
    });
  }

  return next();
};
