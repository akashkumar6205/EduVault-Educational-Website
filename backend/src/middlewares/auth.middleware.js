import {
  isFirebaseAdminConfigured,
  verifyFirebaseIdToken,
} from "../config/firebaseAdmin.js";
import { isAdminEmail } from "../utils/adminAccess.js";

function mapDecodedTokenToUser(decoded) {
  return {
    uid: decoded.uid || decoded.user_id || decoded.sub,
    email: decoded.email || "",
    emailVerified: decoded.email_verified !== false,
    displayName: decoded.name || decoded.displayName || "",
    photoURL: decoded.picture || "",
    tokenVerified: true,
  };
}

function parseUnverifiedJwt(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const payload = JSON.parse(Buffer.from(parts[1], "base64").toString("utf-8"));
  return {
    uid: payload.user_id || payload.sub || payload.uid,
    email: payload.email || "",
    emailVerified: false,
    displayName: payload.name || payload.displayName || "",
    photoURL: payload.picture || "",
    tokenVerified: false,
  };
}

/**
 * Authentication Middleware
 * Verifies Firebase ID tokens via Firebase Admin SDK when configured.
 * Dev header fallback (`x-user-id`) is only permitted for non-admin routes in non-production.
 */
export const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const devUserId = req.headers["x-user-id"];

    if (!authHeader && !devUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please provide a valid Bearer token or sign in.",
      });
    }

    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();

      if (isFirebaseAdminConfigured()) {
        const decoded = await verifyFirebaseIdToken(token);
        req.user = mapDecodedTokenToUser(decoded);
        return next();
      }

      if (process.env.NODE_ENV !== "production") {
        const parsed = parseUnverifiedJwt(token);
        if (parsed?.uid) {
          req.user = parsed;
          return next();
        }
      }

      return res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token.",
      });
    }

    if (devUserId && process.env.NODE_ENV !== "production") {
      req.user = {
        uid: devUserId,
        email: req.headers["x-user-email"] || "student@eduvault.io",
        emailVerified: false,
        displayName: req.headers["x-user-name"] || "EduVault Student",
        tokenVerified: false,
      };
      return next();
    }

    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token.",
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Authentication failed",
      error: error.message,
    });
  }
};

/**
 * Optional Auth Middleware
 * Populates req.user if present, but does not block the request if absent.
 */
export const optionalAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const devUserId = req.headers["x-user-id"];

  if (authHeader && authHeader.startsWith("Bearer ")) {
    try {
      const token = authHeader.slice(7).trim();
      if (isFirebaseAdminConfigured()) {
        const decoded = await verifyFirebaseIdToken(token);
        req.user = mapDecodedTokenToUser(decoded);
      } else if (process.env.NODE_ENV !== "production") {
        const parsed = parseUnverifiedJwt(token);
        if (parsed?.uid) req.user = parsed;
      }
    } catch (_) {}
  } else if (devUserId && process.env.NODE_ENV !== "production") {
    req.user = {
      uid: devUserId,
      email: req.headers["x-user-email"] || "student@eduvault.io",
      emailVerified: false,
      displayName: req.headers["x-user-name"] || "EduVault Student",
      tokenVerified: false,
    };
  }

  next();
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
