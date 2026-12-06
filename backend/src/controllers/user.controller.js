import User from "../models/User.js";
import { isAdminEmail } from "../utils/adminAccess.js";

const ALLOWED_THEMES = new Set([
  "light",
  "dark",
  "cosmic-gold",
  "emerald-sage",
  "crimson-velvet",
  "ocean-cyan",
]);

function computeIsAdmin(reqUser) {
  return Boolean(
    reqUser?.tokenVerified &&
      reqUser?.emailVerified &&
      isAdminEmail(reqUser?.email)
  );
}

function formatUserResponse(userDoc, isAdmin) {
  const userObj = userDoc.toObject();
  return {
    ...userObj,
    role: isAdmin ? "admin" : userObj.role === "admin" ? "student" : userObj.role,
    isAdmin,
  };
}

function sanitizePreferences(rawPrefs) {
  if (!rawPrefs || typeof rawPrefs !== "object" || Array.isArray(rawPrefs)) {
    return {};
  }

  const sanitized = {};

  if (typeof rawPrefs.university === "string" && rawPrefs.university.trim()) {
    sanitized.university = rawPrefs.university.trim().slice(0, 40);
  }
  if (typeof rawPrefs.course === "string" && rawPrefs.course.trim()) {
    sanitized.course = rawPrefs.course.trim().slice(0, 40);
  }
  if (typeof rawPrefs.branch === "string" && rawPrefs.branch.trim()) {
    sanitized.branch = rawPrefs.branch.trim().slice(0, 60);
  }
  if (rawPrefs.semester !== undefined && rawPrefs.semester !== null && rawPrefs.semester !== "") {
    let semNum = Number(rawPrefs.semester);
    if (!Number.isInteger(semNum) && typeof rawPrefs.semester === "string") {
      const match = rawPrefs.semester.match(/\d+/);
      if (match) semNum = Number(match[0]);
    }
    if (!Number.isInteger(semNum) || semNum < 1 || semNum > 8) {
      const err = new Error("preferences.semester must be an integer between 1 and 8.");
      err.status = 400;
      throw err;
    }
    sanitized.semester = semNum;
  }
  if (typeof rawPrefs.theme === "string" && ALLOWED_THEMES.has(rawPrefs.theme.trim())) {
    sanitized.theme = rawPrefs.theme.trim();
  }

  return sanitized;
}

async function upsertUserRecord({ uid, email, displayName, photoURL, isAdmin, preferences }) {
  const safePrefs = sanitizePreferences(preferences);
  const roleValue = isAdmin ? "admin" : "student";

  const setFields = {
    role: roleValue,
  };
  if (email) setFields.email = email.toLowerCase();
  if (displayName) setFields.displayName = displayName;
  if (photoURL) setFields.photoURL = photoURL;

  for (const [key, val] of Object.entries(safePrefs)) {
    setFields[`preferences.${key}`] = val;
  }

  const setOnInsertFields = {
    firebaseUid: uid,
    ...(!email ? { email: `${uid}@student.eduvault.io` } : {}),
    ...(!displayName ? { displayName: "EduVault Student" } : {}),
    ...(!photoURL ? { photoURL: "" } : {}),
    ...(safePrefs.university === undefined ? { "preferences.university": "RGPV" } : {}),
    ...(safePrefs.course === undefined ? { "preferences.course": "B.Tech" } : {}),
    ...(safePrefs.branch === undefined ? { "preferences.branch": "CSE" } : {}),
    ...(safePrefs.semester === undefined ? { "preferences.semester": 1 } : {}),
    ...(safePrefs.theme === undefined ? { "preferences.theme": "light" } : {}),
  };

  try {
    return await User.findOneAndUpdate(
      { firebaseUid: uid },
      {
        $set: setFields,
        $setOnInsert: setOnInsertFields,
      },
      { upsert: true, new: true, runValidators: true }
    );
  } catch (err) {
    // Retry once if two concurrent first-time sign-ins raced on upsert
    if (err?.code === 11000) {
      return await User.findOneAndUpdate(
        { firebaseUid: uid },
        { $set: setFields },
        { new: true, runValidators: true }
      );
    }
    throw err;
  }
}

export const syncUser = async (req, res, next) => {
  try {
    const { uid, email, displayName, photoURL } = req.user;
    const { preferences } = req.body;
    const isAdmin = computeIsAdmin(req.user);

    const user = await upsertUserRecord({
      uid,
      email,
      displayName,
      photoURL,
      isAdmin,
      preferences,
    });

    return res.status(200).json({
      success: true,
      message: "User synchronized successfully",
      data: formatUserResponse(user, isAdmin),
    });
  } catch (error) {
    next(error);
  }
};

export const getProfile = async (req, res, next) => {
  try {
    const user = await User.findOne({ firebaseUid: req.user.uid });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User profile not found. Please sync user first.",
      });
    }

    const isAdmin = computeIsAdmin(req.user);
    return res.status(200).json({
      success: true,
      data: formatUserResponse(user, isAdmin),
    });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const { displayName, preferences } = req.body;
    const isAdmin = computeIsAdmin(req.user);

    const cleanDisplayName =
      typeof displayName === "string" && displayName.trim()
        ? displayName.trim().slice(0, 80)
        : undefined;

    const user = await upsertUserRecord({
      uid: req.user.uid,
      email: req.user.email,
      displayName: cleanDisplayName,
      photoURL: req.user.photoURL,
      isAdmin,
      preferences,
    });

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: formatUserResponse(user, isAdmin),
    });
  } catch (error) {
    next(error);
  }
};
