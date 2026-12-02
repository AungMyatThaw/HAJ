import { definePort } from "../port.js";
import type { CompanyRow } from "../job.js";

// ---------------------------------------------------------------------------
// Shapes the repository returns
// ---------------------------------------------------------------------------

export interface JobPostRecord {
  id: number;
  companyId: number;
  jobGroupId: number;
  jobGroup: string | null;
  location: string | null;
  countryCode: string | null;
  countryName: string | null;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
}

// countries.countryCode replaced the old `code`.
export interface CountryRecord {
  id: number;
  countryCode: string;
  name: string;
}

export interface SalaryRecord {
  jobPostId: number;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryType: string;
  currency: string | null;
}

export interface PropertyRecord {
  id: number;
  jobPostId: number;
  jobPropertyKey: string;
  body: string | null;
}

export interface EmploymentRecord {
  jobPostId: number;
  name: string;
}

export interface StatusRecord {
  jobPostId: number;
  isActive: number | boolean;
}

export interface ImageRecord {
  jobPostId: number;
  url: string;
}

export interface ApplicationFileRecord {
  id: number;
  cvPath: string | null;
}

export interface ApplicantCountRecord {
  jobPostId: number;
  n: number;
}

// One job with its end date and active flag (1 when there is no status row).
export interface JobRetentionRecord {
  id: number;
  endDate: string | null;
  isActive: number;
}

export interface CountryJobCountRecord {
  code: string;
  name: string;
  jobCount: number;
}

export interface JobGroup {
  id: number;
  name: string;
}

// "newest": startDate, createdAt, id (all newest first). "id": by id.
export type JobPostOrder = "newest" | "id";

// ---------------------------------------------------------------------------
// Shapes the repository writes
// ---------------------------------------------------------------------------

export type SalaryInput = { salaryMin: number; salaryMax: number; salaryType: string; currency: string };
export type SkillInput = { skillKeyId?: number | null; importanceLevel?: unknown };
export type CustomSectionInput = { id?: number; jobPropertyKey: string; body: string };

// Everything needed to save a new job and its child tables.
export interface NewJobRecord {
  jobGroupId: number;
  companyId: number;
  locationText: string;
  startDate: string;
  endDate: string;
  countryId: number | null;
  locationId: number;
  salary: SalaryInput;
  employmentTypeName: string | null | undefined;
  imageUrls: string[];
  // Saved in this order (title, description, requirement, then custom sections).
  properties: { key: string; body: string }[];
  skills: SkillInput[];
}

// Changes to one job. A field left undefined is not touched.
export interface JobChanges {
  title?: string;
  description?: string;
  requirements?: string;
  sections?: CustomSectionInput[];
  imageUrls?: string[];
  salary?: SalaryInput;
  employmentTypeName?: string | null;
  // Columns on jobPosts itself.
  location?: string | null;
  countryId?: number | null;
  startDate?: string;
  endDate?: string;
  // Branch link (jobLocations). null removes the link.
  locationId?: number | null;
  skills?: SkillInput[];
}

// ---------------------------------------------------------------------------
// The port
// ---------------------------------------------------------------------------

// Reads and writes job posts and the tables around them.
// The real one is infrastructure/mysql/jobRepository.ts.
export interface JobRepository {
  // Job posts
  listJobPosts(input: { companyId?: number; order: JobPostOrder }): Promise<JobPostRecord[]>;
  findJobPost(input: { jobId: number }): Promise<JobPostRecord | undefined>;
  jobPostExists(input: { jobId: number }): Promise<boolean>;
  listJobRetention(): Promise<JobRetentionRecord[]>;

  // Lookups
  listCompaniesForJobs(): Promise<CompanyRow[]>;
  listCountries(): Promise<CountryRecord[]>;
  listCountryJobCounts(): Promise<CountryJobCountRecord[]>;
  listJobGroups(): Promise<JobGroup[]>;
  listJobSectionTitleNames(): Promise<string[]>;

  // Child tables (jobPostId given -> only that job)
  listSalaries(input: { jobPostId?: number }): Promise<SalaryRecord[]>;
  listProperties(input: { jobPostId?: number }): Promise<PropertyRecord[]>;
  listEmploymentTypes(input: { jobPostId?: number }): Promise<EmploymentRecord[]>;
  listStatuses(input: { jobPostId?: number }): Promise<StatusRecord[]>;
  listImages(): Promise<ImageRecord[]>;
  listImagesForJob(input: { jobId: number }): Promise<ImageRecord[]>;
  countApplicantsByJob(): Promise<ApplicantCountRecord[]>;

  // Writes. createJob / updateJob / saveJobStatus each run in ONE transaction.
  createJob(input: { job: NewJobRecord }): Promise<number>;
  updateJob(input: { jobId: number; changes: JobChanges }): Promise<void>;
  saveJobStatus(input: {
    jobId: number;
    isActive: boolean;
    dates?: { startDate: string | null; endDate: string | null };
  }): Promise<void>;
  addImages(input: { jobId: number; urls: string[] }): Promise<void>;
  deleteImage(input: { jobId: number; url: string }): Promise<void>;

  // Delete jobs (child rows and applications go by cascade).
  listApplicationsForJobs(input: { jobIds: number[] }): Promise<ApplicationFileRecord[]>;
  listImagesForJobs(input: { jobIds: number[] }): Promise<ImageRecord[]>;
  deleteJobPosts(input: { jobIds: number[] }): Promise<void>;
}

export const jobRepository = definePort<JobRepository>("JobRepository");
