// services/registerSessionService.ts
// SQL-backed registration sessions (chief-admin invite / register flow).
//
// - createdAt is always written by code as a UTC string (toSqlDatetime), never left
//   to the column default, so it matches how toEpochMs reads it back.
// - The controller/client field is `packageLevel` (30/60/90 days); the column is `packageLvl`.
// - Sessions older than 48 hours count as expired and are never returned.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import { toEpochMs, toSqlDatetime } from "../utils/sqlValues.js";

const SESSION_TTL_MS = 48 * 60 * 60 * 1000;

export interface RegisterSessionEntry {
  id: number;
  sid: string;
  step: number;
  email: string;
  packageLevel?: number;
  otpVerified: boolean;
  createdAt: number; // Unix ms
}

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

function generateSid(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
}

// Anything created before this moment is expired.
function expiryCutoff(): string {
  return toSqlDatetime(Date.now() - SESSION_TTL_MS) ?? "1970-01-01 00:00:01";
}

async function deleteExpiredSessions(): Promise<void> {
  await pool.query("DELETE FROM registerSessions WHERE createdAt <= ?", [expiryCutoff()]);
}

async function createRegisterSession(input: {
  step: number;
  email: string;
  packageLevel?: number;
  otpVerified: boolean;
}): Promise<string> {
  await deleteExpiredSessions(); // housekeeping: keeps the table small

  const sid = generateSid();
  await pool.query<ResultSetHeader>(
    `INSERT INTO registerSessions (sid, step, email, packageLvl, otpVerified, createdAt)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      sid,
      input.step,
      input.email,
      input.packageLevel ?? null,
      input.otpVerified ? 1 : 0,
      toSqlDatetime(Date.now()),
    ]
  );
  return sid;
}

export async function listActiveRegisterSessions(): Promise<RegisterSessionEntry[]> {
  const [rows] = await pool.query<RegisterSessionDbRow[]>(
    "SELECT * FROM registerSessions WHERE createdAt > ? ORDER BY id",
    [expiryCutoff()]
  );
  return rows.map(mapSession);
}

export async function findRegisterSessionBySid(sid: string): Promise<RegisterSessionEntry | null> {
  const [rows] = await pool.query<RegisterSessionDbRow[]>(
    "SELECT * FROM registerSessions WHERE sid = ? AND createdAt > ? LIMIT 1",
    [sid, expiryCutoff()]
  );
  return rows.length > 0 ? mapSession(rows[0]) : null;
}

/** Newest active session for this email. */
export async function findRegisterSessionByEmail(email: string): Promise<RegisterSessionEntry | null> {
  const [rows] = await pool.query<RegisterSessionDbRow[]>(
    "SELECT * FROM registerSessions WHERE email = ? AND createdAt > ? ORDER BY id DESC LIMIT 1",
    [email, expiryCutoff()]
  );
  return rows.length > 0 ? mapSession(rows[0]) : null;
}

/** An active session for this email whose OTP was already verified. */
export async function findVerifiedRegisterSession(email: string): Promise<RegisterSessionEntry | null> {
  const [rows] = await pool.query<RegisterSessionDbRow[]>(
    `SELECT * FROM registerSessions
     WHERE email = ? AND otpVerified = TRUE AND createdAt > ?
     ORDER BY id DESC LIMIT 1`,
    [email, expiryCutoff()]
  );
  return rows.length > 0 ? mapSession(rows[0]) : null;
}

export interface UpsertRegisterSessionInput {
  sid?: string;
  step: number;
  email: string;
  packageLevel?: number;
  otpVerified?: boolean;
}

/**
 * Update the session with this sid, or create a new one if it doesn't exist (or expired).
 * Never downgrades: step only goes forward, otpVerified never goes back to false.
 * Returns the sid.
 */
export async function upsertRegisterSession(input: UpsertRegisterSessionInput): Promise<string> {
  const email = input.email.trim();

  if (input.sid) {
    const existing = await findRegisterSessionBySid(input.sid);
    if (existing) {
      const step = input.step >= existing.step ? input.step : existing.step;
      const otpVerified = !!input.otpVerified || existing.otpVerified;
      const packageLevel = input.packageLevel ? Number(input.packageLevel) : existing.packageLevel;

      await pool.query(
        "UPDATE registerSessions SET step = ?, email = ?, packageLvl = ?, otpVerified = ? WHERE id = ?",
        [step, email, packageLevel ?? null, otpVerified ? 1 : 0, existing.id]
      );
      return existing.sid;
    }
  }

  return createRegisterSession({
    step: input.step,
    email,
    packageLevel: input.packageLevel ? Number(input.packageLevel) : undefined,
    otpVerified: !!input.otpVerified,
  });
}

/** Chief-admin invite: reset this email's session to step 1 (or create one). Returns the sid. */
export async function startChiefRegisterSession(email: string, packageLevel: number): Promise<string> {
  const existing = await findRegisterSessionByEmail(email);
  if (existing) {
    await pool.query(
      "UPDATE registerSessions SET step = 1, packageLvl = ?, otpVerified = FALSE WHERE id = ?",
      [packageLevel, existing.id]
    );
    return existing.sid;
  }
  return createRegisterSession({ step: 1, email, packageLevel, otpVerified: false });
}

/** OTP verified: move this email's active sessions to step 2. */
export async function markEmailVerified(email: string): Promise<void> {
  await pool.query(
    "UPDATE registerSessions SET step = 2, otpVerified = TRUE WHERE email = ? AND createdAt > ?",
    [email, expiryCutoff()]
  );
}

export async function removeRegisterSession(sid: string): Promise<void> {
  await pool.query("DELETE FROM registerSessions WHERE sid = ?", [sid]);
}

export async function removeRegisterSessionsByEmail(email: string): Promise<void> {
  await pool.query("DELETE FROM registerSessions WHERE email = ?", [email]);
}