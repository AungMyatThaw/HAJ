// MySQL implementation of ApplicationRepository.
// The public API exposes "jobId" as a string, but the database stores
// it as the jobPostId foreign key.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import { APPLICATION_STATUS_PENDING, type ApplicationData } from "../../domain/application.js";
import type { ApplicationRepository } from "../../domain/ports/applicationRepository.js";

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
    status: row.status ?? APPLICATION_STATUS_PENDING,
    cvPath: row.cvPath ?? "",
    appliedAt: toIso(row.appliedAt),
  };
}

export const mysqlApplicationRepository: ApplicationRepository = {
  async findJobInfo({ jobId }) {
    const [jobRows] = await pool.query<JobInfoDbRow[]>(
      `SELECT jp.id, jp.endDate, COALESCE(js.isActive, 1) AS isActive,
              (SELECT body FROM jobProperties
               WHERE jobPostId = jp.id AND LOWER(jobPropertyKey) = 'title'
               LIMIT 1) AS title
       FROM jobPosts jp
       LEFT JOIN jobStatus js ON js.jobPostId = jp.id
       WHERE jp.id = ? LIMIT 1`,
      [jobId]
    );
    const jp = jobRows[0];
    if (!jp) return null;
    return { id: jp.id, endDate: jp.endDate, isActive: jp.isActive, title: jp.title };
  },

  async listByJobId({ jobId }) {
    const [applicationRows] = await pool.query<ApplicationDbRow[]>(
      "SELECT id, jobPostId, name, email, phone, birthDate, cvPath, appliedAt, status FROM applications WHERE jobPostId = ? ORDER BY id",
      [jobId]
    );
    return applicationRows.map(mapApplication);
  },

  async jobExists({ jobId }) {
    const [jobRows] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM jobPosts WHERE id = ? LIMIT 1",
      [jobId]
    );
    return jobRows.length > 0;
  },

  async insert({ jobId, name, email, phone, birthDate, cvPath, appliedAt, status }) {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO applications
         (jobPostId, name, email, phone, birthDate, cvPath, appliedAt, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [jobId, name, email, phone, birthDate, cvPath, toMysqlDateTime(appliedAt), status]
    );
    return result.insertId;
  },

  async listCvPathsByIds({ ids }) {
    const placeholders = ids.map(() => "?").join(", ");
    const [rows] = await pool.query<ApplicationDbRow[]>(
      `SELECT id, cvPath FROM applications WHERE id IN (${placeholders})`,
      ids
    );
    return rows.map((row: ApplicationDbRow) => ({ id: row.id, cvPath: row.cvPath }));
  },

  async deleteByIds({ ids }) {
    const placeholders = ids.map(() => "?").join(", ");
    const [result] = await pool.query<ResultSetHeader>(
      `DELETE FROM applications WHERE id IN (${placeholders})`,
      ids
    );
    return result.affectedRows;
  },
};
