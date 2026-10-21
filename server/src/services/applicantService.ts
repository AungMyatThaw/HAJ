import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { Request } from "express";
import type { JobPostRow, JobPropertyRow } from "../types/job.js";
import { readTable, writeTable } from "../utils/jsonDB.js";
import { toUploadsUrl } from "../middleware/uploadMiddleware.js";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ApplicationData {
  id: number;
  jobId: string;
  name: string;
  email: string;
  phone: string;
  gender: string;
  age: string;
  cvPath: string;
  appliedAt: string;
}

function isDateExpired(dateStr: string | undefined | null): boolean {
  if (!dateStr) return false;
  const end = new Date(dateStr);
  if (isNaN(end.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return end < today;
}

export async function getApplicantsByJobId(jobId: string): Promise<{ jobTitle: string; isActive: boolean; applicants: ApplicationData[] }> {
  const [jobposts, jobproperties] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<JobPropertyRow>("jobproperties"),
  ]);

  let jobStatuses: { jobPostId: number; isActive: boolean }[] = [];
  try {
    jobStatuses = await readTable<{ jobPostId: number; isActive: boolean }>("jobStatus");
  } catch {
    jobStatuses = [];
  }

  const jp = jobposts.find((j) => String(j.id) === String(jobId));
  const titleRow = jobproperties.find(
    (p) => String(p.jobPostId) === String(jobId) && p.jobPropertyKey.toLowerCase() === "title"
  );
  const jobTitle = titleRow?.body || (jp ? `Job Post #${jp.id}` : `Job Post #${jobId}`);

  const statusEntry = jp ? jobStatuses.find((s) => s.jobPostId === jp.id) : null;
  const manualActive = statusEntry ? statusEntry.isActive : true;
  const isExpired = jp ? isDateExpired(jp.endDate) : false;
  const isActive = !!jp && manualActive && !isExpired;

  let applications: ApplicationData[] = [];
  try {
    applications = await readTable<ApplicationData>("applications");
  } catch (err) {
    applications = [];
  }

  const filtered = applications.filter((app) => String(app.jobId) === String(jobId));

  return {
    jobTitle,
    isActive,
    applicants: filtered,
  };
}

function getCvPathFromFile(file?: Express.Multer.File): string {
  return file ? toUploadsUrl(file) : "";
}

export async function createApplicant(req: Request) {
  const body = req.body || {};
  const { jobId, name, email, phone, gender, age } = body;

  if (!name || !email || !phone || !gender || !age) {
    throw new Error("All applicant fields are required.");
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(String(email).trim())) {
    throw new Error("Invalid email address format.");
  }

  if (!req.file) {
    throw new Error("CV upload is required.");
  }

  let applications: ApplicationData[] = [];
  try {
    applications = await readTable<ApplicationData>("applications");
  } catch (err) {
    applications = [];
  }

  const newId = applications.length > 0 ? Math.max(...applications.map((a) => a.id)) + 1 : 1;

  const newApplication: ApplicationData = {
    id: newId,
    jobId: String(jobId || ""),
    name: String(name).trim(),
    email: String(email).trim(),
    phone: String(phone).trim(),
    gender: String(gender),
    age: String(age),
    cvPath: getCvPathFromFile(req.file),
    appliedAt: new Date().toISOString(),
  };

  applications.push(newApplication);
  await writeTable("applications", applications);

  return newApplication;
}

export async function deleteApplicants(ids: (number | string)[]): Promise<{ deletedCount: number }> {
  const idSet = new Set(ids.map((id) => Number(id)));
  let applications: ApplicationData[] = [];
  try {
    applications = await readTable<ApplicationData>("applications");
  } catch (err) {
    applications = [];
  }

  const initialCount = applications.length;
  const uploadsBase = path.resolve(__dirname, "../../../data");
  const toDelete = applications.filter((app) => idSet.has(Number(app.id)));

  for (const app of toDelete) {
    if (app.cvPath) {
      try {
        const relPath = app.cvPath.replace(/^\//, "");
        const absPath = path.resolve(uploadsBase, relPath);
        if (fs.existsSync(absPath)) {
          fs.unlinkSync(absPath);
        }
      } catch (e) {
        console.warn("Failed to remove CV file:", e);
      }
    }
  }

  const remaining = applications.filter((app) => !idSet.has(Number(app.id)));
  await writeTable("applications", remaining);

  return { deletedCount: initialCount - remaining.length };
}


