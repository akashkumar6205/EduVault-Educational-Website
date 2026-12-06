import mongoose from "mongoose";
import Bookmark from "../models/Bookmark.js";

const VALID_BOOKMARK_TYPES = new Set(["notes", "pyq", "important", "syllabus"]);
const MAX_SYNC_BOOKMARKS = 200;

/**
 * Get all bookmarks for the logged-in user
 */
export const getUserBookmarks = async (req, res, next) => {
  try {
    const userId = req.user.uid;
    const { type } = req.query;

    const query = { userId };
    if (type && type !== "all") {
      if (!VALID_BOOKMARK_TYPES.has(type)) {
        return res.status(400).json({
          success: false,
          message: "Invalid bookmark type filter",
        });
      }
      query.type = type;
    }

    const bookmarks = await Bookmark.find(query).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: bookmarks.length,
      data: bookmarks,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Toggle bookmark (add if absent, remove if present)
 */
export const toggleBookmark = async (req, res, next) => {
  try {
    const userId = req.user.uid;
    const {
      id: bookmarkKey,
      type = "notes",
      categoryLabel = "Handwritten Notes",
      title,
      subject = "",
      subjectCode = "",
      semester = "",
      branch = "",
      university = "RGPV",
      unit = "",
      description = "",
      author = "",
      year = "",
      frequency = "",
      pages = "",
      fileUrl = "",
      materialId = null,
    } = req.body;

    if (!bookmarkKey || typeof bookmarkKey !== "string" || !bookmarkKey.trim()) {
      return res.status(400).json({
        success: false,
        message: "Bookmark ID (id) is required",
      });
    }

    const normalizedType = VALID_BOOKMARK_TYPES.has(type) ? type : "notes";
    const cleanKey = bookmarkKey.trim();

    const existing = await Bookmark.findOne({ userId, bookmarkKey: cleanKey });

    if (existing) {
      await Bookmark.deleteOne({ _id: existing._id });
      return res.status(200).json({
        success: true,
        bookmarked: false,
        message: "Bookmark removed successfully",
      });
    }

    const validMaterialId =
      materialId && mongoose.Types.ObjectId.isValid(materialId) ? materialId : null;

    try {
      const newBookmark = await Bookmark.create({
        userId,
        bookmarkKey: cleanKey,
        type: normalizedType,
        categoryLabel,
        title: title || cleanKey,
        subject,
        subjectCode,
        semester,
        branch,
        university,
        unit,
        description,
        author,
        year,
        frequency,
        pages,
        fileUrl,
        materialId: validMaterialId,
      });

      return res.status(201).json({
        success: true,
        bookmarked: true,
        message: "Bookmark added successfully",
        data: newBookmark,
      });
    } catch (createErr) {
      if (createErr?.code === 11000) {
        const raced = await Bookmark.findOne({ userId, bookmarkKey: cleanKey });
        return res.status(200).json({
          success: true,
          bookmarked: Boolean(raced),
          message: "Bookmark already saved",
          data: raced,
        });
      }
      throw createErr;
    }
  } catch (error) {
    next(error);
  }
};

/**
 * Clear all bookmarks for user
 */
export const clearUserBookmarks = async (req, res, next) => {
  try {
    const userId = req.user.uid;
    await Bookmark.deleteMany({ userId });

    return res.status(200).json({
      success: true,
      message: "All bookmarks cleared successfully",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Sync bulk bookmarks (e.g. migrate localStorage bookmarks on login)
 */
export const syncBookmarks = async (req, res, next) => {
  try {
    const userId = req.user.uid;
    const { bookmarks = [] } = req.body;

    if (!Array.isArray(bookmarks)) {
      return res.status(400).json({
        success: false,
        message: "bookmarks must be an array",
      });
    }

    if (bookmarks.length > MAX_SYNC_BOOKMARKS) {
      return res.status(400).json({
        success: false,
        message: `Cannot sync more than ${MAX_SYNC_BOOKMARKS} bookmarks at once.`,
      });
    }

    const ops = bookmarks
      .filter((item) => item && typeof item.id === "string" && item.id.trim())
      .map((item) => {
        const cleanKey = item.id.trim();
        const normalizedType = VALID_BOOKMARK_TYPES.has(item.type) ? item.type : "notes";
        const validMaterialId =
          item.materialId && mongoose.Types.ObjectId.isValid(item.materialId)
            ? item.materialId
            : null;

        return {
          updateOne: {
            filter: { userId, bookmarkKey: cleanKey },
            update: {
              $set: {
                userId,
                bookmarkKey: cleanKey,
                type: normalizedType,
                categoryLabel: item.categoryLabel || "Handwritten Notes",
                title: item.title || cleanKey,
                subject: item.subject || "",
                subjectCode: item.subjectCode || "",
                semester: item.semester || "",
                branch: item.branch || "",
                university: item.university || "RGPV",
                unit: item.unit || "",
                description: item.description || "",
                author: item.author || "",
                year: item.year || "",
                frequency: item.frequency || "",
                pages: item.pages || "",
                fileUrl: item.fileUrl || "",
                materialId: validMaterialId,
              },
            },
            upsert: true,
          },
        };
      });

    if (ops.length > 0) {
      await Bookmark.bulkWrite(ops, { ordered: false });
    }

    const currentList = await Bookmark.find({ userId }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Bookmarks synchronized successfully",
      count: currentList.length,
      data: currentList,
    });
  } catch (error) {
    next(error);
  }
};
