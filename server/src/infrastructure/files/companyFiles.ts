// Company files on disk, under data/uploads/companies/<id>/.

import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import type { CompanyFiles, LogoFile } from "../../domain/ports/companyFiles.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// This file is one folder deeper than src/services, so one more "../".
const UPLOADS_DIR = path.resolve(__dirname, "../../../../data/uploads");
const COMPANIES_DIR = path.resolve(__dirname, "../../../../data/uploads/companies");

// File names that count as a logo image (checked without case).
const LOGO_FILE_PATTERN = /\.(png|jpe?g|webp|gif|avif)$/i;

export const localCompanyFiles: CompanyFiles = {
  async findNewestLogoFile(companyId) {
    try {
      const dir = path.resolve(COMPANIES_DIR, String(companyId), "logo");
      const names = await fs.readdir(dir);
      let best: LogoFile | null = null;

      for (const name of names) {
        if (!LOGO_FILE_PATTERN.test(name)) continue;
        const { mtimeMs } = await fs.stat(path.join(dir, name));
        if (!best || mtimeMs > best.mtimeMs) best = { name, mtimeMs };
      }

      return best;
    } catch {
      return null; // no logo folder yet
    }
  },

  // imagePath comes from the request body. Delete the file only when the path
  // stays inside this company's upload folder. This blocks paths like "/uploads/../../.env".
  async deleteCompanyUpload({ companyId, imagePath }) {
    const companyDir = path.resolve(COMPANIES_DIR, String(companyId));
    const filePath = path.resolve(UPLOADS_DIR, imagePath.replace(/^\/uploads\//, ""));
    if (!filePath.startsWith(companyDir + path.sep)) return;
    try {
      await fs.unlink(filePath);
    } catch (err) {
      console.log("Could not delete file:", filePath, err);
    }
  },
};
