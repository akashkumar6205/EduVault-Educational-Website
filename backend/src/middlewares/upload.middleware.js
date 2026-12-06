import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import multer from "multer";

const uploadTempDir = path.join(os.tmpdir(), "eduvault-uploads");
fs.mkdirSync(uploadTempDir, { recursive: true });

// Stream uploaded files to OS temp storage to avoid 50MB+ RAM spikes on Render
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadTempDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").slice(0, 12);
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error(
      `Unsupported file format: ${file.mimetype}. Only PDFs, Images, and Docs are allowed.`
    );
    err.status = 400;
    cb(err, false);
  }
};

export const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB maximum file size
  },
  fileFilter,
});

export default upload;
