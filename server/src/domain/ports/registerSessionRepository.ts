import { definePort } from "../port.js";

export interface RegisterSessionEntry {
  id: number;
  sid: string;
  step: number;
  email: string;
  packageLevel?: number;
  otpVerified: boolean;
  createdAt: number; // Unix ms
}

export interface NewRegisterSessionRow {
  sid: string;
  step: number;
  email: string;
  packageLevel?: number;
  otpVerified: boolean;
  /** The session expires this long after createdAt. */
  ttlMs: number;
}

// Stores registration sessions. "Active" means expiresAt is still in the future.
export interface RegisterSessionRepository {
  deleteExpired(): Promise<void>;
  insert(row: NewRegisterSessionRow): Promise<void>;
  listActive(): Promise<RegisterSessionEntry[]>;
  findActiveBySid(sid: string): Promise<RegisterSessionEntry | null>;
  /** Newest active session for this email. */
  findActiveByEmail(email: string): Promise<RegisterSessionEntry | null>;
  findActiveVerifiedByEmail(email: string): Promise<RegisterSessionEntry | null>;
  updateStep(input: { id: number; step: number }): Promise<void>;
  /** step = 1, otpVerified = false, new package. */
  resetForInvite(input: { id: number; packageLevel: number }): Promise<void>;
  /** Set a new expiresAt on this email's active sessions. */
  extendActiveByEmail(input: { email: string; expiresAtMs: number }): Promise<void>;
  /** step = 2, otpVerified = true on this email's active sessions. */
  markVerifiedByEmail(email: string): Promise<void>;
  deleteBySid(sid: string): Promise<void>;
  deleteByEmail(email: string): Promise<void>;
}

export const registerSessionRepository = definePort<RegisterSessionRepository>("RegisterSessionRepository");
