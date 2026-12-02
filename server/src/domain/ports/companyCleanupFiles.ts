import { definePort } from "../port.js";

// Removes a deleted company's files from disk. Errors are logged, not thrown.
export interface CompanyCleanupFiles {
  /** A stored path like "/uploads/..."; URLs and paths outside the project are skipped. */
  removeStoredFile(stored: string): Promise<void>;
  removeCompanyUploadFolder(companyId: number): Promise<void>;
  removeJobUploadFolder(jobId: number): Promise<void>;
}

export const companyCleanupFiles = definePort<CompanyCleanupFiles>("CompanyCleanupFiles");
