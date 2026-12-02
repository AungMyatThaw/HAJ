import { definePort } from "../port.js";
import type { ApplicationData } from "../application.js";

// The job post facts the applicants page needs.
export interface ApplicationJobInfo {
  id: number;
  endDate: string | null;
  // 1 = active, 0 = inactive (1 when the job has no status row).
  isActive: number;
  title: string | null;
}

export interface NewApplication {
  jobId: number;
  name: string;
  email: string;
  phone: string;
  // null when the applicant gave no birth date.
  birthDate: string | null;
  cvPath: string;
  // ISO date-time text, e.g. "2026-12-02T10:00:00.000Z".
  appliedAt: string;
  status: string;
}

// Reads and writes the applications table.
// The real one is infrastructure/mysql/applicationRepository.ts.
export interface ApplicationRepository {
  findJobInfo(input: { jobId: number }): Promise<ApplicationJobInfo | null>;
  listByJobId(input: { jobId: number }): Promise<ApplicationData[]>;
  jobExists(input: { jobId: number }): Promise<boolean>;
  // Returns the new id.
  insert(input: NewApplication): Promise<number>;
  // ids must not be empty.
  listCvPathsByIds(input: { ids: number[] }): Promise<{ id: number; cvPath: string | null }[]>;
  // ids must not be empty. Returns how many rows were deleted.
  deleteByIds(input: { ids: number[] }): Promise<number>;
}

export const applicationRepository = definePort<ApplicationRepository>("ApplicationRepository");
