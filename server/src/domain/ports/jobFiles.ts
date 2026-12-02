import { definePort } from "../port.js";

// Uploaded files that belong to job posts.
// The real one is infrastructure/files/jobFiles.ts.
export interface JobFiles {
  // Delete CV files (by applications.cvPath) and then image files (by "/uploads/..." URL).
  // A missing file is fine.
  removeFiles(input: { cvPaths: string[]; imageUrls: string[] }): Promise<void>;
}

export const jobFiles = definePort<JobFiles>("JobFiles");
