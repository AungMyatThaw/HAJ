import fs from "fs/promises";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import type { RowDataPacket } from "mysql2";
import type { Request, Response, NextFunction } from "express";
import { pool } from "../utils/db.js";
import { getCompanyImageCount } from "../services/companyService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const imagesDir = path.resolve(__dirname, "../../../client/public/images");
// Old flat CV folder. Kept so CVs uploaded before this change still resolve.
export const cvsDir = path.resolve(__dirname, "../../../data/uploads/cvs");
export const jobImagesBaseDir = path.resolve(__dirname, "../../../data/uploads/jobs");
export const companyImagesBaseDir = path.resolve(__dirname, "../../../data/uploads/companies");

// A company can have at most this many gallery photos in total.
// The edit modal has the same number; keep them equal.
export const MAX_COMPANY_IMAGES = 20;

// Largest file size for one uploaded file: 5 MB.
const MAX_UPLOAD_FILE_SIZE_BYTES = 5 * 1024 * 1024;

// A job post can have at most this many photos in one upload.
const MAX_JOB_IMAGES = 6;

// Saved file names get a random number from 0 to this value,
// so two files saved in the same millisecond still get different names.
const RANDOM_NAME_RANGE = 1e9;

// Everything under this folder is served at /uploads
const uploadsRoot = path.resolve(__dirname, "../../../data/uploads");

// Turns a saved file into the public path stored in the database,
// e.g. "/uploads/companies/3/cvs/cv-1788935652676-123456789.pdf"
export function toUploadsUrl(file: Express.Multer.File): string {
  const relative = path.relative(uploadsRoot, file.path).split(path.sep).join("/");
  return `/uploads/${relative}`;
}

// Makes a file name like "<prefix>-<time>-<random><ext>".
function makeUniqueFileName(prefix: string, ext: string): string {
  return `${prefix}-${Date.now()}-${Math.round(Math.random() * RANDOM_NAME_RANGE)}${ext}`;
}

// Multer file filter: accept only images.
function imageOnlyFilter(
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
): void {
  if (file.mimetype.startsWith("image/")) {
    cb(null, true);
    return;
  }
  cb(new Error("Only image files are allowed."));
}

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

function createLogoDestination() {
  return async (
    req: Request,
    _file: Express.Multer.File,
    cb: (error: Error | null, destination: string) => void
  ) => {
    try {
      const companyId = Array.isArray(req.params.id)
        ? req.params.id[0]
        : req.params.id || "unknown";
      const dir = path.join(companyImagesBaseDir, companyId, "logo");
      await fs.mkdir(dir, { recursive: true });
      cb(null, dir);
    } catch (error) {
      cb(error instanceof Error ? error : new Error(String(error)),
        companyImagesBaseDir);
    }
  };


}

const logoStorage = multer.diskStorage({
  destination: createLogoDestination(),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `logo${ext}`);
  },
});

export const uploadCompanyLogo = multer({
  storage: logoStorage,
  limits: { fileSize: MAX_UPLOAD_FILE_SIZE_BYTES },
  fileFilter: imageOnlyFilter,
}).single("companyLogo");

// New CVs are saved in uploads/companies/<companyId>/cvs/.
// The company is found from the job the CV is for.
// IMPORTANT: "jobId" must be appended to the FormData BEFORE the "cv" file
// (ApplyJob.tsx does this), because multer only fills req.body with the fields
// that arrived before the file.
function createCvDestination() {
  return async (
    req: Request,
    _file: Express.Multer.File,
    cb: (error: Error | null, destination: string) => void
  ) => {
    try {
      const jobId = Number(req.body?.jobId);
      if (!Number.isInteger(jobId) || jobId <= 0) {
        cb(new Error("A valid job id is required to upload a CV."), cvsDir);
        return;
      }

      const [jobRows] = await pool.query<(RowDataPacket & { id: number; companyId: number })[]>(
        "SELECT id, companyId FROM jobPosts WHERE id = ? LIMIT 1",
        [jobId]
      );
      const job = jobRows[0];
      if (!job) {
        cb(new Error("Job not found."), cvsDir);
        return;
      }

      const dir = path.join(companyImagesBaseDir, String(Number(job.companyId)), "cvs");
      await fs.mkdir(dir, { recursive: true });
      cb(null, dir);
    } catch (error) {
      cb(error instanceof Error ? error : new Error(String(error)), cvsDir);
    }
  };
}

const cvStorage = multer.diskStorage({
  destination: createCvDestination(),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = makeUniqueFileName("cv", ext);
    cb(null, safeName);
  },
});

export const uploadApplicationCV = multer({
  storage: cvStorage,
  limits: { fileSize: MAX_UPLOAD_FILE_SIZE_BYTES },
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
    const safeName = makeUniqueFileName("job-image", ext);
    cb(null, safeName);
  },
});

export const uploadJobImages = multer({
  storage: jobImagesStorage,
  limits: { fileSize: MAX_UPLOAD_FILE_SIZE_BYTES },
  fileFilter: imageOnlyFilter,
}).array("images", MAX_JOB_IMAGES);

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
      await fs.mkdir(dir, { recursive: true });
      cb(null, dir);
    }
    catch (error) {
      cb(error instanceof Error ? error : new Error(String(error)), companyImagesBaseDir);
    }
  };
}

const companyImagesStorage = multer.diskStorage({
  destination: createCompanyImagesDestination(),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = makeUniqueFileName("company-image", ext);
    cb(null, safeName);
  },
});

export const uploadCompanyImages = multer({
  storage: companyImagesStorage,
  limits: { fileSize: MAX_UPLOAD_FILE_SIZE_BYTES },
  fileFilter: imageOnlyFilter,
}).array("images", MAX_COMPANY_IMAGES);

// Runs AFTER uploadCompanyImages has saved the files.
// A company can have at most MAX_COMPANY_IMAGES gallery photos in total. If this upload
// would go over, the files that were just saved are deleted again and nothing is added.
export async function enforceCompanyImageLimit(req: Request, res: Response, next: NextFunction) {
  try {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const companyId = Number(rawId);

    const current = await getCompanyImageCount(companyId);

    if (current + files.length > MAX_COMPANY_IMAGES) {
      await Promise.all(files.map((f) => fs.unlink(f.path).catch(() => {})));
      const left = Math.max(0, MAX_COMPANY_IMAGES - current);
      res.status(400).json({
        error:
          left === 0
            ? `A company can have at most ${MAX_COMPANY_IMAGES} photos. Remove a photo before adding a new one.`
            : `A company can have at most ${MAX_COMPANY_IMAGES} photos. You can add ${left} more.`,
      });
      return;
    }

    next();
  } catch (error) {
    next(error);
  }
}