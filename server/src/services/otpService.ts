// SQL-backed OTP storage. createdAt is exposed as Unix milliseconds so the
// existing auth controller / client response shapes stay unchanged.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import { toEpochMs, toSqlDatetime } from "../utils/sqlValues.js";

// An OTP row expires 2 days after it is created (2d x 24h x 60m x 60s x 1000ms).
const OTP_TTL_MS = 2 * 24 * 60 * 60 * 1000;

// Used only if toSqlDatetime() can not make a datetime string.
const FALLBACK_SQL_DATETIME = "1970-01-01 00:00:01";

export interface OtpEntry {
  id: number;
  email: string;
  otp: string;
  attempts: number;
  used: boolean;
  createdAt: number;
}

interface OtpDbRow extends RowDataPacket {
  id: number;
  otp: string;
  email: string;
  attempts: number;
  used: boolean | number;
  createdAt: string | Date;
}

/** SQL datetime string + two days, returned as a SQL datetime string. */
function plusTwoDays(createdAt: string): string {
  const parsed = Date.parse(`${createdAt.replace(" ", "T")}Z`);
  const base = Number.isNaN(parsed) ? Date.now() : parsed;
  return new Date(base + OTP_TTL_MS)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
}

function mapOtp(row: OtpDbRow): OtpEntry {
  return {
    id: Number(row.id),
    email: row.email,
    otp: row.otp,
    attempts: Number(row.attempts ?? 0),
    used: Boolean(row.used),
    createdAt: toEpochMs(row.createdAt),
  };
}

export async function listOtps(): Promise<OtpEntry[]> {
  const [rows] = await pool.query<OtpDbRow[]>("SELECT * FROM otps ORDER BY id");
  return rows.map(mapOtp);
}

export async function findActiveOtp(email: string): Promise<OtpEntry | null> {
  const now = toSqlDatetime(Date.now()) ?? FALLBACK_SQL_DATETIME;
  const [rows] = await pool.query<OtpDbRow[]>(
    "SELECT * FROM otps WHERE email = ? AND used = FALSE AND expiresAt > ? ORDER BY id DESC LIMIT 1",
    [email, now]
  );
  return rows.length > 0 ? mapOtp(rows[0]) : null;
}

// True when this email has a verified (used) OTP that has not expired yet.
export async function hasUsedOtp(email: string): Promise<boolean> {
  const now = toSqlDatetime(Date.now()) ?? FALLBACK_SQL_DATETIME;
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM otps WHERE email = ? AND used = TRUE AND expiresAt > ? LIMIT 1",
    [email, now]
  );
  return rows.length > 0;
}

/**
 * Count one try BEFORE the code is compared. The check and the +1 are one
 * UPDATE, so many requests sent at the same time can not get extra tries.
 * Returns the new number of tries, or null when the limit was already reached.
 */
export async function useOtpAttempt(id: number, maxAttempts: number): Promise<number | null> {
  const [result] = await pool.query<ResultSetHeader>(
    "UPDATE otps SET attempts = attempts + 1 WHERE id = ? AND attempts < ?",
    [id, maxAttempts]
  );
  if (result.affectedRows === 0) return null;

  const [rows] = await pool.query<OtpDbRow[]>("SELECT attempts FROM otps WHERE id = ?", [id]);
  return rows.length > 0 ? Number(rows[0].attempts) : maxAttempts;
}

export async function markOtpUsed(id: number): Promise<void> {
  await pool.query("UPDATE otps SET used = TRUE WHERE id = ?", [id]);
}

export interface NewOtp {
  otp: string;
  attempts?: number;
  used?: boolean;
  createdAt?: number;
}

/** Remove any previous codes for this email and insert one fresh code. */
export async function replaceOtpsForEmail(email: string, data: NewOtp): Promise<OtpEntry> {
  await pool.query("DELETE FROM otps WHERE email = ?", [email]);

  const createdAt =
    toSqlDatetime(data.createdAt ?? Date.now()) ?? toSqlDatetime(Date.now()) ?? FALLBACK_SQL_DATETIME;
  const expiresAt = plusTwoDays(createdAt);
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO otps (otp, email, attempts, used, createdAt, expiresAt)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      String(data.otp),
      email,
      Number(data.attempts ?? 0),
      data.used ? 1 : 0,
      createdAt,
      expiresAt,
    ]
  );

  return {
    id: result.insertId,
    email,
    otp: String(data.otp),
    attempts: Number(data.attempts ?? 0),
    used: Boolean(data.used),
    createdAt: createdAt ? Date.parse(`${createdAt.replace(" ", "T")}Z`) : Date.now(),
  };
}

/** Persist attempts / used for an existing OTP row. */
export async function saveOtp(entry: OtpEntry): Promise<void> {
  await pool.query(
    "UPDATE otps SET attempts = ?, used = ? WHERE id = ?",
    [entry.attempts, entry.used ? 1 : 0, entry.id]
  );
}

export async function deleteOtpsByEmail(email: string): Promise<void> {
  await pool.query("DELETE FROM otps WHERE email = ?", [email]);
}
