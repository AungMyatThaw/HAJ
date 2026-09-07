import fs from "fs/promises";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import type { Request } from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const imagesDir = path.resolve(__dirname, "../../../client/public/images");
export const cvsDir = path.resolve(__dirname, "../../../data/uploads/cvs");
export const jobImagesBaseDir = path.resolve(__dirname, "../../../data/uploads/jobs");
export const companyImagesBaseDir = path.resolve(__dirname, "../../../data/uploads/companies");

function createDestination(dir: string) {
  return async (
    _req: Express.Request,
    _file: Express.Multer.File,
    cb: (error: Error | null, destination: string) => void
  ) => {
    try {
      await fs.mkdir(dir, { recursive: true });
      cb(null, dir);
    } catch (error) {
      cb(error instanceof Error ? error : new Error(String(error)), dir);
    }
  };
}

const storage = multer.diskStorage({
  destination: createDestination(imagesDir),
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

const cvStorage = multer.diskStorage({
  destination: createDestination(cvsDir),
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

function createJobImagesDestination() {
  return async (
    req: Request,
    _file: Express.Multer.File,
    cb: (error: Error | null, destination: string) => void
  ) => {
    try {
      const jobId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id || "unknown";
      const dir = path.join(jobImagesBaseDir, jobId);
      await fs.mkdir(dir, { recursive: true });
      cb(null, dir);
    } catch (error) {
      cb(error instanceof Error ? error : new Error(String(error)), jobImagesBaseDir);
    }
  };
}
const jobImagesStorage = multer.diskStorage({
  destination: createJobImagesDestination(),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `job-image-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, safeName);
  },
}); 

export const uploadJobImages = multer({
  storage: jobImagesStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
      return;
    }
    cb(new Error("Only image files are allowed."));
  },
}).array("images", 6);

function createCompanyImagesDestination() {
  return async (
    req: Request,
    _file: Express.Multer.File,
    cb: (error: Error | null, destination: string) => void
  ) => {
    try {
      const companyId = Array.isArray(req.params.id) 
      ? req.params.id[0] : req.params.id || "Unknown";
      const dir = path.join(companyImagesBaseDir, companyId);
      await fs.mkdir(dir, {recursive: true});
      cb(null, dir);
    }
    catch(error) {
      cb(error instanceof Error ? error: new Error(String(error)), companyImagesBaseDir);
    }
  };
}

const companyImagesStorage = multer.diskStorage({
  destination : createCompanyImagesDestination(),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();

  const safeName = `company-image-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb (null, safeName);
      },
});

export const uploadCompanyImages = multer ({
  storage: companyImagesStorage,
  limits: { fileSize: 5* 1024 * 1024},
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")){
      cb(null, true);
      return;
    }
    cb(new Error("Only image files are allowed."))
  },
}).array("images", 6);


