// OTP storage (through otpRepository). createdAt is exposed as Unix milliseconds
// so the existing auth controller / client response shapes stay unchanged.

import { otpRepository } from "../domain/ports/otpRepository.js";
import type { OtpEntry } from "../domain/ports/otpRepository.js";

export type { OtpEntry };

// An OTP row expires 2 days after it is created (2d x 24h x 60m x 60s x 1000ms).
const OTP_TTL_MS = 2 * 24 * 60 * 60 * 1000;

export async function listOtps(): Promise<OtpEntry[]> {
  return otpRepository.get().listAll();
}

export async function findActiveOtp(email: string): Promise<OtpEntry | null> {
  return otpRepository.get().findActiveByEmail(email);
}

// True when this email has a verified (used) OTP that has not expired yet.
export async function hasUsedOtp(email: string): Promise<boolean> {
  return otpRepository.get().hasUsedNotExpired(email);
}

/**
 * Count one try BEFORE the code is compared. The check and the +1 are one
 * UPDATE, so many requests sent at the same time can not get extra tries.
 * Returns the new number of tries, or null when the limit was already reached.
 */
export async function useOtpAttempt({
  id,
  maxAttempts,
}: {
  id: number;
  maxAttempts: number;
}): Promise<number | null> {
  return otpRepository.get().incrementAttempts({ id, maxAttempts });
}

export async function markOtpUsed(id: number): Promise<void> {
  await otpRepository.get().markUsed(id);
}

export interface NewOtp {
  otp: string;
  attempts?: number;
  used?: boolean;
  createdAt?: number;
}

/** Remove any previous codes for this email and insert one fresh code. */
export async function replaceOtpsForEmail({
  email,
  data,
}: {
  email: string;
  data: NewOtp;
}): Promise<OtpEntry> {
  const repo = otpRepository.get();
  await repo.deleteByEmail(email);

  return repo.insert({
    email,
    otp: String(data.otp),
    attempts: Number(data.attempts ?? 0),
    used: Boolean(data.used),
    createdAtMs: data.createdAt ?? Date.now(),
    ttlMs: OTP_TTL_MS,
  });
}

/** Persist attempts / used for an existing OTP row. */
export async function saveOtp(entry: OtpEntry): Promise<void> {
  await otpRepository.get().saveState({ id: entry.id, attempts: entry.attempts, used: entry.used });
}

export async function deleteOtpsByEmail(email: string): Promise<void> {
  await otpRepository.get().deleteByEmail(email);
}
