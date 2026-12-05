import { Router } from "express";
import { getAuthParameters } from "../controllers/imagekit.controller.js";
import { requireAuth, requireAdmin } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/auth", requireAuth, requireAdmin, getAuthParameters);

export default router;
