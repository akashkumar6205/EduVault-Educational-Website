import fs from "fs";
import crypto from "crypto";
import { Readable } from "stream";
import mongoose from "mongoose";
import Material from "../models/Material.js";
import { getImageKitInstance } from "../config/imagekit.js";

const VALID_RESOURCE_TYPES = new Set([
  "handwritten-notes",
  "pyq",
  "syllabus",
  "unit-wise-important",
]);

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function validateHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    const err = new Error("Invalid fileUrl. Must be a valid http or https URL.");
    err.status = 400;
    throw err;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    const err = new Error("Invalid fileUrl protocol. Only http and https URLs are allowed.");
    err.status = 400;
    throw err;
  }
  return parsed.toString();
}

function parsePagination(queryParams, defaultLimit = 20) {
  const page = Math.max(1, parseInt(queryParams.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(queryParams.limit, 10) || defaultLimit));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

function cleanupTempFile(filePath) {
  if (!filePath) return;
  fs.promises.unlink(filePath).catch(() => {});
}

function parseBooleanFlag(value, defaultValue = true) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
  }
  return defaultValue;
}

async function deleteImageKitFileSafely(fileId) {
  if (!fileId || fileId.startsWith("file_")) return;
  const imagekit = getImageKitInstance();
  if (!imagekit) return;

  try {
    await imagekit.deleteFile(fileId);
  } catch (ikErr) {
    console.warn("[ImageKit Warning] Could not delete file from ImageKit:", ikErr.message);
  }
}

async function resolveUploadedFileData({
  reqFile,
  fileUrl,
  customFileId,
  fileName,
  resourceType,
  branch,
  subjectCode,
}) {
  if (reqFile) {
    try {
      const imagekit = getImageKitInstance();
      if (!imagekit) {
        const err = new Error("File storage (ImageKit) is not configured on the server.");
        err.status = 503;
        throw err;
      }

      const folder = `/eduvault/${resourceType}/${branch.toLowerCase()}/${subjectCode.toLowerCase()}`;
      const fileSource = reqFile.path
        ? fs.createReadStream(reqFile.path)
        : reqFile.buffer.toString("base64");

      const uploadResponse = await imagekit.upload({
        file: fileSource,
        fileName: `${Date.now()}_${reqFile.originalname}`,
        folder,
        useUniqueFileName: true,
      });

      return {
        fileId: uploadResponse.fileId,
        url: uploadResponse.url,
        thumbnailUrl: uploadResponse.thumbnailUrl || uploadResponse.url,
        fileName: uploadResponse.name,
        fileType: uploadResponse.fileType || "pdf",
        sizeBytes: uploadResponse.size,
        pagesCount: 1,
      };
    } finally {
      cleanupTempFile(reqFile.path);
    }
  }

  if (fileUrl && fileUrl.trim()) {
    const validatedUrl = validateHttpUrl(fileUrl);
    return {
      fileId: customFileId || `file_${crypto.randomUUID()}`,
      url: validatedUrl,
      thumbnailUrl: validatedUrl,
      fileName: fileName || validatedUrl.split("/").pop()?.split("?")[0] || "document.pdf",
      fileType: "pdf",
      sizeBytes: 0,
      pagesCount: 1,
    };
  }

  return null;
}

function buildMaterialFilterQuery(queryParams, { includeUnpublished = false, defaultBranch = "CSE" } = {}) {
  const {
    subjectCode,
    resourceType,
    unitNumber,
    unitId,
    semester,
    branch = defaultBranch,
    university,
    course,
    status,
    search,
  } = queryParams;

  const query = {};

  if (!includeUnpublished) {
    query.isPublished = true;
  } else if (status === "published") {
    query.isPublished = true;
  } else if (status === "hidden") {
    query.isPublished = false;
  }

  if (subjectCode && String(subjectCode).trim()) {
    const escaped = escapeRegex(String(subjectCode).trim()).replace(/\\[-_]/g, "[-_]?");
    query.subjectCode = new RegExp(`^${escaped}$`, "i");
  }

  if (resourceType && resourceType !== "all") {
    query.resourceType = resourceType;
  }

  if (unitNumber) {
    query.unitNumber = String(unitNumber).trim();
  }

  if (unitId) {
    query.unitId = String(unitId).trim();
  }

  if (semester && semester !== "all") {
    const numericSemester = Number(semester);
    if (Number.isInteger(numericSemester)) {
      query.semester = numericSemester;
    }
  }

  if (branch && branch !== "all") {
    query.branch = new RegExp(`^${escapeRegex(String(branch).trim())}$`, "i");
  }

  if (university && university !== "all") {
    query.university = new RegExp(`^${escapeRegex(String(university).trim())}$`, "i");
  }

  if (course && course !== "all") {
    query.course = new RegExp(`^${escapeRegex(String(course).trim())}$`, "i");
  }

  if (search && String(search).trim()) {
    const safeSearch = escapeRegex(String(search).trim());
    query.$or = [
      { title: { $regex: safeSearch, $options: "i" } },
      { description: { $regex: safeSearch, $options: "i" } },
      { author: { $regex: safeSearch, $options: "i" } },
      { subjectCode: { $regex: safeSearch, $options: "i" } },
      { unitNumber: { $regex: safeSearch, $options: "i" } },
    ];
  }

  return query;
}

/**
 * Get Materials list with filtering and search (Public: published only)
 */
export const getMaterials = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 20);
    const query = buildMaterialFilterQuery(req.query, {
      includeUnpublished: false,
      defaultBranch: "CSE",
    });

    const [materials, total] = await Promise.all([
      Material.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Material.countDocuments(query),
    ]);

    return res.status(200).json({
      success: true,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      count: materials.length,
      data: materials,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get all materials for Admin Panel (includes published & hidden, with category counts)
 */
export const getAdminMaterials = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 50);
    const query = buildMaterialFilterQuery(req.query, {
      includeUnpublished: true,
      defaultBranch: "",
    });

    const [materials, total, groupedCounts, hiddenCount, publishedCount] = await Promise.all([
      Material.find(query).sort({ updatedAt: -1, createdAt: -1 }).skip(skip).limit(limit),
      Material.countDocuments(query),
      Material.aggregate([
        { $group: { _id: "$resourceType", count: { $sum: 1 } } },
      ]),
      Material.countDocuments({ isPublished: false }),
      Material.countDocuments({ isPublished: true }),
    ]);

    const counts = {
      all: hiddenCount + publishedCount,
      "handwritten-notes": 0,
      pyq: 0,
      syllabus: 0,
      "unit-wise-important": 0,
      published: publishedCount,
      hidden: hiddenCount,
    };

    for (const item of groupedCounts) {
      if (item._id && item._id in counts) {
        counts[item._id] = item.count;
      }
    }

    return res.status(200).json({
      success: true,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      count: materials.length,
      counts,
      data: materials,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Stream Material PDF with HTTP Range (206 Partial Content) support.
 * Allows chunked PDF.js loading without CORS failures on external hosts.
 */
export const streamMaterialPdf = async (req, res, next) => {
  const controller = new AbortController();
  req.on("close", () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid material ID",
      });
    }

    const material = await Material.findOne({
      _id: req.params.id,
      isPublished: true,
    }).select("file title");

    if (!material || !material.file?.url) {
      return res.status(404).json({
        success: false,
        message: "Resource material PDF not found",
      });
    }

    const targetUrl = validateHttpUrl(material.file.url);
    const upstreamHeaders = {};
    if (typeof req.headers.range === "string" && req.headers.range.trim()) {
      upstreamHeaders.Range = req.headers.range.trim();
    }

    const upstreamRes = await fetch(targetUrl, {
      method: req.method === "HEAD" ? "HEAD" : "GET",
      headers: upstreamHeaders,
      redirect: "follow",
      signal: controller.signal,
    });

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      return res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
        success: false,
        message: `Failed to fetch upstream PDF (status ${upstreamRes.status})`,
      });
    }

    const passthroughHeaders = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"];
    for (const headerName of passthroughHeaders) {
      const value = upstreamRes.headers.get(headerName);
      if (value) {
        res.setHeader(headerName, value);
      }
    }

    if (!upstreamRes.headers.get("content-type")) {
      res.setHeader("Content-Type", "application/pdf");
    }
    if (!upstreamRes.headers.get("accept-ranges")) {
      res.setHeader("Accept-Ranges", "bytes");
    }
    res.setHeader("Cache-Control", "public, max-age=3600");

    res.status(upstreamRes.status);

    if (req.method === "HEAD" || !upstreamRes.body) {
      return res.end();
    }

    const nodeStream = Readable.fromWeb(upstreamRes.body);
    nodeStream.on("error", (streamErr) => {
      if (streamErr?.name !== "AbortError") {
        console.warn("[Stream Warning]", streamErr.message);
      }
      if (!res.headersSent) {
        res.status(502).end();
      } else {
        res.destroy();
      }
    });
    return nodeStream.pipe(res);
  } catch (error) {
    if (error?.name === "AbortError") return;
    next(error);
  }
};

/**
 * Get single material by ID
 */
export const getMaterialById = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid material ID",
      });
    }

    const material = await Material.findById(req.params.id);
    if (!material) {
      return res.status(404).json({
        success: false,
        message: "Resource material not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: material,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Upload new Material (Notes, PYQ, Syllabus, Important Topics)
 * Admin-only endpoint supporting file upload to ImageKit or direct file URL
 */
export const uploadMaterial = async (req, res, next) => {
  try {
    const {
      title,
      resourceType,
      university = "RGPV",
      course = "B.Tech",
      branch = "CSE",
      semester,
      subjectCode,
      unitNumber = "",
      unitId = "",
      description = "",
      author = "EduVault Admin",
      year = "",
      frequency = "",
      fileUrl,
      fileName,
      fileId: customFileId,
      isPublished = true,
      pagesCount,
    } = req.body;

    if (!title || !resourceType || !subjectCode || !semester) {
      return res.status(400).json({
        success: false,
        message: "title, resourceType, subjectCode, and semester are required fields.",
      });
    }

    if (!VALID_RESOURCE_TYPES.has(resourceType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid resourceType. Allowed values: ${Array.from(VALID_RESOURCE_TYPES).join(", ")}`,
      });
    }

    const numericSemester = Number(semester);
    if (!Number.isInteger(numericSemester) || numericSemester < 1 || numericSemester > 8) {
      return res.status(400).json({
        success: false,
        message: "semester must be an integer between 1 and 8.",
      });
    }

    const fileData = await resolveUploadedFileData({
      reqFile: req.file,
      fileUrl,
      customFileId,
      fileName,
      resourceType,
      branch,
      subjectCode,
    });

    if (!fileData?.url) {
      return res.status(400).json({
        success: false,
        message: "A document file (via multipart) or valid fileUrl must be provided.",
      });
    }

    if (pagesCount && Number.isFinite(Number(pagesCount))) {
      fileData.pagesCount = Math.max(1, Number(pagesCount));
    }

    const material = await Material.create({
      title: title.trim(),
      resourceType,
      university: university.trim() || "RGPV",
      course: course.trim() || "B.Tech",
      branch: branch.trim().toUpperCase() || "CSE",
      semester: numericSemester,
      subjectCode: subjectCode.trim().toUpperCase(),
      unitNumber: unitNumber.trim(),
      unitId: unitId.trim(),
      description: description.trim(),
      author: author.trim() || "EduVault Admin",
      year: year.trim(),
      frequency: frequency.trim(),
      file: fileData,
      isPublished: parseBooleanFlag(isPublished, true),
      uploadedBy: req.user?.email || req.user?.uid || "admin",
    });

    return res.status(201).json({
      success: true,
      message: "Material uploaded successfully",
      data: material,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update existing Material (edit metadata, toggle publish/hide, or replace file)
 * Admin-only endpoint
 */
export const updateMaterial = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid material ID",
      });
    }

    const material = await Material.findById(req.params.id);
    if (!material) {
      cleanupTempFile(req.file?.path);
      return res.status(404).json({
        success: false,
        message: "Material not found",
      });
    }

    const {
      title,
      resourceType,
      university,
      course,
      branch,
      semester,
      subjectCode,
      unitNumber,
      unitId,
      description,
      author,
      year,
      frequency,
      isPublished,
      fileUrl,
      fileName,
      fileId: customFileId,
      pagesCount,
    } = req.body;

    if (resourceType !== undefined) {
      if (!VALID_RESOURCE_TYPES.has(resourceType)) {
        cleanupTempFile(req.file?.path);
        return res.status(400).json({
          success: false,
          message: `Invalid resourceType. Allowed values: ${Array.from(VALID_RESOURCE_TYPES).join(", ")}`,
        });
      }
      material.resourceType = resourceType;
    }

    if (semester !== undefined) {
      const numericSemester = Number(semester);
      if (!Number.isInteger(numericSemester) || numericSemester < 1 || numericSemester > 8) {
        cleanupTempFile(req.file?.path);
        return res.status(400).json({
          success: false,
          message: "semester must be an integer between 1 and 8.",
        });
      }
      material.semester = numericSemester;
    }

    if (title !== undefined) material.title = String(title).trim();
    if (university !== undefined) material.university = String(university).trim() || "RGPV";
    if (course !== undefined) material.course = String(course).trim() || "B.Tech";
    if (branch !== undefined) material.branch = String(branch).trim().toUpperCase() || "CSE";
    if (subjectCode !== undefined) material.subjectCode = String(subjectCode).trim().toUpperCase();
    if (unitNumber !== undefined) material.unitNumber = String(unitNumber).trim();
    if (unitId !== undefined) material.unitId = String(unitId).trim();
    if (description !== undefined) material.description = String(description).trim();
    if (author !== undefined) material.author = String(author).trim() || "EduVault Admin";
    if (year !== undefined) material.year = String(year).trim();
    if (frequency !== undefined) material.frequency = String(frequency).trim();
    if (isPublished !== undefined) {
      material.isPublished = parseBooleanFlag(isPublished, material.isPublished);
    }

    const oldFileId = material.file?.fileId;
    let shouldDeleteOldFile = false;

    if (req.file) {
      const newFileData = await resolveUploadedFileData({
        reqFile: req.file,
        fileUrl,
        customFileId,
        fileName,
        resourceType: material.resourceType,
        branch: material.branch,
        subjectCode: material.subjectCode,
      });

      if (pagesCount && Number.isFinite(Number(pagesCount))) {
        newFileData.pagesCount = Math.max(1, Number(pagesCount));
      } else if (material.file?.pagesCount) {
        newFileData.pagesCount = material.file.pagesCount;
      }

      material.file = newFileData;
      shouldDeleteOldFile = Boolean(oldFileId && oldFileId !== newFileData.fileId);
    } else if (fileUrl && fileUrl.trim() && fileUrl.trim() !== material.file?.url) {
      const safeFileUrl = validateHttpUrl(fileUrl);
      const safeCustomFileId = customFileId ? String(customFileId).trim() : "";
      const newFileId = safeCustomFileId || `file_${crypto.randomUUID()}`;
      material.file = {
        fileId: newFileId,
        url: safeFileUrl,
        thumbnailUrl: safeFileUrl,
        fileName:
          (fileName ? String(fileName).trim() : "") ||
          safeFileUrl.split("/").pop()?.split("?")[0] ||
          material.file?.fileName ||
          "document.pdf",
        fileType: "pdf",
        sizeBytes: 0,
        pagesCount: material.file?.pagesCount || 1,
      };
      shouldDeleteOldFile = Boolean(oldFileId && oldFileId !== newFileId);
    } else if (fileName && material.file) {
      material.file.fileName = String(fileName).trim();
    }

    if (pagesCount !== undefined && Number.isFinite(Number(pagesCount)) && material.file) {
      material.file.pagesCount = Math.max(1, Number(pagesCount));
    }

    await material.save();

    if (shouldDeleteOldFile) {
      await deleteImageKitFileSafely(oldFileId);
    }

    return res.status(200).json({
      success: true,
      message: "Material updated successfully",
      data: material,
    });
  } catch (error) {
    cleanupTempFile(req.file?.path);
    next(error);
  }
};

/**
 * Increment view count
 */
export const incrementView = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid material ID" });
    }

    const material = await Material.findByIdAndUpdate(
      req.params.id,
      { $inc: { viewsCount: 1 } },
      { new: true }
    );

    if (!material) {
      return res.status(404).json({ success: false, message: "Material not found" });
    }

    return res.status(200).json({
      success: true,
      viewsCount: material.viewsCount,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Increment download count
 */
export const incrementDownload = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid material ID" });
    }

    const material = await Material.findByIdAndUpdate(
      req.params.id,
      { $inc: { downloadsCount: 1 } },
      { new: true }
    );

    if (!material) {
      return res.status(404).json({ success: false, message: "Material not found" });
    }

    return res.status(200).json({
      success: true,
      downloadsCount: material.downloadsCount,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Permanently delete material (and remove from ImageKit if configured)
 * Admin-only endpoint
 */
export const deleteMaterial = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid material ID" });
    }

    const material = await Material.findById(req.params.id);
    if (!material) {
      return res.status(404).json({ success: false, message: "Material not found" });
    }

    await deleteImageKitFileSafely(material.file?.fileId);
    await Material.findByIdAndDelete(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Material deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};
