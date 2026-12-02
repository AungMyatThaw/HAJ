// services/registerSessionService.ts
// Registration sessions (chief-admin invite / register flow), stored through
// registerSessionRepository.
//
// - The controller/client field is `packageLevel` (30/60/90 days).
// - Sessions expire 48 hours after creation via expiresAt; expired sessions are
//   never returned and are periodically removed.

import crypto from "crypto";
import { registerSessionRepository } from "../domain/ports/registerSessionRepository.js";
import type { RegisterSessionEntry } from "../domain/ports/registerSessionRepository.js";

export type { RegisterSessionEntry };

// A session lives 48 hours (48h x 60m x 60s x 1000ms).
const SESSION_TTL_MS = 48 * 60 * 60 * 1000;

// The sid is the token in the invitation link, so it must not be guessable.
// 24 random bytes -> 32 URL-safe characters (fits sid VARCHAR(100)).
const SID_RANDOM_BYTES = 24;

function generateSid(): string {
  return crypto.randomBytes(SID_RANDOM_BYTES).toString("base64url");
}

async function createRegisterSession(input: {
  step: number;
  email: string;
  packageLevel?: number;
  otpVerified: boolean;
}): Promise<string> {
  const repo = registerSessionRepository.get();
  await repo.deleteExpired(); // housekeeping: keeps the table small

  const sid = generateSid();
  await repo.insert({
    sid,
    step: input.step,
    email: input.email,
    packageLevel: input.packageLevel,
    otpVerified: input.otpVerified,
    ttlMs: SESSION_TTL_MS,
  });
  return sid;
}

export async function listActiveRegisterSessions(): Promise<RegisterSessionEntry[]> {
  return registerSessionRepository.get().listActive();
}

export async function findRegisterSessionBySid(sid: string): Promise<RegisterSessionEntry | null> {
  return registerSessionRepository.get().findActiveBySid(sid);
}

/** Newest active session for this email. */
export async function findRegisterSessionByEmail(email: string): Promise<RegisterSessionEntry | null> {
  return registerSessionRepository.get().findActiveByEmail(email);
}

/** An active session for this email whose OTP was already verified. */
export async function findVerifiedRegisterSession(email: string): Promise<RegisterSessionEntry | null> {
  return registerSessionRepository.get().findActiveVerifiedByEmail(email);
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
      await registerSessionRepository.get().updateStep({ id: existing.id, step });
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
export async function startChiefRegisterSession({
  email,
  packageLevel,
}: {
  email: string;
  packageLevel: number;
}): Promise<string> {
  const existing = await findRegisterSessionByEmail(email);
  if (existing) {
    await registerSessionRepository.get().resetForInvite({ id: existing.id, packageLevel });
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
  await registerSessionRepository.get().extendActiveByEmail({
    email,
    expiresAtMs: Date.now() + REGISTERED_SESSION_TTL_MS,
  });
}

/** OTP verified: move this email's active sessions to step 2. */
export async function markEmailVerified(email: string): Promise<void> {
  await registerSessionRepository.get().markVerifiedByEmail(email);
}

export async function removeRegisterSession(sid: string): Promise<void> {
  await registerSessionRepository.get().deleteBySid(sid);
}

export async function removeRegisterSessionsByEmail(email: string): Promise<void> {
  await registerSessionRepository.get().deleteByEmail(email);
}
