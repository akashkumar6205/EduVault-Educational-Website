import mongoose from "mongoose";
import Material from "../models/Material.js";
import { getImageKitInstance } from "../config/imagekit.js";

const VALID_RESOURCE_TYPES = new Set([
  "handwritten-notes",
  "pyq",
  "syllabus",
  "unit-wise-important",
]);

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
    const imagekit = getImageKitInstance();
    if (imagekit) {
      const folder = `/eduvault/${resourceType}/${branch.toLowerCase()}/${subjectCode.toLowerCase()}`;
      const base64File = reqFile.buffer.toString("base64");

      const uploadResponse = await imagekit.upload({
        file: base64File,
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
    }

    const fallbackUrl =
      fileUrl || `https://ik.imagekit.io/eduvault_demo/samples/${reqFile.originalname}`;
    return {
      fileId: customFileId || `file_${Date.now()}`,
      url: fallbackUrl,
      thumbnailUrl: fallbackUrl,
      fileName: fileName || reqFile.originalname || "document.pdf",
      fileType: reqFile.mimetype?.includes("image") ? "image" : "pdf",
      sizeBytes: reqFile.size || 0,
      pagesCount: 1,
    };
  }

  if (fileUrl) {
    return {
      fileId: customFileId || `file_${Date.now()}`,
      url: fileUrl.trim(),
      thumbnailUrl: fileUrl.trim(),
      fileName: fileName || fileUrl.split("/").pop()?.split("?")[0] || "document.pdf",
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

  if (subjectCode) {
    const escaped = subjectCode.trim().replace(/[-_]/g, "[-_]?");
    query.subjectCode = new RegExp(`^${escaped}$`, "i");
  }

  if (resourceType && resourceType !== "all") {
    query.resourceType = resourceType;
  }

  if (unitNumber) {
    query.unitNumber = unitNumber;
  }

  if (unitId) {
    query.unitId = unitId;
  }

  if (semester && semester !== "all") {
    query.semester = Number(semester);
  }

  if (branch && branch !== "all") {
    query.branch = new RegExp(`^${branch}$`, "i");
  }

  if (university && university !== "all") {
    query.university = new RegExp(`^${university}$`, "i");
  }

  if (course && course !== "all") {
    query.course = new RegExp(`^${course}$`, "i");
  }

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
      { author: { $regex: search, $options: "i" } },
      { subjectCode: { $regex: search, $options: "i" } },
      { unitNumber: { $regex: search, $options: "i" } },
    ];
  }

  return query;
}

/**
 * Get Materials list with filtering and search (Public: published only)
 */
export const getMaterials = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const query = buildMaterialFilterQuery(req.query, {
      includeUnpublished: false,
      defaultBranch: "CSE",
    });

    const skip = (Number(page) - 1) * Number(limit);

    const [materials, total] = await Promise.all([
      Material.find(query).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)),
      Material.countDocuments(query),
    ]);

    return res.status(200).json({
      success: true,
      total,
      page: Number(page),
      pages: Math.ceil(total / Number(limit)),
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
    const { page = 1, limit = 50 } = req.query;
    const query = buildMaterialFilterQuery(req.query, {
      includeUnpublished: true,
      defaultBranch: "",
    });

    const skip = (Number(page) - 1) * Number(limit);

    const [materials, total, groupedCounts, hiddenCount, publishedCount] = await Promise.all([
      Material.find(query).sort({ updatedAt: -1, createdAt: -1 }).skip(skip).limit(Number(limit)),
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
      page: Number(page),
      pages: Math.ceil(total / Number(limit)) || 1,
      count: materials.length,
      counts,
      data: materials,
    });
  } catch (error) {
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
      if (oldFileId && oldFileId !== newFileData.fileId) {
        await deleteImageKitFileSafely(oldFileId);
      }
    } else if (fileUrl && fileUrl.trim() && fileUrl.trim() !== material.file?.url) {
      material.file = {
        ...material.file?.toObject?.(),
        fileId: customFileId || material.file?.fileId || `file_${Date.now()}`,
        url: fileUrl.trim(),
        thumbnailUrl: fileUrl.trim(),
        fileName:
          fileName ||
          fileUrl.trim().split("/").pop()?.split("?")[0] ||
          material.file?.fileName ||
          "document.pdf",
      };
    } else if (fileName && material.file) {
      material.file.fileName = fileName.trim();
    }

    if (pagesCount !== undefined && Number.isFinite(Number(pagesCount)) && material.file) {
      material.file.pagesCount = Math.max(1, Number(pagesCount));
    }

    await material.save();

    return res.status(200).json({
      success: true,
      message: "Material updated successfully",
      data: material,
    });
  } catch (error) {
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
