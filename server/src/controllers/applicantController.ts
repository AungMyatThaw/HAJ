import type { Request, Response } from "express";
import { handleError } from "../utils/errorResponse.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import zlib from "zlib";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
import { createApplicant, getApplicantsByJobId, deleteApplicants } from "../services/applicantService.js";

// --- ZIP file format numbers (see the PKWARE ZIP "APPNOTE" spec) ---
// Each record starts with a fixed 4-byte signature.
const ZIP_LOCAL_HEADER_SIGNATURE = 0x04034b50;
const ZIP_CENTRAL_DIR_SIGNATURE = 0x02014b50;
const ZIP_END_OF_CENTRAL_DIR_SIGNATURE = 0x06054b50;
// Size in bytes of each record, without the file name.
const ZIP_LOCAL_HEADER_SIZE = 30;
const ZIP_CENTRAL_DIR_HEADER_SIZE = 46;
const ZIP_END_OF_CENTRAL_DIR_SIZE = 22;
// ZIP version 2.0: the lowest version that supports deflate.
const ZIP_VERSION = 20;
// Compression method 8 = deflate.
const ZIP_METHOD_DEFLATE = 8;
// ZIP (MS-DOS) dates count years from 1980.
const DOS_EPOCH_YEAR = 1980;
// Standard CRC-32 polynomial (reversed form), used by ZIP.
const CRC32_POLYNOMIAL = 0xedb88320;

// Replace every character that is not a letter, digit, "_" or "-" with "_".
function toSafeFileName(text: string): string {
  return text.replace(/[^a-zA-Z0-9_\-]/g, "_");
}

export async function storeApplicant(req: Request, res: Response) {
  try {
    const applicant = await createApplicant(req);
    res.status(201).json(applicant);
  } catch (error) {
    handleError(res, error);
  }
}

export async function removeApplicants(req: Request, res: Response) {
  try {
    const { ids } = req.body || {};
    const idsArray = Array.isArray(ids) ? ids : req.params.id ? [req.params.id] : [];
    if (idsArray.length === 0) {
      res.status(400).json({ message: "No applicant IDs provided." });
      return;
    }
    const result = await deleteApplicants(idsArray);
    res.json({ message: `Successfully deleted ${result.deletedCount} applicant(s).`, ...result });
  } catch (error) {
    handleError(res, error);
  }
}

export async function getApplicantsByJob(req: Request, res: Response) {
  try {
    const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
    const result = await getApplicantsByJobId(jobId);
    res.json(result);
  } catch (error) {
    handleError(res, error);
  }
}

export async function downloadCvsAsZip(req: Request, res: Response) {
  try {
    const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
    const { applicants, jobTitle } = await getApplicantsByJobId(jobId);

    // CVs are stored at d:\jkt-recruit-site\data\uploads\cvs\
    // __dirname = server/src/controllers → ../../../data = project root /data
    const uploadsBase = path.resolve(__dirname, "../../../data");

    const files: { name: string; absPath: string }[] = [];
    for (const app of applicants) {
      if (!app.cvPath) continue;
      // cvPath in DB: /uploads/cvs/cv-xxxx.pdf → strip leading /
      const relPath = app.cvPath.replace(/^\//, "");
      const absPath = path.resolve(uploadsBase, relPath);
      if (fs.existsSync(absPath)) {
        const ext = path.extname(app.cvPath);
        const safeName = toSafeFileName(app.name);
        files.push({ name: `${safeName}${ext}`, absPath });
      }
    }

    if (files.length === 0) {
      res.status(404).json({ message: "No CV files found for this job." });
      return;
    }

    // ZIP filename: CVs_<JobTitle>.zip
    const safeTitle = toSafeFileName(jobTitle || `job_${jobId}`);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="CVs_${safeTitle}.zip"`);

    const chunks: Buffer[] = [];
    const centralDir: Buffer[] = [];
    let offset = 0;

    for (const file of files) {
      const fileData = fs.readFileSync(file.absPath);
      const compressed = zlib.deflateRawSync(fileData);
      const crc = crc32(fileData);
      const nameBytes = Buffer.from(file.name, "utf8");
      const now = new Date();
      const dosDate = ((now.getFullYear() - DOS_EPOCH_YEAR) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
      const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);

      const localHeader = Buffer.alloc(ZIP_LOCAL_HEADER_SIZE + nameBytes.length);
      localHeader.writeUInt32LE(ZIP_LOCAL_HEADER_SIGNATURE, 0);
      localHeader.writeUInt16LE(ZIP_VERSION, 4);
      localHeader.writeUInt16LE(0, 6);
      localHeader.writeUInt16LE(ZIP_METHOD_DEFLATE, 8);
      localHeader.writeUInt16LE(dosTime, 10);
      localHeader.writeUInt16LE(dosDate, 12);
      localHeader.writeUInt32LE(crc, 14);
      localHeader.writeUInt32LE(compressed.length, 18);
      localHeader.writeUInt32LE(fileData.length, 22);
      localHeader.writeUInt16LE(nameBytes.length, 26);
      localHeader.writeUInt16LE(0, 28);
      nameBytes.copy(localHeader, ZIP_LOCAL_HEADER_SIZE);

      const cdEntry = Buffer.alloc(ZIP_CENTRAL_DIR_HEADER_SIZE + nameBytes.length);
      cdEntry.writeUInt32LE(ZIP_CENTRAL_DIR_SIGNATURE, 0);
      cdEntry.writeUInt16LE(ZIP_VERSION, 4);
      cdEntry.writeUInt16LE(ZIP_VERSION, 6);
      cdEntry.writeUInt16LE(0, 8);
      cdEntry.writeUInt16LE(ZIP_METHOD_DEFLATE, 10);
      cdEntry.writeUInt16LE(dosTime, 12);
      cdEntry.writeUInt16LE(dosDate, 14);
      cdEntry.writeUInt32LE(crc, 16);
      cdEntry.writeUInt32LE(compressed.length, 20);
      cdEntry.writeUInt32LE(fileData.length, 24);
      cdEntry.writeUInt16LE(nameBytes.length, 28);
      cdEntry.writeUInt16LE(0, 30);
      cdEntry.writeUInt16LE(0, 32);
      cdEntry.writeUInt16LE(0, 34);
      cdEntry.writeUInt16LE(0, 36);
      cdEntry.writeUInt32LE(0, 38);
      cdEntry.writeUInt32LE(offset, 42);
      nameBytes.copy(cdEntry, ZIP_CENTRAL_DIR_HEADER_SIZE);

      chunks.push(localHeader, compressed);
      centralDir.push(cdEntry);
      offset += localHeader.length + compressed.length;
    }

    const cdSize = centralDir.reduce((s, b) => s + b.length, 0);
    const eocd = Buffer.alloc(ZIP_END_OF_CENTRAL_DIR_SIZE);
    eocd.writeUInt32LE(ZIP_END_OF_CENTRAL_DIR_SIGNATURE, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(cdSize, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    const zipBuffer = Buffer.concat([...chunks, ...centralDir, eocd]);
    res.end(zipBuffer);
  } catch (error) {
    handleError(res, error);
  }
}

// CRC-32 using only Node built-ins
function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = crc & 1 ? (crc >>> 1) ^ CRC32_POLYNOMIAL : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
