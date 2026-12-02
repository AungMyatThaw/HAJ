import { definePort } from "../port.js";

export interface LogoFile {
  name: string;
  mtimeMs: number;
}

// Company files on disk (uploads/companies/<id>/).
// The real one is infrastructure/files/companyFiles.ts.
export interface CompanyFiles {
  // Newest image file in uploads/companies/<id>/logo/. Null when there is none.
  findNewestLogoFile(companyId: number): Promise<LogoFile | null>;
  // Deletes an uploaded file, but only when it is inside uploads/companies/<companyId>/.
  // Never throws.
  deleteCompanyUpload(input: { companyId: number; imagePath: string }): Promise<void>;
}

export const companyFiles = definePort<CompanyFiles>("CompanyFiles");
