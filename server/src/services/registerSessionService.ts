// services/registerSessionService.ts
// SQL-backed registration sessions (chief-admin invite / register flow).
//
// - createdAt is always written by code as a UTC string (toSqlDatetime), never left
//   to the column default, so it matches how toEpochMs reads it back.
// - The controller/client field is `packageLevel` (30/60/90 days); the column is `packageLvl`.
// - Sessions expire 48 hours after creation via expiresAt; expired sessions are
//   never returned and are periodically removed.

import crypto from "crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import { toEpochMs, toSqlDatetime } from "../utils/sqlValues.js";

// A session lives 48 hours (48h x 60m x 60s x 1000ms).
const SESSION_TTL_MS = 48 * 60 * 60 * 1000;

// Used only if toSqlDatetime() can not make a datetime string.
const FALLBACK_SQL_DATETIME = "1970-01-01 00:00:01";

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

// The sid is the token in the invitation link, so it must not be guessable.
// 24 random bytes -> 32 URL-safe characters (fits sid VARCHAR(100)).
const SID_RANDOM_BYTES = 24;

function generateSid(): string {
  return crypto.randomBytes(SID_RANDOM_BYTES).toString("base64url");
}

// Current SQL datetime; a session is active only while expiresAt > now.
function nowSql(): string {
  return toSqlDatetime(Date.now()) ?? FALLBACK_SQL_DATETIME;
}

// expiresAt is derived from the createdAt string written by code (UTC).
function expiryFrom(createdAt: string): string {
  const parsed = Date.parse(`${createdAt.replace(" ", "T")}Z`);
  const base = Number.isNaN(parsed) ? Date.now() : parsed;
  return new Date(base + SESSION_TTL_MS).toISOString().slice(0, 19).replace("T", " ");
}

async function deleteExpiredSessions(): Promise<void> {
  await pool.query("DELETE FROM registerSessions WHERE expiresAt <= ?", [nowSql()]);
}

async function createRegisterSession(input: {
  step: number;
  email: string;
  packageLevel?: number;
  otpVerified: boolean;
}): Promise<string> {
  await deleteExpiredSessions(); // housekeeping: keeps the table small

  const sid = generateSid();
  const createdAt = toSqlDatetime(Date.now()) ?? FALLBACK_SQL_DATETIME;
  await pool.query<ResultSetHeader>(
    `INSERT INTO registerSessions (sid, step, email, packageLvl, otpVerified, createdAt, expiresAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      sid,
      input.step,
      input.email,
      input.packageLevel ?? null,
      input.otpVerified ? 1 : 0,
      createdAt,
      expiryFrom(createdAt),
    ]
  );
  return sid;
}

export async function listActiveRegisterSessions(): Promise<RegisterSessionEntry[]> {
  const [rows] = await pool.query<RegisterSessionDbRow[]>(
    "SELECT * FROM registerSessions WHERE expiresAt > ? ORDER BY id",
    [nowSql()]
  );
  return rows.map(mapSession);
}

export async function findRegisterSessionBySid(sid: string): Promise<RegisterSessionEntry | null> {
  const [rows] = await pool.query<RegisterSessionDbRow[]>(
    "SELECT * FROM registerSessions WHERE sid = ? AND expiresAt > ? LIMIT 1",
    [sid, nowSql()]
  );
  return rows.length > 0 ? mapSession(rows[0]) : null;
}

/** Newest active session for this email. */
export async function findRegisterSessionByEmail(email: string): Promise<RegisterSessionEntry | null> {
  const [rows] = await pool.query<RegisterSessionDbRow[]>(
    "SELECT * FROM registerSessions WHERE email = ? AND expiresAt > ? ORDER BY id DESC LIMIT 1",
    [email, nowSql()]
  );
  return rows.length > 0 ? mapSession(rows[0]) : null;
}

/** An active session for this email whose OTP was already verified. */
export async function findVerifiedRegisterSession(email: string): Promise<RegisterSessionEntry | null> {
  const [rows] = await pool.query<RegisterSessionDbRow[]>(
    `SELECT * FROM registerSessions
     WHERE email = ? AND otpVerified = TRUE AND expiresAt > ?
     ORDER BY id DESC LIMIT 1`,
    [email, nowSql()]
  );
  return rows.length > 0 ? mapSession(rows[0]) : null;
}

// Values the client may send. otpVerified and packageLevel are NOT here:
// only the server sets them (markEmailVerified / startChiefRegisterSession).
export interface UpsertRegisterSessionInput {
  sid?: string;
  step: number;
  email: string;
}

/**
 * Update the session with this sid, or create a new one if it doesn't exist (or expired).
 * Only the step can change, and it only goes forward. The email, package and
 * otpVerified of an existing session are kept as they are.
 * Returns the sid.
 */
export async function upsertRegisterSession(input: UpsertRegisterSessionInput): Promise<string> {
  if (input.sid) {
    const existing = await findRegisterSessionBySid(input.sid);
    if (existing) {
      const step = input.step >= existing.step ? input.step : existing.step;
      await pool.query("UPDATE registerSessions SET step = ? WHERE id = ?", [step, existing.id]);
      return existing.sid;
    }
  }

  return createRegisterSession({
    step: input.step,
    email: input.email.trim(),
    otpVerified: false,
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

// After the chief admin is registered, the session is kept this long, so the
// package chosen at invitation is still there when the company is created.
const REGISTERED_SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * The chief admin finished registration: keep this email's active sessions
 * (they hold the package days) until the company is created, even after 48h.
 * createCompany removes them when it is done.
 */
export async function keepRegisterSessionsUntilCompanyCreated(email: string): Promise<void> {
  const expiresAt = toSqlDatetime(Date.now() + REGISTERED_SESSION_TTL_MS) ?? FALLBACK_SQL_DATETIME;
  await pool.query(
    "UPDATE registerSessions SET expiresAt = ? WHERE email = ? AND expiresAt > ?",
    [expiresAt, email, nowSql()]
  );
}

/** OTP verified: move this email's active sessions to step 2. */
export async function markEmailVerified(email: string): Promise<void> {
  await pool.query(
    "UPDATE registerSessions SET step = 2, otpVerified = TRUE WHERE email = ? AND expiresAt > ?",
    [email, nowSql()]
  );
}

export async function removeRegisterSession(sid: string): Promise<void> {
  await pool.query("DELETE FROM registerSessions WHERE sid = ?", [sid]);
}

export async function removeRegisterSessionsByEmail(email: string): Promise<void> {
  await pool.query("DELETE FROM registerSessions WHERE email = ?", [email]);
}