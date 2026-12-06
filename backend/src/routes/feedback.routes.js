import { Router } from "express";
import {
  submitFeedback,
  getFeedbacks,
  getAdminFeedbacks,
  updateFeedback,
  deleteFeedback,
} from "../controllers/feedback.controller.js";
import { requireAuth, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/admin/all", requireAuth, requireAdmin, getAdminFeedbacks);
router.get("/", requireAuth, getFeedbacks);
router.post("/", requireAuth, submitFeedback);
router.put("/:id", requireAuth, updateFeedback);
router.delete("/:id", requireAuth, deleteFeedback);

export default router;
