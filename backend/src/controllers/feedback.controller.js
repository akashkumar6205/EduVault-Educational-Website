import mongoose from "mongoose";
import Feedback from "../models/Feedback.js";

/**
 * Submit Feedback (for authenticated user)
 */
export const submitFeedback = async (req, res, next) => {
  try {
    const { rating, comments } = req.body;
    const userId = req.user?.uid;
    const userName = req.user?.displayName || req.body.userName || "Student User";
    const userEmail = req.user?.email || req.body.userEmail || "student@eduvault.io";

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
