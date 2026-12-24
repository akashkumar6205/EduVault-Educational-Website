import { Router } from "express";
import {
  getMaterials,
  getAdminMaterials,
  getMaterialById,
  streamMaterialPdf,
  uploadMaterial,
  updateMaterial,
  incrementView,
  incrementDownload,
  deleteMaterial,
} from "../controllers/material.controller.js";
import { requireAuth, requireAdmin } from "../middlewares/auth.middleware.js";
import upload from "../middlewares/upload.middleware.js";

const router = Router();

// Admin-only management routes (placed before /:id to avoid route conflict)
router.get("/admin/all", requireAuth, requireAdmin, getAdminMaterials);
router.post("/upload", requireAuth, requireAdmin, upload.single("file"), uploadMaterial);
router.put("/:id", requireAuth, requireAdmin, upload.single("file"), updateMaterial);
router.patch("/:id", requireAuth, requireAdmin, upload.single("file"), updateMaterial);
router.delete("/:id", requireAuth, requireAdmin, deleteMaterial);

// Public routes
router.get("/", getMaterials);
router.get("/:id/stream", streamMaterialPdf);
router.get("/:id", getMaterialById);
router.post("/:id/view", incrementView);
router.post("/:id/download", incrementDownload);

export default router;
