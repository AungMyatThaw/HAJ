// SQL-backed applications table.
// The public API still exposes "jobId" as a string for backwards compatibility,
// but the database stores it as the jobPostId foreign key.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { Request } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import { AppError } from "../utils/errorResponse.js";
import { toUploadsUrl } from "../middleware/uploadMiddleware.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Status of a new application (also the SQL column default).
const STATUS_PENDING = "pending";

export interface ApplicationData {
  id: number;
  jobId: string;
  name: string;
  email: string;
  phone: string;
  birthDate: string;
  status: string;
  cvPath: string;
  appliedAt: string;
}

interface ApplicationDbRow extends RowDataPacket {
  id: number;
  jobPostId: number;
  name: string;
  email: string;
  phone: string | null;
  birthDate: string | Date | null;
  status: string;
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

function toDateString(value: unknown): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : "";
}

function mapApplication(row: ApplicationDbRow): ApplicationData {
  return {
    id: Number(row.id),
    jobId: String(row.jobPostId),
    name: row.name,
    email: row.email,
    phone: row.phone ?? "",
    birthDate: toDateString(row.birthDate),
    status: row.status ?? STATUS_PENDING,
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
    "SELECT id, jobPostId, name, email, phone, birthDate, cvPath, appliedAt, status FROM applications WHERE jobPostId = ? ORDER BY id",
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

function normalizeBirthDate(value: unknown): string {
  if (value === undefined || value === null) return "";
  const text = String(value).trim();
  if (!text) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new AppError("Invalid birth date format. Use YYYY-MM-DD.", 400);
  }
  const parsed = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    throw new AppError("Invalid birth date.", 400);
  }
  return text;
}

export async function createApplicant(req: Request): Promise<ApplicationData> {
  const body = req.body || {};
  const { jobId, name, email, phone, birthDate } = body;

  if (!name || !email || !phone) {
    throw new AppError("All applicant fields are required.", 400);
  }

  const normalizedBirthDate = normalizeBirthDate(birthDate);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(String(email).trim())) {
    throw new AppError("Invalid email address format.", 400);
  }

  if (!req.file) {
    throw new AppError("CV upload is required.", 400);
  }

  const numericJobId = Number(jobId);
  if (!Number.isInteger(numericJobId) || numericJobId <= 0) {
    throw new AppError("A valid job id is required.", 400);
  }

  const [jobRows] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM jobPosts WHERE id = ? LIMIT 1",
    [numericJobId]
  );
  if (jobRows.length === 0) {
    throw new AppError("Job not found.", 404);
  }

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO applications
       (jobPostId, name, email, phone, birthDate, cvPath, appliedAt, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      numericJobId,
      String(name).trim(),
      String(email).trim(),
      String(phone).trim(),
      normalizedBirthDate || null,
      getCvPathFromFile(req.file),
      toMysqlDateTime(new Date().toISOString()),
      STATUS_PENDING,
    ]
  );

  return {
    id: result.insertId,
    jobId: String(numericJobId),
    name: String(name).trim(),
    email: String(email).trim(),
    phone: String(phone).trim(),
    birthDate: normalizedBirthDate,
    status: STATUS_PENDING,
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
