// MySQL implementation of OtpRepository. createdAt is returned as Unix
// milliseconds so the auth controller / client response shapes stay unchanged.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import { toEpochMs, toSqlDatetime } from "../sqlValues.js";
import type { NewOtpRow, OtpEntry, OtpRepository } from "../../domain/ports/otpRepository.js";

// Used only if toSqlDatetime() can not make a datetime string.
const FALLBACK_SQL_DATETIME = "1970-01-01 00:00:01";

interface OtpDbRow extends RowDataPacket {
  id: number;
  otp: string;
  email: string;
  attempts: number;
  used: boolean | number;
  createdAt: string | Date;
}

/** SQL datetime string + ttlMs, returned as a SQL datetime string. */
function addMsToSqlDatetime({ createdAt, ttlMs }: { createdAt: string; ttlMs: number }): string {
  const parsed = Date.parse(`${createdAt.replace(" ", "T")}Z`);
  const base = Number.isNaN(parsed) ? Date.now() : parsed;
  return new Date(base + ttlMs)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
}

function nowSql(): string {
  return toSqlDatetime(Date.now()) ?? FALLBACK_SQL_DATETIME;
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

export const mysqlOtpRepository: OtpRepository = {
  async listAll(): Promise<OtpEntry[]> {
    const [rows] = await pool.query<OtpDbRow[]>("SELECT * FROM otps ORDER BY id");
    return rows.map(mapOtp);
  },

  async findActiveByEmail(email: string): Promise<OtpEntry | null> {
    const now = nowSql();
    const [rows] = await pool.query<OtpDbRow[]>(
      "SELECT * FROM otps WHERE email = ? AND used = FALSE AND expiresAt > ? ORDER BY id DESC LIMIT 1",
      [email, now]
    );
    return rows.length > 0 ? mapOtp(rows[0]) : null;
  },

  async hasUsedNotExpired(email: string): Promise<boolean> {
    const now = nowSql();
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT 1 FROM otps WHERE email = ? AND used = TRUE AND expiresAt > ? LIMIT 1",
      [email, now]
    );
    return rows.length > 0;
  },

  // The check and the +1 are one UPDATE, so many requests sent at the same
  // time can not get extra tries.
  async incrementAttempts({ id, maxAttempts }: { id: number; maxAttempts: number }): Promise<number | null> {
    const [result] = await pool.query<ResultSetHeader>(
      "UPDATE otps SET attempts = attempts + 1 WHERE id = ? AND attempts < ?",
      [id, maxAttempts]
    );
    if (result.affectedRows === 0) return null;

    const [rows] = await pool.query<OtpDbRow[]>("SELECT attempts FROM otps WHERE id = ?", [id]);
    return rows.length > 0 ? Number(rows[0].attempts) : maxAttempts;
  },

  async markUsed(id: number): Promise<void> {
    await pool.query("UPDATE otps SET used = TRUE WHERE id = ?", [id]);
  },

  async insert(row: NewOtpRow): Promise<OtpEntry> {
    const createdAt =
      toSqlDatetime(row.createdAtMs) ?? toSqlDatetime(Date.now()) ?? FALLBACK_SQL_DATETIME;
    const expiresAt = addMsToSqlDatetime({ createdAt, ttlMs: row.ttlMs });
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO otps (otp, email, attempts, used, createdAt, expiresAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [row.otp, row.email, row.attempts, row.used ? 1 : 0, createdAt, expiresAt]
    );

    return {
      id: result.insertId,
      email: row.email,
      otp: row.otp,
      attempts: row.attempts,
      used: row.used,
      createdAt: createdAt ? Date.parse(`${createdAt.replace(" ", "T")}Z`) : Date.now(),
    };
  },

  async saveState({ id, attempts, used }: { id: number; attempts: number; used: boolean }): Promise<void> {
    await pool.query(
      "UPDATE otps SET attempts = ?, used = ? WHERE id = ?",
      [attempts, used ? 1 : 0, id]
    );
  },

  async deleteByEmail(email: string): Promise<void> {
    await pool.query("DELETE FROM otps WHERE email = ?", [email]);
  },
};
