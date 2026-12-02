// Job posts and their child tables (use cases).
// The SQL lives in infrastructure/mysql/jobRepository.ts; file deletes live
// in infrastructure/files/jobFiles.ts. This file talks to them through ports.

import { InvalidInputError } from "../domain/errors.js";
import { validateSalary } from "../domain/salary.js";
import {
  PROPERTY_KEY_DESCRIPTION,
  PROPERTY_KEY_REQUIREMENT,
  PROPERTY_KEY_TITLE,
  assertDateOrder,
  assertEndDateNotPast,
  cleanImageUrls,
  filterByAssignedGroups,
  findMatchingLocationRow,
  getRawSkillSetsForJob,
  getSkillCategoriesForJob,
  getSkillsByCategoryForJob,
  getSkillsForJob,
  isCustomSectionKey,
  isDateExpired,
  isDescriptionKey,
  isExpiredAndInactiveOverThreeMonths,
  isJobOwnedImage,
  isManuallyActive,
  isRequirementKey,
  isTitleKey,
  toIso,
} from "../domain/jobRules.js";
import { jobRepository } from "../domain/ports/jobRepository.js";
import type { SalaryInput, StatusRecord } from "../domain/ports/jobRepository.js";
import { jobFiles } from "../domain/ports/jobFiles.js";
import { updateCompanyCore } from "./companyService.js";
import { getAllJobGroups } from "./jobGroupService.js";
import { listLocations } from "./locationService.js";
import { listSkillCategories, listSkillKeys, listSkillSets } from "./skillService.js";
import type {
  CountryRow,
  JobSalaryRow,
  JobListItem,
  JobDetail,
} from "../domain/job.js";

// This was exported from jobService before, so keep exporting it here.
export { isExpiredAndInactiveOverThreeMonths };

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_CURRENCY = "MMK";
const DEFAULT_SALARY_AMOUNT = 0;

// Length of "YYYY-MM-DD".
const DATE_TEXT_LENGTH = 10;

// Shown in the admin overview when a job has no end date.
// NOTE: this is a fixed date. After it passes, such jobs show as "Inactive".
const FALLBACK_OVERVIEW_END_DATE = "2026-12-31";

const UNTITLED_JOB_TITLE = "(Untitled)";

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function parseJobId(id: string | number): number {
  return typeof id === "string" ? parseInt(id, 10) : Number(id);
}

// Country list for the create/edit job dropdown. The public `code` field is
// preserved; `countryCode` mirrors the new SQL column for internal callers.
type CountryApiRow = CountryRow & {
  id?: number;
  code?: string;
  countryCode?: string;
};

export async function getCountries(): Promise<CountryRow[]> {
  const countries = await jobRepository.get().listCountries();
  const result: CountryApiRow[] = countries.map((c) => ({
    id: c.id,
    code: c.countryCode,
    countryCode: c.countryCode,
    name: c.name,
  }));
  return result;
}

// Validate an API country code against countries.countryCode and return the
// matching country id; empty means "no country" (NULL on jobPosts).
async function resolveCountryId(code: string | null | undefined): Promise<number | null> {
  if (!code || !code.trim()) return null;
  const normalized = code.trim().toUpperCase();
  const countries = await jobRepository.get().listCountries();
  const match = countries.find((c) => c.countryCode === normalized);
  if (!match) {
    throw new InvalidInputError(`Country code "${code}" is not valid.`);
  }
  return match.id;
}

async function getImagesByJob(): Promise<Map<number, string[]>> {
  const result = await jobRepository.get().listImages();
  const map = new Map<number, string[]>();
  for (const row of result) {
    const id = Number(row.jobPostId);
    const list = map.get(id) ?? [];
    list.push(row.url);
    map.set(id, list);
  }
  return map;
}

async function getSalaryMap(jobPostId?: number): Promise<Map<number, JobSalaryRow>> {
  const result = await jobRepository.get().listSalaries({ jobPostId });
  const map = new Map<number, JobSalaryRow>();
  for (const row of result) {
    map.set(Number(row.jobPostId), {
      jobPostId: Number(row.jobPostId),
      salaryMin: Number(row.salaryMin ?? DEFAULT_SALARY_AMOUNT),
      salaryMax: Number(row.salaryMax ?? DEFAULT_SALARY_AMOUNT),
      salaryType: row.salaryType,
      currency: row.currency ?? DEFAULT_CURRENCY,
    });
  }
  return map;
}

// ---------------------------------------------------------------------------
// Public list / detail reads
// ---------------------------------------------------------------------------

export async function getJobs({
  includeInactive = false,
  companyId,
  assignedGroups,
}: {
  includeInactive?: boolean;
  companyId?: number;
  assignedGroups?: string[];
} = {}): Promise<JobListItem[]> {
  const repo = jobRepository.get();

  const [
    posts,
    companies,
    salaries,
    properties,
    employmentTypes,
    statusRows,
    skillsets,
    skillkeys,
    skillcategories,
  ] = await Promise.all([
    repo.listJobPosts({ companyId, order: "newest" }),
    repo.listCompaniesForJobs(),
    getSalaryMap(),
    repo.listProperties({}),
    repo.listEmploymentTypes({}),
    includeInactive
      ? Promise.resolve([] as StatusRecord[])
      : repo.listStatuses({}),
    listSkillSets(),
    listSkillKeys(),
    listSkillCategories(),
  ]);

  let visiblePosts = filterByAssignedGroups({ posts, assignedGroups });

  if (!includeInactive) {
    visiblePosts = visiblePosts.filter((jp) => {
      const statusEntry = statusRows.find((s) => Number(s.jobPostId) === Number(jp.id));
      return isManuallyActive(statusEntry) && !isDateExpired(jp.endDate);
    });
  }

  // Sort: startDate latest first; fall back to createdAt / id.
  const sortedPosts = [...visiblePosts].sort((a, b) => {
    const aStart = a.startDate ? new Date(a.startDate).getTime() : 0;
    const bStart = b.startDate ? new Date(b.startDate).getTime() : 0;
    if (bStart !== aStart) return bStart - aStart;
    const aTime = toIso(a.createdAt);
    const bTime = toIso(b.createdAt);
    if (bTime !== aTime) return bTime.localeCompare(aTime);
    return Number(b.id) - Number(a.id);
  });

  const titleByJob = new Map<number, string>();
  const descByJob = new Map<number, string>();
  for (const p of properties) {
    const id = Number(p.jobPostId);
    if (isTitleKey(p.jobPropertyKey)) titleByJob.set(id, p.body ?? "");
    else if (isDescriptionKey(p.jobPropertyKey)) descByJob.set(id, p.body ?? "");
  }
  const typeByJob = new Map<number, string>();
  for (const et of employmentTypes) typeByJob.set(Number(et.jobPostId), et.name);

  return sortedPosts.map((jp) => {
    const id = Number(jp.id);
    const company = companies.find((c) => Number(c.id) === Number(jp.companyId));
    const salary = salaries.get(id);

    return {
      id,
      title: titleByJob.get(id) ?? null,
      description: descByJob.get(id) ?? null,
      company: company?.name ?? null,
      logo: company?.logo ?? null,
      location: jp.location || null,
      countryCode: jp.countryCode ?? null,
      countryName: jp.countryName ?? null,
      jobGroup: jp.jobGroup ?? null,
      skillCategories: getSkillCategoriesForJob({
        jobPostId: id,
        skillsets,
        skillkeys,
        skillcategories,
      }),
      skills: getSkillsForJob({ jobPostId: id, skillsets, skillkeys }),
      salaryMin: salary?.salaryMin ?? null,
      salaryMax: salary?.salaryMax ?? null,
      salaryType: salary?.salaryType ?? null,
      currency: salary?.currency ?? DEFAULT_CURRENCY,
      type: typeByJob.get(id) ?? null,
      createdAt: toIso(jp.createdAt),
      startDate: jp.startDate ?? undefined,
      endDate: jp.endDate ?? undefined,
    };
  });
}

export async function getJobById({
  id,
  includeInactive = false,
}: {
  id: string | number;
  includeInactive?: boolean;
}): Promise<JobDetail | null> {
  const repo = jobRepository.get();
  const jobId = parseJobId(id);
  if (!Number.isInteger(jobId)) return null;

  const jp = await repo.findJobPost({ jobId });
  if (!jp) return null;

  // Only apply the status/expiry gate for public (non-admin) requests.
  if (!includeInactive) {
    const statusRows = await repo.listStatuses({ jobPostId: jobId });
    if (!isManuallyActive(statusRows[0]) || isDateExpired(jp.endDate)) return null;
  }

  const [
    companies,
    salaryRows,
    propertyRows,
    employmentRows,
    skillsets,
    skillkeys,
    skillcategories,
    imageMap,
  ] = await Promise.all([
    repo.listCompaniesForJobs(),
    getSalaryMap(jobId),
    repo.listProperties({ jobPostId: jobId }),
    repo.listEmploymentTypes({ jobPostId: jobId }),
    listSkillSets(),
    listSkillKeys(),
    listSkillCategories(),
    getImagesByJob(),
  ]);

  const company = companies.find((c) => Number(c.id) === Number(jp.companyId));
  const salary = salaryRows.get(jobId);
  const employmentType = employmentRows[0];

  const titleRow = propertyRows.find((p) => isTitleKey(p.jobPropertyKey));
  const descriptionRow = propertyRows.find((p) => isDescriptionKey(p.jobPropertyKey));
  const reqRows = propertyRows.filter((p) => isRequirementKey(p.jobPropertyKey));
  const requirementsRow = reqRows.length > 0 ? reqRows[reqRows.length - 1] : undefined;

  return {
    id: jobId,
    company: company?.name ?? null,
    logo: company?.logo ?? null,
    companyPhone: company?.companyPhone ?? null,
    location: jp.location ?? null,
    countryCode: jp.countryCode ?? null,
    countryName: jp.countryName ?? null,
    jobGroup: jp.jobGroup ?? null,
    skillCategories: getSkillCategoriesForJob({
      jobPostId: jobId,
      skillsets,
      skillkeys,
      skillcategories,
    }),
    skills: getSkillsForJob({ jobPostId: jobId, skillsets, skillkeys }),
    skillSets: getRawSkillSetsForJob({ jobPostId: jobId, skillsets, skillkeys }),
    skillsByCategory: getSkillsByCategoryForJob({
      jobPostId: jobId,
      skillsets,
      skillkeys,
      skillcategories,
    }),
    salaryMin: salary?.salaryMin ?? null,
    salaryMax: salary?.salaryMax ?? null,
    salaryType: salary?.salaryType ?? null,
    currency: salary?.currency ?? DEFAULT_CURRENCY,
    type: employmentType?.name ?? null,
    createdAt: toIso(jp.createdAt),
    startDate: jp.startDate ?? undefined,
    endDate: jp.endDate ?? undefined,
    title: titleRow?.body ?? UNTITLED_JOB_TITLE,
    description: descriptionRow?.body ?? "",
    requirements: requirementsRow?.body ?? "",
    images: imageMap.get(jobId) ?? [],
    properties: propertyRows
      .filter((p) => isCustomSectionKey(p.jobPropertyKey))
      .map((p) => ({
        id: Number(p.id),
        jobPostId: Number(p.jobPostId),
        jobPropertyKey: p.jobPropertyKey,
        body: p.body ?? "",
      })),
  };
}

// ---------------------------------------------------------------------------
// Admin overview
// ---------------------------------------------------------------------------

export interface AdminJobOverviewItem {
  id: number;
  group: string;
  title: string;
  startDate: string;
  endDate: string;
  status: string;
  isActive: boolean;
  applicants: number;
}

export async function getAdminJobOverview({
  companyId,
  assignedGroups,
}: {
  companyId?: number;
  assignedGroups?: string[];
} = {}): Promise<AdminJobOverviewItem[]> {
  // TODO: this read also deletes old jobs. Move it to a scheduled task
  // (like expirationNotifier) so this function only reads.
  await cleanupExpiredInactiveJobs();

  const repo = jobRepository.get();
  const [posts, properties, statusRows, applicantCounts] = await Promise.all([
    repo.listJobPosts({ companyId, order: "id" }),
    repo.listProperties({}),
    repo.listStatuses({}),
    repo.countApplicantsByJob(),
  ]);

  const countsByJob = new Map<number, number>();
  for (const row of applicantCounts) countsByJob.set(Number(row.jobPostId), Number(row.n));

  return filterByAssignedGroups({ posts, assignedGroups }).map((jp) => {
    const id = Number(jp.id);
    const titleRow = properties.find(
      (p) => Number(p.jobPostId) === id && isTitleKey(p.jobPropertyKey)
    );
    const title = titleRow?.body || `Job Post #${id}`;

    const startDate = jp.startDate || toIso(jp.createdAt).slice(0, DATE_TEXT_LENGTH);
    const endDate = jp.endDate || FALLBACK_OVERVIEW_END_DATE;

    const statusEntry = statusRows.find((s) => Number(s.jobPostId) === id);
    const isActive = isManuallyActive(statusEntry) && !isDateExpired(endDate);

    return {
      id,
      group: jp.jobGroup || "",
      title,
      startDate,
      endDate,
      status: isActive ? "Active" : "Inactive",
      isActive,
      applicants: countsByJob.get(id) ?? 0,
    };
  });
}

// ---------------------------------------------------------------------------
// Create / update
// ---------------------------------------------------------------------------

export interface CreateJobPayload {
  title: string;
  company: string;
  location: string;
  countryCode?: string | null;
  type: string;
  jobGroup: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryType: string;
  currency?: string;
  description: string;
  requirements?: string;
  startDate: string;
  endDate: string;
  images: string[];
  properties: { jobPropertyKey: string; body: string }[];
  skills: {
    skillCategoryId: number | null;
    skillKeyId: number | null;
    importanceLevel: string;
  }[];
}

// Everything createJob needs, checked and resolved before any write.
interface ValidatedNewJob {
  companyId: number;
  jobGroupId: number;
  locationId: number;
  locationText: string;
  countryId: number | null;
  salary: SalaryInput;
}

async function validateNewJob(data: CreateJobPayload): Promise<ValidatedNewJob> {
  const [companies, locations, groups, countryId] = await Promise.all([
    jobRepository.get().listCompaniesForJobs(),
    listLocations(),
    getAllJobGroups(),
    resolveCountryId(data.countryCode),
  ]);

  const companyRow = companies.find(
    (c) => c.name.trim().toLowerCase() === data.company.trim().toLowerCase()
  );
  if (!companyRow) {
    throw new InvalidInputError(`Company "${data.company.trim()}" was not found. Please create the company profile first.`);
  }

  // The job must point at one of THIS company's existing branches.
  const locationRow = findMatchingLocationRow({
    locations,
    companyId: Number(companyRow.id),
    locationText: data.location,
  });
  if (!locationRow) {
    throw new InvalidInputError(`Location "${data.location.trim()}" does not match any branch of ${companyRow.name}. Please choose one of the company's locations.`);
  }

  const currency = data.currency || DEFAULT_CURRENCY;
  const salaryError = validateSalary({
    currency,
    salaryType: data.salaryType,
    salaryMin: data.salaryMin,
    salaryMax: data.salaryMax,
  });
  if (salaryError) throw new InvalidInputError(salaryError);

  assertDateOrder({ startDate: data.startDate, endDate: data.endDate });

  const group = groups.find(
    (g) => g.name.trim().toLowerCase() === data.jobGroup.trim().toLowerCase()
  );
  if (!group) {
    throw new InvalidInputError(`Job group "${data.jobGroup}" was not found.`);
  }

  return {
    companyId: Number(companyRow.id),
    jobGroupId: Number(group.id),
    locationId: Number(locationRow.id),
    locationText: locationRow.address || "",
    countryId,
    salary: {
      salaryMin: data.salaryMin ?? DEFAULT_SALARY_AMOUNT,
      salaryMax: data.salaryMax ?? DEFAULT_SALARY_AMOUNT,
      salaryType: data.salaryType,
      currency,
    },
  };
}

// Title, description, optional requirement, then the custom sections, in save order.
function buildNewJobProperties(data: CreateJobPayload): { key: string; body: string }[] {
  const properties = [
    { key: PROPERTY_KEY_TITLE, body: data.title },
    { key: PROPERTY_KEY_DESCRIPTION, body: data.description },
  ];
  if (data.requirements) {
    properties.push({ key: PROPERTY_KEY_REQUIREMENT, body: data.requirements });
  }
  for (const section of data.properties) {
    properties.push({ key: section.jobPropertyKey, body: section.body });
  }
  return properties;
}

export async function createJob(data: CreateJobPayload): Promise<JobDetail> {
  const job = await validateNewJob(data);

  // One transaction: the job and all its child rows are saved, or none are.
  const newJobId = await jobRepository.get().createJob({
    job: {
      jobGroupId: job.jobGroupId,
      companyId: job.companyId,
      locationText: job.locationText,
      startDate: data.startDate,
      endDate: data.endDate,
      countryId: job.countryId,
      locationId: job.locationId,
      salary: job.salary,
      employmentTypeName: data.type,
      imageUrls: cleanImageUrls(data.images),
      properties: buildNewJobProperties(data),
      skills: data.skills,
    },
  });

  const created = await getJobById({ id: newJobId });
  if (!created) throw new Error("Failed to load newly created job.");
  return created;
}

type UpdateJobInput = Partial<JobDetail>;

function hasSalaryChange(data: UpdateJobInput): boolean {
  return (
    data.salaryMin !== undefined ||
    data.salaryMax !== undefined ||
    data.salaryType !== undefined ||
    data.currency !== undefined
  );
}

// Merge the incoming salary fields with the saved ones and validate the result.
async function resolveUpdatedSalary({
  jobId,
  data,
}: {
  jobId: number;
  data: UpdateJobInput;
}): Promise<SalaryInput> {
  const current = (await getSalaryMap(jobId)).get(jobId);
  const salary: SalaryInput = {
    salaryMin: data.salaryMin !== undefined
      ? (data.salaryMin ?? DEFAULT_SALARY_AMOUNT)
      : (current?.salaryMin ?? DEFAULT_SALARY_AMOUNT),
    salaryMax: data.salaryMax !== undefined
      ? (data.salaryMax ?? DEFAULT_SALARY_AMOUNT)
      : (current?.salaryMax ?? DEFAULT_SALARY_AMOUNT),
    salaryType: data.salaryType ?? current?.salaryType ?? "",
    currency: data.currency || current?.currency || DEFAULT_CURRENCY,
  };

  const salaryError = validateSalary({
    currency: data.currency ?? current?.currency ?? DEFAULT_CURRENCY,
    salaryType: salary.salaryType,
    salaryMin: data.salaryMin !== undefined ? data.salaryMin : current?.salaryMin,
    salaryMax: salary.salaryMax,
  });
  if (salaryError) throw new InvalidInputError(salaryError);
  return salary;
}

export async function updateJob({
  id,
  data,
}: {
  id: string | number;
  data: UpdateJobInput;
}): Promise<JobDetail | null> {
  const repo = jobRepository.get();
  const jobId = parseJobId(id);
  const jp = await repo.findJobPost({ jobId });
  if (!jp) return null;

  // 1. Validate and resolve everything first. Nothing is written if this fails.
  assertDateOrder({ startDate: data.startDate ?? jp.startDate, endDate: data.endDate ?? jp.endDate });
  const countryId = data.countryCode !== undefined ? await resolveCountryId(data.countryCode) : undefined;
  const salary = hasSalaryChange(data) ? await resolveUpdatedSalary({ jobId, data }) : undefined;
  const locationId = data.location !== undefined
    ? (findMatchingLocationRow({
      locations: await listLocations(),
      companyId: Number(jp.companyId),
      locationText: data.location,
    })?.id ?? null)
    : undefined;

  // 2. Write all job tables in one transaction.
  await repo.updateJob({
    jobId,
    changes: {
      title: data.title,
      description: data.description !== undefined ? (data.description ?? "") : undefined,
      requirements: data.requirements !== undefined ? (data.requirements ?? "") : undefined,
      sections: data.properties,
      imageUrls: data.images !== undefined ? cleanImageUrls(data.images) : undefined,
      salary,
      employmentTypeName: data.type,
      location: data.location,
      countryId,
      startDate: data.startDate,
      endDate: data.endDate,
      locationId,
      skills: data.skillSets,
    },
  });

  // 3. Company logo/phone belong to the company, not the job. The edit form
  //    still sends them, so pass them on to the company service.
  if (data.logo !== undefined || data.companyPhone !== undefined) {
    await updateCompanyCore({
      id: Number(jp.companyId),
      data: {
        logo: data.logo === undefined ? undefined : data.logo || null,
        companyPhone: data.companyPhone === undefined ? undefined : data.companyPhone || null,
      },
    });
  }

  return getJobById({ id: jobId, includeInactive: true }); // admin context: bypass status/expiry gate
}

export async function updateJobStatus({
  id,
  isActive,
  startDate,
  endDate,
}: {
  id: string | number;
  isActive: boolean;
  startDate?: string;
  endDate?: string;
}): Promise<{ jobPostId: number; isActive: boolean; startDate?: string; endDate?: string }> {
  // A new end date may not be in the past.
  assertEndDateNotPast(endDate);

  const repo = jobRepository.get();
  const jobId = parseJobId(id);

  // Validate before any write.
  const jp = startDate || endDate ? await repo.findJobPost({ jobId }) : undefined;
  const finalStartDate = startDate || jp?.startDate || undefined;
  const finalEndDate = endDate || jp?.endDate || undefined;
  if (endDate) assertDateOrder({ startDate: finalStartDate, endDate });

  await repo.saveJobStatus({
    jobId,
    isActive,
    dates: jp && (startDate || endDate)
      ? { startDate: finalStartDate ?? null, endDate: finalEndDate ?? null }
      : undefined,
  });

  return { jobPostId: jobId, isActive, startDate: finalStartDate, endDate: finalEndDate };
}

// ---------------------------------------------------------------------------
// Job images
// ---------------------------------------------------------------------------

// Adds only the URLs the job does not have yet, so a retried upload does
// not create duplicate rows.
export async function addJobImages({
  id,
  filePaths,
}: {
  id: string | number;
  filePaths: string[];
}): Promise<JobDetail | null> {
  const repo = jobRepository.get();
  const jobId = parseJobId(id);
  if (!(await repo.jobPostExists({ jobId }))) return null;

  const existing = await repo.listImagesForJob({ jobId });
  const existingUrls = new Set(existing.map((row) => row.url));
  const newUrls = cleanImageUrls(filePaths).filter((url) => !existingUrls.has(url));
  await repo.addImages({ jobId, urls: newUrls });
  return getJobById({ id: jobId, includeInactive: true });
}

export async function deleteJobImage({
  id,
  imagePath,
}: {
  id: string | number;
  imagePath: string;
}): Promise<JobDetail | null> {
  const repo = jobRepository.get();
  const jobId = parseJobId(id);
  if (!(await repo.jobPostExists({ jobId }))) return null;

  await repo.deleteImage({ jobId, url: imagePath });

  // Company gallery images are only referenced here, so keep their files.
  if (isJobOwnedImage(imagePath)) {
    await jobFiles.get().removeFiles({ cvPaths: [], imageUrls: [imagePath] });
  }

  return getJobById({ id: jobId, includeInactive: true });
}

// ---------------------------------------------------------------------------
// Delete / cleanup
// ---------------------------------------------------------------------------

// Delete job posts and the files that belong only to them. Rows go first, so a
// failed file delete never leaves a row that points at a missing file.
// Returns the number of deleted applications.
async function deleteJobPosts(jobIds: number[]): Promise<number> {
  if (jobIds.length === 0) return 0;
  const repo = jobRepository.get();

  const [applications, imageRows] = await Promise.all([
    repo.listApplicationsForJobs({ jobIds }),
    repo.listImagesForJobs({ jobIds }),
  ]);

  // Deleting the post also deletes its child rows and applications.
  await repo.deleteJobPosts({ jobIds });

  const cvPaths = applications
    .filter((app) => typeof app.cvPath === "string" && app.cvPath !== "")
    .map((app) => app.cvPath as string);
  const imageUrls = imageRows
    .filter((image) => isJobOwnedImage(image.url))
    .map((image) => image.url);
  await jobFiles.get().removeFiles({ cvPaths, imageUrls });

  return applications.length;
}

export async function deleteJob(
  id: string | number
): Promise<{ success: boolean; deletedJobId: number; deletedApplicantsCount: number }> {
  const jobId = parseJobId(id);
  const deletedApplicantsCount = await deleteJobPosts([jobId]);
  return { success: true, deletedJobId: jobId, deletedApplicantsCount };
}

// Auto-delete job posts that are expired and inactive for more than three months,
// along with their related CV/image files and applicant records.
export async function cleanupExpiredInactiveJobs(): Promise<number> {
  const posts = await jobRepository.get().listJobRetention();

  const ids = posts
    .filter((jp) => isExpiredAndInactiveOverThreeMonths({
      endDateStr: jp.endDate,
      isActive: Boolean(jp.isActive),
    }))
    .map((jp) => Number(jp.id));

  await deleteJobPosts(ids);
  return ids.length;
}
