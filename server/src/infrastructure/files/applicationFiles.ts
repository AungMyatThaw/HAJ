// CV files on disk (implementation of the ApplicationFiles port).

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { ApplicationFiles } from "../../domain/ports/applicationFiles.js";
import { createZipWriter } from "./zip.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// CVs are stored under <project root>/data (e.g. data/uploads/cvs/).
// __dirname = server/src/infrastructure/files -> ../../../../data = project root /data
const uploadsBase = path.resolve(__dirname, "../../../../data");

// cvPath in DB: /uploads/cvs/cv-xxxx.pdf -> strip leading / and resolve under /data
function toAbsolutePath(cvPath: string): string {
  const relative = cvPath.replace(/^\//, "");
  return path.resolve(uploadsBase, relative);
}

export const diskApplicationFiles: ApplicationFiles = {
  findCv({ cvPath }) {
    if (!fs.existsSync(toAbsolutePath(cvPath))) return null;
    return { extension: path.extname(cvPath) };
  },

  removeCv({ cvPath }) {
    try {
      const absolute = toAbsolutePath(cvPath);
      if (fs.existsSync(absolute)) fs.unlinkSync(absolute);
    } catch (error) {
      console.warn("Failed to remove CV file:", error);
    }
  },

  zipCvs({ files }) {
    const zip = createZipWriter();
    for (const file of files) {
      zip.addFile({ name: file.name, data: fs.readFileSync(toAbsolutePath(file.cvPath)) });
    }
    return zip.finish();
  },
};
