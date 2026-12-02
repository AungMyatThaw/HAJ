import { definePort } from "../port.js";

// One CV to put in a ZIP file.
export interface CvZipEntry {
  // File name inside the ZIP, e.g. "Taro_Yamada.pdf".
  name: string;
  // Path stored in the database, e.g. "/uploads/cvs/cv-123.pdf".
  cvPath: string;
}

// CV files on disk. The real one is infrastructure/files/applicationFiles.ts.
export interface ApplicationFiles {
  // Returns the file extension (e.g. ".pdf") when the CV file exists, or null.
  findCv(input: { cvPath: string }): { extension: string } | null;
  // Deletes the CV file if it exists. Never throws (logs a warning instead).
  removeCv(input: { cvPath: string }): void;
  // Reads the CV files and returns one ZIP file with all of them.
  zipCvs(input: { files: CvZipEntry[] }): Buffer;
}

export const applicationFiles = definePort<ApplicationFiles>("ApplicationFiles");
