// Job applications: list, create, delete, and CV ZIP download.
// SQL lives in infrastructure/mysql/applicationRepository.ts,
// CV files on disk in infrastructure/files/applicationFiles.ts.

import { InvalidInputError, NotFoundError } from "../domain/errors.js";
import { APPLICATION_STATUS_PENDING, type ApplicationData } from "../domain/application.js";
import { applicationRepository } from "../domain/ports/applicationRepository.js";
import { applicationFiles, type CvZipEntry } from "../domain/ports/applicationFiles.js";

export type { ApplicationData };

// Status of a new application (also the SQL column default).
const STATUS_PENDING = APPLICATION_STATUS_PENDING;

// What the controller passes to createApplicant.
export interface NewApplicantInput {
  jobId?: unknown;
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  birthDate?: unknown;
  // Public path of the uploaded CV (e.g. "/uploads/cvs/cv-1.pdf"), or undefined when no file was sent.
  cvPath?: string;
}

function isDateExpired(dateStr: string | undefined | null): boolean {
  if (!dateStr) return false;
  const end = new Date(dateStr);
  if (Number.isNaN(end.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return end < today;
}

export async function getApplicantsByJobId(
  jobId: string
): Promise<{ jobTitle: string; isActive: boolean; applicants: ApplicationData[] }> {
  const numericJobId = Number(jobId);
  if (!Number.isInteger(numericJobId)) {
    return { jobTitle: `Job Post #${jobId}`, isActive: false, applicants: [] };
  }

  const repo = applicationRepository.get();
  const jp = await repo.findJobInfo({ jobId: numericJobId });
  const jobTitle = jp?.title || (jp ? `Job Post #${jp.id}` : `Job Post #${jobId}`);
  const isActive = !!jp && Boolean(jp.isActive) && !isDateExpired(jp.endDate);

  const applicants = await repo.listByJobId({ jobId: numericJobId });

  return {
    jobTitle,
    isActive,
    applicants,
  };
}

function normalizeBirthDate(value: unknown): string {
  if (value === undefined || value === null) return "";
  const text = String(value).trim();
  if (!text) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new InvalidInputError("Invalid birth date format. Use YYYY-MM-DD.");
  }
  const parsed = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    throw new InvalidInputError("Invalid birth date.");
  }
  return text;
}

export async function createApplicant(input: NewApplicantInput): Promise<ApplicationData> {
  const { jobId, name, email, phone, birthDate, cvPath } = input;

  if (!name || !email || !phone) {
    throw new InvalidInputError("All applicant fields are required.");
  }

  const normalizedBirthDate = normalizeBirthDate(birthDate);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(String(email).trim())) {
    throw new InvalidInputError("Invalid email address format.");
  }

  if (!cvPath) {
    throw new InvalidInputError("CV upload is required.");
  }

  const numericJobId = Number(jobId);
  if (!Number.isInteger(numericJobId) || numericJobId <= 0) {
    throw new InvalidInputError("A valid job id is required.");
  }

  const repo = applicationRepository.get();
  if (!(await repo.jobExists({ jobId: numericJobId }))) {
    throw new NotFoundError("Job not found.");
  }

  const id = await repo.insert({
    jobId: numericJobId,
    name: String(name).trim(),
    email: String(email).trim(),
    phone: String(phone).trim(),
    birthDate: normalizedBirthDate || null,
    cvPath,
    appliedAt: new Date().toISOString(),
    status: STATUS_PENDING,
  });

  return {
    id,
    jobId: String(numericJobId),
    name: String(name).trim(),
    email: String(email).trim(),
    phone: String(phone).trim(),
    birthDate: normalizedBirthDate,
    status: STATUS_PENDING,
    cvPath,
    appliedAt: new Date().toISOString(),
  };
}

export async function deleteApplicants(ids: (number | string)[]): Promise<{ deletedCount: number }> {
  const numericIds = ids.map((id) => Number(id)).filter((id) => Number.isInteger(id));
  if (numericIds.length === 0) return { deletedCount: 0 };

  const repo = applicationRepository.get();
  const rows = await repo.listCvPathsByIds({ ids: numericIds });

  // Remove the CV files first, then the rows.
  for (const app of rows) {
    if (app.cvPath) {
      applicationFiles.get().removeCv({ cvPath: app.cvPath });
    }
  }

  const deletedCount = await repo.deleteByIds({ ids: numericIds });
  return { deletedCount };
}

// Replace every character that is not a letter, digit, "_" or "-" with "_".
function toSafeFileName(text: string): string {
  return text.replace(/[^a-zA-Z0-9_\-]/g, "_");
}

// CV files of a job that exist on disk, and the name for the ZIP download.
// files is empty when no CV file was found.
export async function listCvFilesForJob(
  jobId: string
): Promise<{ zipFileName: string; files: CvZipEntry[] }> {
  const { applicants, jobTitle } = await getApplicantsByJobId(jobId);

  const files: CvZipEntry[] = [];
  for (const app of applicants) {
    if (!app.cvPath) continue;
    const found = applicationFiles.get().findCv({ cvPath: app.cvPath });
    if (found) {
      const safeName = toSafeFileName(app.name);
      files.push({ name: `${safeName}${found.extension}`, cvPath: app.cvPath });
    }
  }

  // ZIP filename: CVs_<JobTitle>.zip
  const safeTitle = toSafeFileName(jobTitle || `job_${jobId}`);
  return { zipFileName: `CVs_${safeTitle}.zip`, files };
}

// Reads the CV files and returns one ZIP file with all of them.
export function buildCvZip(files: CvZipEntry[]): Buffer {
  return applicationFiles.get().zipCvs({ files });
}
