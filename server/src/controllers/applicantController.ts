// import type { Request, Response } from "express";
// import { createApplicant } from "../services/applicantService.js";
// import { handleError } from "../utils/errorResponse.js";
// import fs from "fs/promises";
// import path from "path";
// import { fileURLToPath } from "url";

// export async function storeApplicant(req: Request, res: Response) {
//   try {
//     const applicant = await createApplicant(req);
//     res.status(201).json(applicant);
//   } catch (error) {
//     handleError(res, error);
//   }
// }

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// const applicationsPath = path.resolve(__dirname, "../../../data/applications.json");

// export interface ApplicationData {
//   id: number;
//   jobId: string;
//   name: string;
//   email: string;
//   phone: string;
//   gender: string;
//   age: string;
//   cvPath: string;
//   appliedAt: string;
// }

// async function readApplications(): Promise<ApplicationData[]> {
//   try {
//     const data = await fs.readFile(applicationsPath, "utf-8");
//     return JSON.parse(data);
//   } catch (error) {
//     return [];
//   }
// }

// async function writeApplications(applications: ApplicationData[]): Promise<void> {
//   await fs.writeFile(applicationsPath, JSON.stringify(applications, null, 2), "utf-8");
// }

// function getCvPathFromFile(file?: Express.Multer.File): string {
//   return file ? `/uploads/cvs/${file.filename}` : "";
// }

// export async function submitApplication(req: Request, res: Response): Promise<void | Response> {
//   try {
//     const { jobId, name, email, phone, gender, age } = req.body;

//     if (!name || !email || !phone || !gender || !age) {
//       return res.status(400).json({ message: "All applicant fields are required." });
//     }

//     const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
//     if (!emailRegex.test(String(email).trim())) {
//       return res.status(400).json({ message: "Invalid email address format." });
//     }

//     if (!req.file) {
//       return res.status(400).json({ message: "CV upload is required." });
//     }

//     const applications = await readApplications();
//     const newId = applications.length > 0 ? Math.max(...applications.map((a) => a.id)) + 1 : 1;

//     const newApplication: ApplicationData = {
//       id: newId,
//       jobId: jobId || "",
//       name,
//       email,
//       phone,
//       gender,
//       age,
//       cvPath: getCvPathFromFile(req.file),
//       appliedAt: new Date().toISOString(),
//     };

//     applications.push(newApplication);
//     await writeApplications(applications);

//     res.status(201).json({
//       message: "Application submitted successfully.",
//       application: newApplication,
//     });
//   } catch (error: any) {
//     handleError(res, error);
//   }
// }


import type { Request, Response } from "express";
import { createApplicant, getApplicantsByJobId } from "../services/applicantService.js";
import { handleError } from "../utils/errorResponse.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import zlib from "zlib";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function storeApplicant(req: Request, res: Response) {
  try {
    const applicant = await createApplicant(req);
    res.status(201).json(applicant);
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
        const safeName = app.name.replace(/[^a-zA-Z0-9_\-]/g, "_");
        files.push({ name: `${safeName}${ext}`, absPath });
      }
    }

    if (files.length === 0) {
      res.status(404).json({ message: "No CV files found for this job." });
      return;
    }

    // ZIP filename: CVs_<JobTitle>.zip
    const safeTitle = (jobTitle || `job_${jobId}`).replace(/[^a-zA-Z0-9_\-]/g, "_");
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
      const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
      const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);

      const localHeader = Buffer.alloc(30 + nameBytes.length);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(0, 6);
      localHeader.writeUInt16LE(8, 8);
      localHeader.writeUInt16LE(dosTime, 10);
      localHeader.writeUInt16LE(dosDate, 12);
      localHeader.writeUInt32LE(crc, 14);
      localHeader.writeUInt32LE(compressed.length, 18);
      localHeader.writeUInt32LE(fileData.length, 22);
      localHeader.writeUInt16LE(nameBytes.length, 26);
      localHeader.writeUInt16LE(0, 28);
      nameBytes.copy(localHeader, 30);

      const cdEntry = Buffer.alloc(46 + nameBytes.length);
      cdEntry.writeUInt32LE(0x02014b50, 0);
      cdEntry.writeUInt16LE(20, 4);
      cdEntry.writeUInt16LE(20, 6);
      cdEntry.writeUInt16LE(0, 8);
      cdEntry.writeUInt16LE(8, 10);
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
      nameBytes.copy(cdEntry, 46);

      chunks.push(localHeader, compressed);
      centralDir.push(cdEntry);
      offset += localHeader.length + compressed.length;
    }

    const cdSize = centralDir.reduce((s, b) => s + b.length, 0);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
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
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
