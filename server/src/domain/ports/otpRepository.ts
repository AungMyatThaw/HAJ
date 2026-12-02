import { definePort } from "../port.js";

export interface OtpEntry {
  id: number;
  email: string;
  otp: string;
  attempts: number;
  used: boolean;
  createdAt: number; // Unix ms
}

export interface NewOtpRow {
  email: string;
  otp: string;
  attempts: number;
  used: boolean;
  createdAtMs: number;
  /** The row expires this long after createdAt. */
  ttlMs: number;
}

// Stores one-time passwords. "Active" means not used and not expired yet.
export interface OtpRepository {
  listAll(): Promise<OtpEntry[]>;
  findActiveByEmail(email: string): Promise<OtpEntry | null>;
  hasUsedNotExpired(email: string): Promise<boolean>;
  /**
   * +1 try in ONE update, only while attempts < maxAttempts.
   * Returns the new number of tries, or null when the limit was already reached.
   */
  incrementAttempts(input: { id: number; maxAttempts: number }): Promise<number | null>;
  markUsed(id: number): Promise<void>;
  insert(row: NewOtpRow): Promise<OtpEntry>;
  saveState(input: { id: number; attempts: number; used: boolean }): Promise<void>;
  deleteByEmail(email: string): Promise<void>;
}

export const otpRepository = definePort<OtpRepository>("OtpRepository");
