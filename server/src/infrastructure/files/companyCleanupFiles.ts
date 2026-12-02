// File system implementation of CompanyCleanupFiles.

import { unlink, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CompanyCleanupFiles } from "../../domain/ports/companyCleanupFiles.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// This file is at server/src/infrastructure/files, so 4 levels up is the repo root.
const DATA_ROOT = path.resolve(__dirname, "../../../../data");
const CLIENT_PUBLIC_ROOT = path.resolve(__dirname, "../../../../client/public");
const FILE_ROOTS = [DATA_ROOT, CLIENT_PUBLIC_ROOT];

const COMPANIES_UPLOAD_DIR = path.join(DATA_ROOT, "uploads", "companies");
const JOBS_UPLOAD_DIR = path.join(DATA_ROOT, "uploads", "jobs");

async function removeFile(stored: string): Promise<void> {
  if (/^https?:\/\//i.test(stored)) return;

  let p = stored.split("?")[0];
  try {
    p = decodeURIComponent(p);
  } catch {
    // keep p as is
  }
  const relative = p.replace(/^[/\\]+/, "");

  for (const root of FILE_ROOTS) {
    const resolved = path.resolve(root, relative);
    if (!resolved.startsWith(root + path.sep)) {
      console.log("Skipped file outside the project folder:", stored);
      continue;
    }
    try {
      await unlink(resolved);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        console.log("Could not delete file:", stored, err);
      }
    }
  }
}

async function removeNumberedFolder({ base, id }: { base: string; id: number }): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) return;
  const target = path.join(base, String(id));
  if (!target.startsWith(base + path.sep)) return;
  try {
    await rm(target, { recursive: true, force: true });
  } catch (err) {
    console.log("Could not delete folder:", target, err);
  }
}

export const fsCompanyCleanupFiles: CompanyCleanupFiles = {
  removeStoredFile: removeFile,
  removeCompanyUploadFolder: (companyId: number) =>
    removeNumberedFolder({ base: COMPANIES_UPLOAD_DIR, id: companyId }),
  removeJobUploadFolder: (jobId: number) =>
    removeNumberedFolder({ base: JOBS_UPLOAD_DIR, id: jobId }),
};
