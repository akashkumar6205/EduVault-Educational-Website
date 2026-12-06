import mongoose from "mongoose";
import Feedback from "../models/Feedback.js";

/**
 * Submit Feedback (for authenticated user, strictly 1 review per user)
 */
export const submitFeedback = async (req, res, next) => {
  try {
    const { rating, comments } = req.body;
    const userId = req.user?.uid;
    const userName = req.user?.displayName || "Student User";
    const userEmail = req.user?.email || `${userId}@student.eduvault.io`;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to submit feedback.",
      });
    }

    const numericRating = Number(rating);
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({
        success: false,
        message: "Rating must be a number between 1 and 5",
      });
    }

    if (!comments || comments.trim().length < 5) {
      return res.status(400).json({
        success: false,
        message: "Comments must be at least 5 characters long",
      });
    }

    const existing = await Feedback.findOne({ userId });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "You have already submitted a review. Please edit or delete your existing review.",
      });
    }

    const feedback = await Feedback.create({
      userId,
      userName,
      userEmail,
      rating: numericRating,
      comments: comments.trim(),
    });

    return res.status(201).json({
      success: true,
      message: "Feedback submitted successfully. Thank you for your review!",
      data: feedback,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You have already submitted a review. Please edit or delete your existing review.",
      });
    }
    next(error);
  }
};

/**
 * Get only the authenticated user's own feedback reviews
 */
export const getFeedbacks = async (req, res, next) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required to view your feedback.",
      });
    }

    const feedbacks = await Feedback.find({ userId }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: feedbacks,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get all user feedbacks with summary stats (Admin-only)
 */
export const getAdminFeedbacks = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const skip = (page - 1) * limit;

    const [feedbacks, total, statsResult] = await Promise.all([
      Feedback.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
      Feedback.countDocuments(),
      Feedback.aggregate([
        {
          $group: {
            _id: null,
            avgRating: { $avg: "$rating" },
            totalReviews: { $sum: 1 },
          },
        },
      ]),
    ]);

    const avgRating =
      statsResult[0]?.avgRating !== undefined
        ? Number(statsResult[0].avgRating.toFixed(1))
        : 0;

    return res.status(200).json({
      success: true,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      stats: {
        totalReviews: total,
        avgRating,
      },
      data: feedbacks,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update a feedback review owned by the authenticated user
 */
export const updateFeedback = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rating, comments } = req.body;
    const userId = req.user?.uid;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid feedback ID.",
      });
    }

    const numericRating = Number(rating);
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({
        success: false,
        message: "Rating must be a number between 1 and 5",
      });
    }

    if (!comments || comments.trim().length < 5) {
      return res.status(400).json({
        success: false,
        message: "Comments must be at least 5 characters long",
      });
    }

    const updated = await Feedback.findOneAndUpdate(
      { _id: id, userId },
      {
        rating: numericRating,
        comments: comments.trim(),
      },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Feedback not found or you do not have permission to edit it.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Feedback updated successfully.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete a feedback review owned by the authenticated user
 */
export const deleteFeedback = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user?.uid;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid feedback ID.",
      });
    }

    const deleted = await Feedback.findOneAndDelete({ _id: id, userId });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Feedback not found or you do not have permission to delete it.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Feedback deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};
