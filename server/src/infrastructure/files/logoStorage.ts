import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import type { LogoStorage } from "../../domain/ports/logoStorage.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Same folder as companyImagesBaseDir in middleware/uploadMiddleware.ts.
// This file is one folder deeper, so it has one more "../".
const companyImagesBaseDir = path.resolve(__dirname, "../../../../data/uploads/companies");

export const fileLogoStorage: LogoStorage = {
  async moveNewLogoToCompanyFolder({ file, companyId }) {
    const logoDir = path.join(companyImagesBaseDir, String(companyId), "logo");
    await fs.mkdir(logoDir, { recursive: true });
    await fs.rename(file.path, path.join(logoDir, file.filename));
  },
};
