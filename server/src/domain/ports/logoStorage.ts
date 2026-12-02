import { definePort } from "../port.js";

// Where a just-uploaded logo file is now.
export interface UploadedLogoFile {
  path: string; // full path on disk
  filename: string; // file name only
}

// Moves company logo files on disk. The real one is infrastructure/files/logoStorage.ts.
export interface LogoStorage {
  // Move a logo saved in companies/unknown/logo/ into companies/<companyId>/logo/.
  moveNewLogoToCompanyFolder(input: { file: UploadedLogoFile; companyId: number }): Promise<void>;
}

export const logoStorage = definePort<LogoStorage>("LogoStorage");
