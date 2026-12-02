// Job files on disk (job images and applicant CVs).

import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import type { JobFiles } from "../../domain/ports/jobFiles.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Uploaded files live under <repo>/data/uploads. A URL like
// "/uploads/jobs/5/a.jpg" maps to <DATA_DIR>/uploads/jobs/5/a.jpg.
// This file is one folder deeper than src/services, so one more "../".
const DATA_DIR = path.resolve(__dirname, "../../../../data");
const CVS_DIR = path.join(DATA_DIR, "uploads", "cvs");

function imageUrlToFilePath(url: string): string {
  return path.resolve(DATA_DIR, url.replace(/^\/+/, ""));
}

function cvPathToFilePath(cvPath: string): string {
  return path.resolve(CVS_DIR, path.basename(cvPath));
}

// Delete files. A missing file is fine: deleting twice gives the same result.
async function removeFilePaths(filePaths: string[]): Promise<void> {
  for (const filePath of filePaths) {
    try {
      await fs.unlink(filePath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        console.log("Could not delete file:", filePath, err);
      }
    }
  }
}

export const diskJobFiles: JobFiles = {
  async removeFiles({ cvPaths, imageUrls }) {
    await removeFilePaths([...cvPaths.map(cvPathToFilePath), ...imageUrls.map(imageUrlToFilePath)]);
  },
};
