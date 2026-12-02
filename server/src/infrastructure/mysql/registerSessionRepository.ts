// MySQL implementation of RegisterSessionRepository.
// - createdAt is always written by code as a UTC string (toSqlDatetime), never left
//   to the column default, so it matches how toEpochMs reads it back.
// - The API field is `packageLevel` (30/60/90 days); the column is `packageLvl`.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import { toEpochMs, toSqlDatetime } from "../sqlValues.js";
import type {
  NewRegisterSessionRow,
  RegisterSessionEntry,
  RegisterSessionRepository,
} from "../../domain/ports/registerSessionRepository.js";

// Used only if toSqlDatetime() can not make a datetime string.
const FALLBACK_SQL_DATETIME = "1970-01-01 00:00:01";

interface RegisterSessionDbRow extends RowDataPacket {
  id: number;
  sid: string;
  step: number;
  email: string;
  packageLvl: number | null;
  otpVerified: boolean | number;
  createdAt: string | Date;
}

function mapSession(row: RegisterSessionDbRow): RegisterSessionEntry {
  return {
    id: Number(row.id),
    sid: row.sid,
    step: Number(row.step),
    email: row.email,
    packageLevel: row.packageLvl === null ? undefined : Number(row.packageLvl),
    otpVerified: Boolean(row.otpVerified),
    createdAt: toEpochMs(row.createdAt),
  };
}

// Current SQL datetime; a session is active only while expiresAt > now.
function nowSql(): string {
  return toSqlDatetime(Date.now()) ?? FALLBACK_SQL_DATETIME;
}

// expiresAt is derived from the createdAt string written by code (UTC).
function expiryFrom({ createdAt, ttlMs }: { createdAt: string; ttlMs: number }): string {
  const parsed = Date.parse(`${createdAt.replace(" ", "T")}Z`);
  const base = Number.isNaN(parsed) ? Date.now() : parsed;
  return new Date(base + ttlMs).toISOString().slice(0, 19).replace("T", " ");
}

export const mysqlRegisterSessionRepository: RegisterSessionRepository = {
  async deleteExpired(): Promise<void> {
    await pool.query("DELETE FROM registerSessions WHERE expiresAt <= ?", [nowSql()]);
  },

  async insert(row: NewRegisterSessionRow): Promise<void> {
    const createdAt = toSqlDatetime(Date.now()) ?? FALLBACK_SQL_DATETIME;
    await pool.query<ResultSetHeader>(
      `INSERT INTO registerSessions (sid, step, email, packageLvl, otpVerified, createdAt, expiresAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        row.sid,
        row.step,
        row.email,
        row.packageLevel ?? null,
        row.otpVerified ? 1 : 0,
        createdAt,
        expiryFrom({ createdAt, ttlMs: row.ttlMs }),
      ]
    );
  },

  async listActive(): Promise<RegisterSessionEntry[]> {
    const [rows] = await pool.query<RegisterSessionDbRow[]>(
      "SELECT * FROM registerSessions WHERE expiresAt > ? ORDER BY id",
      [nowSql()]
    );
    return rows.map(mapSession);
  },

  async findActiveBySid(sid: string): Promise<RegisterSessionEntry | null> {
    const [rows] = await pool.query<RegisterSessionDbRow[]>(
      "SELECT * FROM registerSessions WHERE sid = ? AND expiresAt > ? LIMIT 1",
      [sid, nowSql()]
    );
    return rows.length > 0 ? mapSession(rows[0]) : null;
  },

  async findActiveByEmail(email: string): Promise<RegisterSessionEntry | null> {
    const [rows] = await pool.query<RegisterSessionDbRow[]>(
      "SELECT * FROM registerSessions WHERE email = ? AND expiresAt > ? ORDER BY id DESC LIMIT 1",
      [email, nowSql()]
    );
    return rows.length > 0 ? mapSession(rows[0]) : null;
  },

  async findActiveVerifiedByEmail(email: string): Promise<RegisterSessionEntry | null> {
    const [rows] = await pool.query<RegisterSessionDbRow[]>(
      `SELECT * FROM registerSessions
       WHERE email = ? AND otpVerified = TRUE AND expiresAt > ?
       ORDER BY id DESC LIMIT 1`,
      [email, nowSql()]
    );
    return rows.length > 0 ? mapSession(rows[0]) : null;
  },

  async updateStep({ id, step }: { id: number; step: number }): Promise<void> {
    await pool.query("UPDATE registerSessions SET step = ? WHERE id = ?", [step, id]);
  },

  async resetForInvite({ id, packageLevel }: { id: number; packageLevel: number }): Promise<void> {
    await pool.query(
      "UPDATE registerSessions SET step = 1, packageLvl = ?, otpVerified = FALSE WHERE id = ?",
      [packageLevel, id]
    );
  },

  async extendActiveByEmail({ email, expiresAtMs }: { email: string; expiresAtMs: number }): Promise<void> {
    const expiresAt = toSqlDatetime(expiresAtMs) ?? FALLBACK_SQL_DATETIME;
    await pool.query(
      "UPDATE registerSessions SET expiresAt = ? WHERE email = ? AND expiresAt > ?",
      [expiresAt, email, nowSql()]
    );
  },

  async markVerifiedByEmail(email: string): Promise<void> {
    await pool.query(
      "UPDATE registerSessions SET step = 2, otpVerified = TRUE WHERE email = ? AND expiresAt > ?",
      [email, nowSql()]
    );
  },

  async deleteBySid(sid: string): Promise<void> {
    await pool.query("DELETE FROM registerSessions WHERE sid = ?", [sid]);
  },

  async deleteByEmail(email: string): Promise<void> {
    await pool.query("DELETE FROM registerSessions WHERE email = ?", [email]);
  },
};
