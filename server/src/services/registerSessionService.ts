// SQL-backed registration sessions.
// JSON's packageLevel maps to SQL's packageLvl; createdAt stays Unix ms externally.

import type { RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import { toEpochMs, toSqlDatetime } from "../utils/sqlValues.js";

export interface RegisterSessionEntry {
  sid: string;
  step: 1 | 2;
  email: string;
  packageLevel?: number;
  otpVerified: boolean;
  createdAt: number;
}

type RegisterSessionPatch = Partial<Omit<RegisterSessionEntry, "sid" | "createdAt">>;

interface SessionDbRow extends RowDataPacket {
  id: number;
  sid: string;
  step: number;
  email: string;
  packageLvl: number | null;
  otpVerified: boolean | number;
  createdAt: string | Date;
}

function mapSession(row: SessionDbRow): RegisterSessionEntry {
  return {
    sid: row.sid,
    step: Number(row.step) as 1 | 2,
    email: row.email,
    packageLevel: row.packageLvl === null || row.packageLvl === undefined ? undefined : Number(row.packageLvl),
    otpVerified: Boolean(row.otpVerified),
    createdAt: toEpochMs(row.createdAt),
  };
}

// Expired sessions (older than 48 hours) are ignored, matching the JSON helper.
export async function listRegisterSessions(): Promise<RegisterSessionEntry[]> {
  const [rows] = await pool.query<SessionDbRow[]>(
    `SELECT * FROM registerSessions
      WHERE createdAt >= NOW() - INTERVAL 48 HOUR
      ORDER BY id`
  );
  return rows.map(mapSession);
}

export async function findSessionBySid(sid: string): Promise<RegisterSessionEntry | null> {
  const [rows] = await pool.query<SessionDbRow[]>(
    `SELECT * FROM registerSessions
      WHERE sid = ? AND createdAt >= NOW() - INTERVAL 48 HOUR
      LIMIT 1`,
    [sid]
  );
  return rows.length > 0 ? mapSession(rows[0]) : null;
}

export async function findSessionByEmail(email: string): Promise<RegisterSessionEntry | null> {
  const [rows] = await pool.query<SessionDbRow[]>(
    `SELECT * FROM registerSessions
      WHERE email = ? AND createdAt >= NOW() - INTERVAL 48 HOUR
      ORDER BY id DESC LIMIT 1`,
    [email]
  );
  return rows.length > 0 ? mapSession(rows[0]) : null;
}

export async function upsertRegisterSession(session: RegisterSessionEntry): Promise<void> {
  await pool.query(
    `INSERT INTO registerSessions (sid, step, email, packageLvl, otpVerified, createdAt)
     VALUES (?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))
     ON DUPLICATE KEY UPDATE
       step = VALUES(step),
       email = VALUES(email),
       packageLvl = VALUES(packageLvl),
       otpVerified = VALUES(otpVerified)`,
    [
      session.sid,
      Number(session.step),
      session.email,
      session.packageLevel === undefined ? null : Number(session.packageLevel),
      session.otpVerified ? 1 : 0,
      toSqlDatetime(session.createdAt),
    ]
  );
}

export async function updateSessionByEmail(
  email: string,
  patch: RegisterSessionPatch
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (patch.step !== undefined) {
    sets.push("step = ?");
    values.push(Number(patch.step));
  }
  if (patch.email !== undefined) {
    sets.push("email = ?");
    values.push(patch.email);
  }
  if (patch.packageLevel !== undefined) {
    sets.push("packageLvl = ?");
    values.push(patch.packageLevel === undefined ? null : Number(patch.packageLevel));
  }
  if (patch.otpVerified !== undefined) {
    sets.push("otpVerified = ?");
    values.push(patch.otpVerified ? 1 : 0);
  }

  if (sets.length === 0) return;

  values.push(email);
  await pool.query(
    `UPDATE registerSessions SET ${sets.join(", ")} WHERE email = ?`,
    values
  );
}

export async function deleteSessionBySid(sid: string): Promise<void> {
  await pool.query("DELETE FROM registerSessions WHERE sid = ?", [sid]);
}

export async function deleteSessionsByEmail(email: string): Promise<void> {
  await pool.query("DELETE FROM registerSessions WHERE email = ?", [email]);
}
