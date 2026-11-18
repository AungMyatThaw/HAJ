// SQL-backed applications table.
// The public API still exposes "jobId" as a string for backwards compatibility,
// but the database stores it as the jobPostId foreign key.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { Request } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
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

interface ApplicationDbRow extends RowDataPacket {
  id: number;
  jobPostId: number;
  name: string;
  email: string;
  phone: string | null;
  gender: string | null;
  age: number | null;
  cvPath: string | null;
  appliedAt: string;
}

interface JobInfoDbRow extends RowDataPacket {
  id: number;
  endDate: string | null;
  isActive: number;
  title: string | null;
}

function toIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) {
    return `${text.replace(" ", "T")}Z`;
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function toMysqlDateTime(value: unknown): string {
  return toIso(value).slice(0, 19).replace("T", " ");
}

function mapApplication(row: ApplicationDbRow): ApplicationData {
  return {
    id: Number(row.id),
    jobId: String(row.jobPostId),
    name: row.name,
    email: row.email,
    phone: row.phone ?? "",
    gender: row.gender ?? "",
    age: row.age === null || row.age === undefined ? "" : String(row.age),
    cvPath: row.cvPath ?? "",
    appliedAt: toIso(row.appliedAt),
  };
}

function isDateExpired(dateStr: string | undefined | null): boolean {
  if (!dateStr) return false;
  const end = new Date(dateStr);
  if (Number.isNaN(end.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return end < today;
}

export async function getApplicantsByJobId(
  jobId: string
): Promise<{ jobTitle: string; isActive: boolean; applicants: ApplicationData[] }> {
  const numericJobId = Number(jobId);
  if (!Number.isInteger(numericJobId)) {
    return { jobTitle: `Job Post #${jobId}`, isActive: false, applicants: [] };
  }

  const [jobRows] = await pool.query<JobInfoDbRow[]>(
    `SELECT jp.id, jp.endDate, COALESCE(js.isActive, 1) AS isActive,
            (SELECT body FROM jobProperties
             WHERE jobPostId = jp.id AND LOWER(jobPropertyKey) = 'title'
             LIMIT 1) AS title
     FROM jobPosts jp
     LEFT JOIN jobStatus js ON js.jobPostId = jp.id
     WHERE jp.id = ? LIMIT 1`,
    [numericJobId]
  );

  const jp = jobRows[0];
  const jobTitle = jp?.title || (jp ? `Job Post #${jp.id}` : `Job Post #${jobId}`);
  const isActive = !!jp && Boolean(jp.isActive) && !isDateExpired(jp.endDate);

  const [applicationRows] = await pool.query<ApplicationDbRow[]>(
    "SELECT id, jobPostId, name, email, phone, gender, age, cvPath, appliedAt FROM applications WHERE jobPostId = ? ORDER BY id",
    [numericJobId]
  );

  return {
    jobTitle,
    isActive,
    applicants: applicationRows.map(mapApplication),
  };
}

function getCvPathFromFile(file?: Express.Multer.File): string {
  return file ? toUploadsUrl(file) : "";
}

export async function createApplicant(req: Request): Promise<ApplicationData> {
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

  const numericJobId = Number(jobId);
  if (!Number.isInteger(numericJobId) || numericJobId <= 0) {
    throw new Error("A valid job id is required.");
  }

  const [jobRows] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM jobPosts WHERE id = ? LIMIT 1",
    [numericJobId]
  );
  if (jobRows.length === 0) {
    throw new Error("Job not found.");
  }

  const numericAge = Number(age);
  const validAge = Number.isInteger(numericAge) && numericAge >= 0 && numericAge <= 255
    ? numericAge
    : null;
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO applications
       (jobPostId, name, email, phone, gender, age, cvPath, appliedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      numericJobId,
      String(name).trim(),
      String(email).trim(),
      String(phone).trim(),
      String(gender),
      validAge,
      getCvPathFromFile(req.file),
      toMysqlDateTime(new Date().toISOString()),
    ]
  );

  return {
    id: result.insertId,
    jobId: String(numericJobId),
    name: String(name).trim(),
    email: String(email).trim(),
    phone: String(phone).trim(),
    gender: String(gender),
    age: String(age),
    cvPath: getCvPathFromFile(req.file),
    appliedAt: new Date().toISOString(),
  };
}

export async function deleteApplicants(ids: (number | string)[]): Promise<{ deletedCount: number }> {
  const numericIds = ids.map((id) => Number(id)).filter((id) => Number.isInteger(id));
  if (numericIds.length === 0) return { deletedCount: 0 };

  const placeholders = numericIds.map(() => "?").join(", ");
  const [rows] = await pool.query<ApplicationDbRow[]>(
    `SELECT id, cvPath FROM applications WHERE id IN (${placeholders})`,
    numericIds
  );

  const uploadsBase = path.resolve(__dirname, "../../../data");
  for (const app of rows) {
    if (app.cvPath) {
      try {
        const relative = app.cvPath.replace(/^\//, "");
        const absolute = path.resolve(uploadsBase, relative);
        if (fs.existsSync(absolute)) fs.unlinkSync(absolute);
      } catch (error) {
        console.warn("Failed to remove CV file:", error);
      }
    }
  }

  const [result] = await pool.query<ResultSetHeader>(
    `DELETE FROM applications WHERE id IN (${placeholders})`,
    numericIds
  );
  return { deletedCount: result.affectedRows };
}
