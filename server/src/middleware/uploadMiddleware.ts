import fs from "fs/promises";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const imagesDir = path.resolve(__dirname, "../../../client/images");

const storage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    try {
      await fs.mkdir(imagesDir, { recursive: true });
      cb(null, imagesDir);
    } catch (error: any) {
      cb(error, imagesDir);
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `company-logo-${Date.now()}${ext}`;
    cb(null, safeName);
  },
});

export const uploadCompanyLogo = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
      return;
    }
    cb(new Error("Only image files are allowed."));
  },
}).single("companyLogo");

export const cvsDir = path.resolve(__dirname, "../../../data/uploads/cvs");
const cvStorage = multer.diskStorage({
  destination: async (_req, __file, cb) => {
    try {
      await fs.mkdir(cvsDir, { recursive: true });
      cb(null, cvsDir);
    }
    catch (error: any) {
      cb(error, cvsDir)
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `cv-${Date.now()}${ext}`;
    cb(null, safeName);
  },
});

export const uploadApplicationCV = multer({
  storage: cvStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedExts = [".pdf", ".doc", ".docx"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExts.includes(ext)) {
      cb(null, true);
      return;
    }
    cb(new Error("Only PDF, DOC, or DOCX files are allowed"));

  },
}).single("cv");

