import { readTable, writeTable } from "../utils/jsonDB.js";
import type {
  JobPostRow,
  CompanyRow,
  CountryRow,
  LocationRow,
  JobLocationRow,
  JobSalaryRow,
  JobPropertyRow,
  JobEmploymentTypeRow,
  JobStatusRow,
  JobListItem,
  JobDetail,
  SkillKeyRow,
  SkillSetRow,
  SkillCategoryRow,
} from "../types/job.js";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { validateSalary } from "../utils/salaryRules.js";
import type { RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cvsDir = path.resolve(__dirname, "../../../data/uploads/cvs");

// Returns true if the given date string (YYYY-MM-DD or ISO) is in the past
function isDateExpired(dateStr: string | undefined | null): boolean {
  if (!dateStr) return false;
  const end = new Date(dateStr);
  if (isNaN(end.getTime())) return false;
  // Compare date-only (strip time) so the job is still active on endDate itself
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return end < today;
}

// Returns true if the job is expired and inactive for more than three months (90 days)
export function isExpiredAndInactiveOverThreeMonths(endDateStr: string | undefined | null, isActive: boolean): boolean {
  if (isActive) return false;
  if (!endDateStr) return false;
  const end = new Date(endDateStr);
  if (isNaN(end.getTime())) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);

  // Must be expired
  if (end >= today) return false;

  // More than 3 months (either calendar 3 months or 90 days)
  const threeMonthsAfterEnd = new Date(end);
  threeMonthsAfterEnd.setMonth(threeMonthsAfterEnd.getMonth() + 3);

  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  return today >= threeMonthsAfterEnd || (today.getTime() - end.getTime() >= ninetyDaysMs);
}

interface ApplicationRow {
  id?: number;
  jobId: string | number;
  cvPath?: string;
  [key: string]: unknown;
}

function isRequirementKey(key?: string): boolean {
  if (!key) return false;
  const normalized = key.trim().toLowerCase().replace(/:$/, "");
  return normalized === "requirement" || normalized === "requirements";
}

function isTitleKey(key?: string): boolean {
  if (!key) return false;
  const normalized = key.trim().toLowerCase().replace(/:$/, "");
  return normalized === "title";
}

function isDescriptionKey(key?: string): boolean {
  if (!key) return false;
  const normalized = key.trim().toLowerCase().replace(/:$/, "");
  return normalized === "description";
}

// Country list for the create/edit job dropdown (reads the countries table)
export async function getCountries(): Promise<CountryRow[]> {
  const [rows] = await pool.query<(CountryRow & RowDataPacket)[]>(
    "SELECT id, code, name FROM countries ORDER BY name"
  );
  return rows;
}

// Checks a country code against countries.json so a typo or made-up code can
// never be saved. Empty/missing means "no country" and becomes null.
async function resolveCountryCode(
  code: string | null | undefined
): Promise<string | null> {
  if (!code || !code.trim()) return null;
  const normalized = code.trim().toUpperCase();
  const countries = await getCountries();
  if (!countries.some((c) => c.code === normalized)) {
    throw new Error(`Country code "${code}" is not valid.`);
  }
  return normalized;
}

// Shared helper: resolve the unique skill category names used by a given job,
// via skillSets -> skillKeys -> skillCategories. Used by both getJobs and getJobById

function getSkillCategoriesForJob(
  jobPostId: number,
  skillsets: SkillSetRow[],
  skillkeys: SkillKeyRow[],
  skillcategories: SkillCategoryRow[]
): string[] {
  const jobSkillSets = skillsets.filter((ss) => ss.jobPostId === jobPostId);
  const categoryNames = new Set<string>();
  for (const ss of jobSkillSets) {
    const key = skillkeys.find((k) => k.id === ss.skillKeyId);
    if (!key) continue;
    const category = skillcategories.find((c) => c.id === key.skillCategoryId);
    if (category) categoryNames.add(category.name);
  }
  return Array.from(categoryNames);
}

// Shared helper: resolve the unique skill key names (e.g. "React", "TypeScript")
// used by a given job, via skillSets -> skillKeys. Used by both getJobs and getJobById
// to power the skill-based filter chips on the Jobs page.

function getSkillsForJob(
  jobPostId: number,
  skillsets: SkillSetRow[],
  skillkeys: SkillKeyRow[]
): string[] {
  const jobSkillSets = skillsets.filter((ss) => ss.jobPostId === jobPostId);
  const skillNames = new Set<string>();
  for (const ss of jobSkillSets) {
    const key = skillkeys.find((k) => k.id === ss.skillKeyId);
    if (key) skillNames.add(key.name);
  }
  return Array.from(skillNames);
}

// Shared helper: build the raw (skillCategoryId, skillKeyId, importanceLevel) rows
// for a given job, so the admin edit UI can rehydrate its grouped-by-category
// editor state without guessing IDs back from display names.

function getRawSkillSetsForJob(
  jobPostId: number,
  skillsets: SkillSetRow[],
  skillkeys: SkillKeyRow[]
): { skillCategoryId: number; skillKeyId: number; importanceLevel: string }[] {
  const jobSkillSets = skillsets.filter((ss) => ss.jobPostId === jobPostId);
  const rows: { skillCategoryId: number; skillKeyId: number; importanceLevel: string }[] = [];
  for (const ss of jobSkillSets) {
    const key = skillkeys.find((k) => k.id === Number(ss.skillKeyId));
    if (!key) continue;
    rows.push({
      skillCategoryId: key.skillCategoryId,
      skillKeyId: Number(ss.skillKeyId),
      importanceLevel:
        ss.importanceLevel?.toLowerCase() === "preferred" ? "Preferred" : "Required",
    });
  }
  return rows;
}

// Shared helper: group a job's skills by category name into Required / Preferred
// name lists, for the public job-details page's skills table. "Nice-to-have"
// entries are folded into "preferred" since that table only has two value columns.

function getSkillsByCategoryForJob(
  jobPostId: number,
  skillsets: SkillSetRow[],
  skillkeys: SkillKeyRow[],
  skillcategories: SkillCategoryRow[]
): { category: string; required: string[]; preferred: string[] }[] {
  const jobSkillSets = skillsets.filter((ss) => ss.jobPostId === jobPostId);
  const map = new Map<string, { required: string[]; preferred: string[] }>();

  for (const ss of jobSkillSets) {
    const key = skillkeys.find((k) => k.id === ss.skillKeyId);
    if (!key) continue;
    const category = skillcategories.find((c) => c.id === key.skillCategoryId);
    if (!category) continue;

    const bucket = map.get(category.name) ?? { required: [], preferred: [] };
    if (ss.importanceLevel.toLowerCase() === "required") {
      bucket.required.push(key.name);
    } else {
      bucket.preferred.push(key.name);
    }
    map.set(category.name, bucket);
  }

  return Array.from(map.entries()).map(([category, v]) => ({ category, ...v }));
}

export async function updateJob(
  id: string | number,
  data: Partial<JobDetail>
): Promise<JobDetail | null> {
  const jobId = typeof id === "string" ? parseInt(id) : id;

  const [
    jobposts,
    companies,
    locations,
    joblocations,
    jobsalaries,
    jobproperties,
    jobemploymenttypes,
    skillsets,
  ] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<CompanyRow>("companies"),
    readTable<LocationRow>("locations"),
    readTable<JobLocationRow>("joblocations"),
    readTable<JobSalaryRow>("jobsalaries"),
    readTable<JobPropertyRow>("jobproperties"),
    readTable<JobEmploymentTypeRow>("jobemploymenttypes"),
    readTable<SkillSetRow>("skillsets"),
  ]);

  const jp = jobposts.find((j) => j.id === jobId);
  if (!jp) return null;

  const nextPropertyId = () =>
    jobproperties.length > 0
      ? Math.max(...jobproperties.map((p) => p.id)) + 1
      : 1;

  function upsertProperty(key: string, body: string) {
    const isReq = isRequirementKey(key);
    const isDesc = isDescriptionKey(key);
    const isTitle = isTitleKey(key);

    const matches = jobproperties.filter((p) => {
      if (p.jobPostId !== jobId) return false;
      if (isReq) return isRequirementKey(p.jobPropertyKey);
      if (isDesc) return isDescriptionKey(p.jobPropertyKey);
      if (isTitle) return isTitleKey(p.jobPropertyKey);
      return p.jobPropertyKey.trim().toLowerCase() === key.trim().toLowerCase();
    });

    if (matches.length > 0) {
      matches[0].body = body;
      matches[0].jobPropertyKey = key;
      if (matches.length > 1) {
        const duplicateIds = new Set(matches.slice(1).map((m) => m.id));
        const filtered = jobproperties.filter((p) => !duplicateIds.has(p.id));
        jobproperties.length = 0;
        jobproperties.push(...filtered);
      }
    } else {
      jobproperties.push({
        id: nextPropertyId(),
        jobPostId: jobId,
        jobPropertyKey: key,
        body,
      });
    }
  }

  // 1. Title, description & requirements live in jobproperties too
  if (data.title !== undefined) upsertProperty("title", data.title);
  if (data.description !== undefined)
    upsertProperty("description", data.description ?? "");
  if ((data as any).requirements !== undefined)
    upsertProperty("Requirement", (data as any).requirements ?? "");

  // 2. Other sections (Responsibilities, etc.)
  if (data.properties) {
    const kept = jobproperties.filter(
      (p) =>
        p.jobPostId !== jobId ||
        isTitleKey(p.jobPropertyKey) ||
        isDescriptionKey(p.jobPropertyKey) ||
        isRequirementKey(p.jobPropertyKey)
    );
    const incoming = data.properties.map((p) => ({
      ...p,
      id: p.id < 0 ? nextPropertyId() : p.id, // real id for new rows
      jobPostId: jobId,
    }));
    jobproperties.length = 0;
    jobproperties.push(...kept, ...incoming);
  }

  // Images (references to company gallery photos — no file ownership here)
  if (data.images !== undefined) {
    jp.images = data.images;
  }

  // 2b.
  if (
    data.salaryMin !== undefined ||
    data.salaryMax !== undefined ||
    data.salaryType !== undefined ||
    data.currency !== undefined) {
    const currentSalary = jobsalaries.find((s) => s.jobPostId === jobId);
    const salaryError = validateSalary(
      data.currency ?? currentSalary?.currency ?? "MMK",
      data.salaryType ?? currentSalary?.salaryType ?? "",
      data.salaryMin !== undefined ? data.salaryMin : currentSalary?.salaryMin

    );
    if (salaryError) throw new Error(salaryError);
  }



  // 3. Salary
  if (
    data.salaryMin !== undefined ||
    data.salaryMax !== undefined ||
    data.salaryType !== undefined ||
    data.currency !== undefined
  ) {
    const salaryRow = jobsalaries.find((s) => s.jobPostId === jobId);
    if (salaryRow) {
      if (data.salaryMin !== undefined) salaryRow.salaryMin = data.salaryMin !== null ? data.salaryMin : 0;
      if (data.salaryMax !== undefined) salaryRow.salaryMax = data.salaryMax !== null ? data.salaryMax : 0;
      if (data.salaryType !== undefined) salaryRow.salaryType = data.salaryType ?? salaryRow.salaryType;
      if (data.currency !== undefined) salaryRow.currency = data.currency || salaryRow.currency || "MMK";
    } else {
      jobsalaries.push({
        jobPostId: jobId,
        salaryMin: data.salaryMin ?? 0,
        salaryMax: data.salaryMax ?? 0,
        salaryType: data.salaryType ?? "",
        currency: data.currency ?? "MMK",
      });
    }
  }

  // 4. Employment type
  if (data.type !== undefined) {
    const typeRow = jobemploymenttypes.find((et) => et.jobPostId === jobId);
    if (typeRow) {
      typeRow.name = data.type ?? typeRow.name;
    } else {
      jobemploymenttypes.push({ jobPostId: jobId, name: data.type ?? "" });
    }
  }

  // 5. Location — store directly on the job, never mutate the shared branch row
  if (data.location !== undefined) {
    jp.location = data.location;
  }
  // 5b. Country — validated against countries.json; an empty value clears it
  if (data.countryCode !== undefined) {
    jp.countryCode = await resolveCountryCode(data.countryCode);
  }
  if (data.startDate !== undefined) {
    jp.startDate = data.startDate;
  }
  if (data.endDate !== undefined) {
    jp.endDate = data.endDate;
  }
  // 6. Company logo/phone (see caveat above)
  if (data.logo !== undefined || data.companyPhone !== undefined) {
    const companyRow = companies.find((c) => c.id === jp.companyId);
    if (companyRow) {
      if (data.logo !== undefined) companyRow.logo = data.logo ?? companyRow.logo;
      if (data.companyPhone !== undefined)
        companyRow.companyPhone = data.companyPhone ?? companyRow.companyPhone;
    }
  }

  // 7. Skills — replace this job's skillSets rows wholesale when the client sends
  // a skillSets array. Edit UI only ever selects existing skillKeys (no "create new
  // key" path here, unlike createJob), so we just persist (skillKeyId, importanceLevel).
  if (data.skillSets !== undefined) {
    let nextId = skillsets.length > 0 ? Math.max(...skillsets.map((s) => s.id)) + 1 : 1;
    const kept = skillsets.filter((s) => Number(s.jobPostId) !== jobId);
    const incoming = data.skillSets
      .filter((s) => s.skillKeyId != null)
      .map((s) => ({
        id: nextId++,
        jobPostId: jobId,
        skillKeyId: Number(s.skillKeyId),
        importanceLevel:
          String(s.importanceLevel).toLowerCase() === "preferred" ? "Preferred" : "Required",
      }));
    skillsets.length = 0;
    skillsets.push(...kept, ...incoming);
  }

  // Stamp the update time so the public Jobs page can sort by most-recently-updated
  jp.updatedAt = new Date().toISOString();

  await Promise.all([
    writeTable("jobposts", jobposts),
    writeTable("jobproperties", jobproperties),
    writeTable("jobsalaries", jobsalaries),
    writeTable("jobemploymenttypes", jobemploymenttypes),
    writeTable("locations", locations),
    writeTable("companies", companies),
    writeTable("skillsets", skillsets),
  ]);

  return getJobById(jobId, true); // admin context: bypass status/expiry gate
}

export async function getJobs(
  includeInactive = false,
  companyId?: number,
  assignedGroups?: string[]
): Promise<JobListItem[]> {
  const [
    jobposts,
    companies,
    locations,
    joblocations,
    countries,
    jobsalaries,
    jobproperties,
    jobemploymenttypes,
    skillsets,
    skillkeys,
    skillcategories,
  ] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<CompanyRow>("companies"),
    readTable<LocationRow>("locations"),
    readTable<JobLocationRow>("joblocations"),
    getCountries(),
    readTable<JobSalaryRow>("jobsalaries"),
    readTable<JobPropertyRow>("jobproperties"),
    readTable<JobEmploymentTypeRow>("jobemploymenttypes"),
    readTable<SkillSetRow>("skillsets"),
    readTable<SkillKeyRow>("skillkeys"),
    readTable<SkillCategoryRow>("skillcategories"),
  ]);

  // Load job statuses only when we need to filter (public view)
  let jobStatuses: JobStatusRow[] = [];
  if (!includeInactive) {
    try {
      jobStatuses = await readTable<JobStatusRow>("jobStatus");
    } catch {
      jobStatuses = [];
    }
  }

  let basePosts = companyId !== undefined
    ? jobposts.filter((jp) => jp.companyId === companyId)
    : jobposts;

  if (assignedGroups && assignedGroups.length > 0) {
    basePosts = basePosts.filter((jp) => jp.jobGroup && assignedGroups.includes(jp.jobGroup));
  }

  const visiblePosts = includeInactive
    ? basePosts
    : basePosts.filter((jp) => {
      const statusEntry = jobStatuses.find((s) => s.jobPostId === jp.id);
      const manualActive = statusEntry ? statusEntry.isActive : true;
      return manualActive && !isDateExpired(jp.endDate);
    });

  // Sort: startDate latest first; fall back to updatedAt / createdAt
  const sortedPosts = [...visiblePosts].sort((a, b) => {
    const aStart = a.startDate ? new Date(a.startDate).getTime() : 0;
    const bStart = b.startDate ? new Date(b.startDate).getTime() : 0;
    if (bStart !== aStart) return bStart - aStart;
    const aTime = a.updatedAt ?? a.createdAt;
    const bTime = b.updatedAt ?? b.createdAt;
    return bTime.localeCompare(aTime);
  });

  return sortedPosts.map((jp) => {
    const company = companies.find((c) => c.id === jp.companyId);
    const jobLoc = joblocations.find((jl) => jl.jobPostId === jp.id);
    const location = jobLoc
      ? locations.find((l) => l.id === jobLoc.locationId)
      : null;
    const countryName =
      countries.find((c) => c.code === jp.countryCode)?.name ?? null;
    const salary = jobsalaries.find((js) => js.jobPostId === jp.id);
    const titleRow = jobproperties.find(
      (p) => p.jobPostId === jp.id && p.jobPropertyKey === "title"
    );
    const descRow = jobproperties.find(
      (p) => p.jobPostId === jp.id && p.jobPropertyKey === "description"
    );
    const employmentType = jobemploymenttypes.find(
      (et) => et.jobPostId === jp.id
    );

    const skillCategories = getSkillCategoriesForJob(
      jp.id,
      skillsets,
      skillkeys,
      skillcategories
    );
    const skills = getSkillsForJob(jp.id, skillsets, skillkeys);

    return {
      id: jp.id,
      title: titleRow?.body ?? null,
      description: descRow?.body ?? null,
      company: company?.name ?? null,
      logo: company?.logo ?? null,
      location: jp.location || location?.address || null,
      countryCode: jp.countryCode ?? null,
      countryName,
      jobGroup: jp.jobGroup ?? null,
      skillCategories,
      skills,
      salaryMin: salary?.salaryMin ?? null,
      salaryMax: salary?.salaryMax ?? null,
      salaryType: salary?.salaryType ?? null,
      currency: salary?.currency ?? "MMK",
      type: employmentType?.name ?? null,
      createdAt: jp.createdAt,
      startDate: jp.startDate ?? undefined,
      endDate: jp.endDate ?? undefined,
    };
  });
}

export async function getJobById(id: string | number, includeInactive = false): Promise<JobDetail | null> {
  const jobId = typeof id === "string" ? parseInt(id) : id;

  const [
    jobposts,
    companies,
    locations,
    joblocations,
    countries,
    jobsalaries,
    jobproperties,
    jobemploymenttypes,
    skillsets,
    skillkeys,
    skillcategories,
  ] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<CompanyRow>("companies"),
    readTable<LocationRow>("locations"),
    readTable<JobLocationRow>("joblocations"),
    getCountries(),
    readTable<JobSalaryRow>("jobsalaries"),
    readTable<JobPropertyRow>("jobproperties"),
    readTable<JobEmploymentTypeRow>("jobemploymenttypes"),
    readTable<SkillSetRow>("skillsets"),
    readTable<SkillKeyRow>("skillkeys"),
    readTable<SkillCategoryRow>("skillcategories"),
  ]);

  const jp = jobposts.find((j) => j.id === jobId);
  if (!jp) return null;

  // Only apply status/expiry gate for public (non-admin) requests
  if (!includeInactive) {
    let jobStatuses: JobStatusRow[] = [];
    try {
      jobStatuses = await readTable<JobStatusRow>("jobStatus");
    } catch (err) {
      jobStatuses = [];
    }

    const statusEntry = jobStatuses.find((s) => s.jobPostId === jobId);
    const manualActive = statusEntry ? statusEntry.isActive : true;
    const expired = isDateExpired(jp.endDate);

    if (!manualActive || expired) {
      // If inactive or expired, return null for client view
      return null;
    }
  }

  const company = companies.find((c) => c.id === jp.companyId);
  const jobLoc = joblocations.find((jl) => jl.jobPostId === jp.id);
  const location = jobLoc
    ? locations.find((l) => l.id === jobLoc.locationId)
    : null;
  const countryName = countries.find((c) => c.code === jp.countryCode)?.name ?? null;
  const salary = jobsalaries.find((js) => js.jobPostId === jp.id);
  const employmentType = jobemploymenttypes.find(
    (et) => et.jobPostId === jp.id
  );

  const skillCategories = getSkillCategoriesForJob(
    jp.id,
    skillsets,
    skillkeys,
    skillcategories
  );
  const skills = getSkillsForJob(jp.id, skillsets, skillkeys);
  const rawSkillSets = getRawSkillSetsForJob(jp.id, skillsets, skillkeys);
  const skillsByCategory = getSkillsByCategoryForJob(jp.id, skillsets, skillkeys, skillcategories);

  const propertyRows = jobproperties
    .filter((p) => p.jobPostId === jobId)
    .sort((a, b) => a.id - b.id);

  const titleRow = propertyRows.find((p) => isTitleKey(p.jobPropertyKey));
  const descriptionRow = propertyRows.find((p) => isDescriptionKey(p.jobPropertyKey));
  const reqRows = propertyRows.filter((p) => isRequirementKey(p.jobPropertyKey));
  const requirementsRow = reqRows.length > 0 ? reqRows[reqRows.length - 1] : undefined;
  // Added logo and companyPhone to the returned object

  return {
    id: jp.id,
    company: company?.name ?? null,
    logo: company?.logo ?? null,
    companyPhone: company?.companyPhone ?? null,
    location: jp.location ?? (location?.address ?? null),
    countryCode: jp.countryCode ?? null,
    countryName,
    jobGroup: jp.jobGroup ?? null,
    skillCategories,
    skills,
    skillSets: rawSkillSets,
    skillsByCategory,
    salaryMin: salary?.salaryMin ?? null,
    salaryMax: salary?.salaryMax ?? null,
    salaryType: salary?.salaryType ?? null,
    currency: salary?.currency ?? "MMK",
    type: employmentType?.name ?? null,
    createdAt: jp.createdAt,
    startDate: jp.startDate ?? undefined,
    endDate: jp.endDate ?? undefined,
    title: titleRow?.body ?? "(Untitled)",
    description: descriptionRow?.body ?? "",
    requirements: requirementsRow?.body ?? "",
    images: jp.images ?? [],
    properties: propertyRows.filter(
      (p) =>
        !isTitleKey(p.jobPropertyKey) &&
        !isDescriptionKey(p.jobPropertyKey) &&
        !isRequirementKey(p.jobPropertyKey)
    ),
  };
}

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

export async function getAdminJobOverview(companyId?: number, assignedGroups?: string[]): Promise<AdminJobOverviewItem[]> {
  await cleanupExpiredInactiveJobs();

  const [jobposts, jobproperties] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<JobPropertyRow>("jobproperties"),
  ]);

  let applications: ApplicationRow[] = [];
  let jobStatuses: JobStatusRow[] = [];

  try {
    applications = await readTable<ApplicationRow>("applications");
  } catch (err) {
    applications = [];
  }

  try {
    jobStatuses = await readTable<JobStatusRow>("jobStatus");
  } catch (err) {
    jobStatuses = [];
  }

  let filteredPosts = companyId !== undefined
    ? jobposts.filter((jp) => jp.companyId === companyId)
    : jobposts;

  if (assignedGroups && assignedGroups.length > 0) {
    filteredPosts = filteredPosts.filter((jp) => jp.jobGroup && assignedGroups.includes(jp.jobGroup));
  }

  return filteredPosts.map((jp) => {
    const titleRow = jobproperties.find(
      (p) => p.jobPostId === jp.id && p.jobPropertyKey.toLowerCase() === "title"
    );
    const title = titleRow?.body || `Job Post #${jp.id}`;

    const startDate = jp.startDate || jp.createdAt.split("T")[0];
    const endDate = jp.endDate || "2026-12-31";

    const statusEntry = jobStatuses.find((s) => s.jobPostId === jp.id);
    const manualActive = statusEntry ? statusEntry.isActive : true;
    const isExpired = isDateExpired(endDate);

    const isActive = manualActive && !isExpired;
    const status = !manualActive ? "Inactive" : isExpired ? "Inactive" : "Active";

    const applicantCount = applications.filter(
      (app) => String(app.jobId) === String(jp.id)
    ).length;

    return {
      id: jp.id,
      group: jp.jobGroup || "",
      title,
      startDate,
      endDate,
      status,
      isActive,
      applicants: applicantCount,
    };
  });
}

///For create new job posts
export interface CreateJobPayload {
  title: string;
  company: string;
  location: string;
  countryCode?: string | null; // optional for now; the create page will enforce it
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

export async function addJobImages(
  id: string | number,
  filePaths: string[]
): Promise<JobDetail | null> {
  const jobId = typeof id === "string" ? parseInt(id) : id;
  const jobposts = await readTable<JobPostRow>("jobposts");

  const jp = jobposts.find((j) => j.id === jobId);
  if (!jp) return null;

  jp.images = [...(jp.images ?? []), ...filePaths];
  await writeTable("jobposts", jobposts);
  return getJobById(jobId, true); // admin context: bypass status/expiry gate
}

//Delete function
export async function deleteJobImage(
  id: string | number,
  imagePath: string
): Promise<JobDetail | null> {
  const jobId = typeof id === "string" ? parseInt(id) : id;
  const jobposts = await readTable<JobPostRow>("jobposts");

  const jp = jobposts.find((j) => j.id === jobId);
  if (!jp) return null;

  jp.images = (jp.images ?? []).filter((img) => img !== imagePath);
  await writeTable("jobposts", jobposts);

  const filePath = path.resolve(
    __dirname,
    "../../../data/uploads",
    imagePath.replace(/^\/uploads\//, "")
  );

  try {
    await fs.unlink(filePath);
  } catch (err) {
    console.log("Could not delete file:", filePath, err);
  }

  return getJobById(jobId, true); // admin context: bypass status/expiry gate
}

export async function createJob(data: CreateJobPayload): Promise<JobDetail> {
  const [
    jobposts,
    companies,
    locations,
    joblocations,
    jobsalaries,
    jobproperties,
    jobemploymenttypes,
    skillkeys,
    skillsets,
  ] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<CompanyRow>("companies"),
    readTable<LocationRow>("locations"),
    readTable<JobLocationRow>("joblocations"),
    readTable<JobSalaryRow>("jobsalaries"),
    readTable<JobPropertyRow>("jobproperties"),
    readTable<JobEmploymentTypeRow>("jobemploymenttypes"),
    readTable<SkillKeyRow>("skillkeys"),
    readTable<SkillSetRow>("skillsets"),
  ]);

  // 1. Resolve company
  const companyRow = companies.find(
    (c) => c.name.toLowerCase() === data.company.trim().toLowerCase()
  );
  if (!companyRow) {
    throw new Error(
      `Company "${data.company.trim()}" was not found. Please create the company profile first.`
    );
  }

  // 2. Resolve location. The job must point at one of THIS company's existing
  // branches. We never create a location row from free text: that is what
  // produced the stray "Branch 3, Japan" rows with 0/0 coordinates.
  const search = data.location.trim().toLowerCase();
  const same = (value?: string) => !!value && value.trim().toLowerCase() === search;

  const companyLocations = locations.filter((l) => l.companyId === companyRow.id);
  const locationRow = companyLocations.find((l, index) => {
    // Branches saved without a title are shown as "Branch N" in the dropdowns,
    // so the client may send "Branch N, <address>". Accept that form too.
    const branchLabel = l.title?.trim() || `Branch ${index + 1}`;
    return (
      same(l.displayAddress) ||
      same(l.address) ||
      same(l.title) ||
      same(`${branchLabel}, ${l.displayAddress ?? ""}`) ||
      same(`${branchLabel}, ${l.address ?? ""}`)
    );
  });

  if (!locationRow) {
    throw new Error(
      `Location "${data.location.trim()}" does not match any branch of ${companyRow.name}. Please choose one of the company's locations.`
    );
  }

  // 2b. Validate the country code against countries.json (null if not sent)
  const countryCode = await resolveCountryCode(data.countryCode);

  // 2c. Validate minimum salary for both currencies

  const salaryError = validateSalary(
    data.currency || 'MMK',
    data.salaryType,
    data.salaryMax,
    data.salaryMin
  )

  if (salaryError) throw new Error(salaryError);

  // 3. Create jobposts row. `location` is stored as the branch's bare
  // displayAddress, the same format the edit page uses for its dropdown values
  // and that updateJob writes, so create and edit stay consistent.
  const newJobId =
    jobposts.length > 0 ? Math.max(...jobposts.map((j) => j.id)) + 1 : 1;
  const newJobPost: JobPostRow = {
    id: newJobId,
    images: data.images ?? [],
    companyId: companyRow.id,
    jobGroup: data.jobGroup,
    location: locationRow.displayAddress || locationRow.address || "",
    countryCode,
    startDate: data.startDate,
    endDate: data.endDate,
    createdAt: new Date().toISOString(),
  };
  jobposts.push(newJobPost);

  // 4. Link location
  joblocations.push({ jobPostId: newJobId, locationId: locationRow.id });

  // 5. Salary
  jobsalaries.push({
    jobPostId: newJobId,
    salaryMin: data.salaryMin ?? 0,
    salaryMax: data.salaryMax ?? 0,
    salaryType: data.salaryType,
    currency: data.currency || "MMK",
  });

  // 6. Employment type
  jobemploymenttypes.push({ jobPostId: newJobId, name: data.type });

  // 7. Title + description + sections (all jobproperties)
  const nextPropertyId = () =>
    jobproperties.length > 0
      ? Math.max(...jobproperties.map((p) => p.id)) + 1
      : 1;

  jobproperties.push({
    id: nextPropertyId(),
    jobPostId: newJobId,
    jobPropertyKey: "title",
    body: data.title,
  });
  jobproperties.push({
    id: nextPropertyId(),
    jobPostId: newJobId,
    jobPropertyKey: "description",
    body: data.description,
  });
  if (data.requirements) {
    jobproperties.push({
      id: nextPropertyId(),
      jobPostId: newJobId,
      jobPropertyKey: "Requirement",
      body: data.requirements,
    });
  }
  for (const section of data.properties) {
    jobproperties.push({
      id: nextPropertyId(),
      jobPostId: newJobId,
      jobPropertyKey: section.jobPropertyKey,
      body: section.body,
    });
  }

  // 8. Skills — AdminJobCreate sends { skillCategoryId, skillKeyId, importanceLevel }
  // rows picked from existing skill keys only (no "create new key" path from that UI).
  let nextSkillSetId =
    skillsets.length > 0 ? Math.max(...skillsets.map((s) => s.id)) + 1 : 1;

  for (const skill of data.skills) {
    if (skill.skillKeyId == null) continue;
    skillsets.push({
      id: nextSkillSetId++,
      jobPostId: newJobId,
      skillKeyId: skill.skillKeyId,
      importanceLevel: skill.importanceLevel,
    });
  }

  // `locations` is no longer written here: this function doesn't change it.
  await Promise.all([
    writeTable("jobposts", jobposts),
    writeTable("companies", companies),
    writeTable("joblocations", joblocations),
    writeTable("jobsalaries", jobsalaries),
    writeTable("jobemploymenttypes", jobemploymenttypes),
    writeTable("jobproperties", jobproperties),
    writeTable("skillkeys", skillkeys),
    writeTable("skillsets", skillsets),
  ]);

  const created = await getJobById(newJobId);
  if (!created) throw new Error("Failed to load newly created job.");
  return created;
}

export async function updateJobStatus(
  id: string | number,
  isActive: boolean,
  startDate?: string,
  endDate?: string
): Promise<{ jobPostId: number; isActive: boolean; startDate?: string; endDate?: string }> {
  const jobId = typeof id === "string" ? parseInt(id, 10) : id;

  let jobStatuses: JobStatusRow[] = [];
  try {
    jobStatuses = await readTable<JobStatusRow>("jobStatus");
  } catch (err) {
    jobStatuses = [];
  }

  const existingIndex = jobStatuses.findIndex((s) => s.jobPostId === jobId);
  if (existingIndex !== -1) {
    jobStatuses[existingIndex].isActive = isActive;
  } else {
    jobStatuses.push({ jobPostId: jobId, isActive });
  }

  await writeTable("jobStatus", jobStatuses);

  let finalStartDate = startDate;
  let finalEndDate = endDate;

  if (startDate || endDate) {
    const jobposts = await readTable<JobPostRow>("jobposts");
    const jp = jobposts.find((j) => j.id === jobId);
    if (jp) {
      const effectiveStart = startDate || jp.startDate;
      if (endDate && effectiveStart && endDate < effectiveStart) {
        throw new Error(`End date cannot be earlier than start date (${effectiveStart}).`);
      }
      if (startDate) jp.startDate = startDate;
      if (endDate) jp.endDate = endDate;
      finalStartDate = jp.startDate;
      finalEndDate = jp.endDate;
      await writeTable("jobposts", jobposts);
    }
  }

  return { jobPostId: jobId, isActive, startDate: finalStartDate, endDate: finalEndDate };
}

export async function deleteJob(id: string | number): Promise<{ success: boolean; deletedJobId: number; deletedApplicantsCount: number }> {
  const jobId = typeof id === "string" ? parseInt(id, 10) : id;

  const [
    jobposts,
    jobproperties,
    jobsalaries,
    jobemploymenttypes,
    joblocations,
    skillsets,
  ] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<JobPropertyRow>("jobproperties"),
    readTable<JobSalaryRow>("jobsalaries"),
    readTable<JobEmploymentTypeRow>("jobemploymenttypes"),
    readTable<JobLocationRow>("joblocations"),
    readTable<SkillSetRow>("skillsets"),
  ]);

  let jobStatuses: JobStatusRow[] = [];
  try {
    jobStatuses = await readTable<JobStatusRow>("jobStatus");
  } catch {
    jobStatuses = [];
  }

  let applications: ApplicationRow[] = [];
  try {
    applications = await readTable<ApplicationRow>("applications");
  } catch {
    applications = [];
  }

  // Filter out the job from all tables
  const newJobPosts = jobposts.filter((jp) => jp.id !== jobId);
  const newProperties = jobproperties.filter((p) => p.jobPostId !== jobId);
  const newSalaries = jobsalaries.filter((s) => s.jobPostId !== jobId);
  const newEmpTypes = jobemploymenttypes.filter((e) => e.jobPostId !== jobId);
  const newLocations = joblocations.filter((l) => l.jobPostId !== jobId);
  const newSkillSets = skillsets.filter((s) => s.jobPostId !== jobId);
  const newJobStatuses = jobStatuses.filter((s) => s.jobPostId !== jobId);

  const relatedApps = applications.filter((app) => String(app.jobId) === String(jobId));
  const newApplications = applications.filter((app) => String(app.jobId) !== String(jobId));

  // Delete associated CV files from disk
  for (const app of relatedApps) {
    if (app.cvPath && typeof app.cvPath === "string") {
      const filename = path.basename(app.cvPath);
      const cvFilePath = path.resolve(cvsDir, filename);
      try {
        await fs.unlink(cvFilePath);
      } catch {
        // file may already be removed or missing
      }
    }
  }

  // Write updated tables
  await Promise.all([
    writeTable("jobposts", newJobPosts),
    writeTable("jobproperties", newProperties),
    writeTable("jobsalaries", newSalaries),
    writeTable("jobemploymenttypes", newEmpTypes),
    writeTable("joblocations", newLocations),
    writeTable("skillsets", newSkillSets),
    writeTable("jobStatus", newJobStatuses),
    writeTable("applications", newApplications),
  ]);

  return {
    success: true,
    deletedJobId: jobId,
    deletedApplicantsCount: relatedApps.length,
  };
}

// Auto-delete job posts that are expired and inactive for more than three months,
// along with their related CV files and applicant records.
export async function cleanupExpiredInactiveJobs(): Promise<number> {
  const [
    jobposts,
    jobproperties,
    jobsalaries,
    jobemploymenttypes,
    joblocations,
    skillsets,
  ] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<JobPropertyRow>("jobproperties"),
    readTable<JobSalaryRow>("jobsalaries"),
    readTable<JobEmploymentTypeRow>("jobemploymenttypes"),
    readTable<JobLocationRow>("joblocations"),
    readTable<SkillSetRow>("skillsets"),
  ]);

  let jobStatuses: JobStatusRow[] = [];
  try {
    jobStatuses = await readTable<JobStatusRow>("jobStatus");
  } catch {
    jobStatuses = [];
  }

  let applications: ApplicationRow[] = [];
  try {
    applications = await readTable<ApplicationRow>("applications");
  } catch {
    applications = [];
  }

  const jobsToDelete: JobPostRow[] = [];

  for (const jp of jobposts) {
    const statusEntry = jobStatuses.find((s) => s.jobPostId === jp.id);
    const manualActive = statusEntry ? statusEntry.isActive : true;
    const isExpired = isDateExpired(jp.endDate);
    const isActive = manualActive && !isExpired;

    if (isExpiredAndInactiveOverThreeMonths(jp.endDate, isActive)) {
      jobsToDelete.push(jp);
    }
  }

  if (jobsToDelete.length === 0) {
    return 0;
  }

  const deleteIds = new Set(jobsToDelete.map((j) => j.id));

  // Delete CV files for applicants associated with these jobs
  const relatedApps = applications.filter((app) => deleteIds.has(Number(app.jobId)));
  for (const app of relatedApps) {
    if (app.cvPath && typeof app.cvPath === "string") {
      const filename = path.basename(app.cvPath);
      const cvFilePath = path.resolve(cvsDir, filename);
      try {
        await fs.unlink(cvFilePath);
      } catch {
        // file might not exist or already removed
      }
    }
  }

  // Delete job images if any
  for (const jp of jobsToDelete) {
    if (Array.isArray(jp.images)) {
      for (const img of jp.images) {
        if (typeof img === "string" && img.trim()) {
          const imgPath = path.resolve(__dirname, "../../../data", img.replace(/^\/+/, ""));
          try {
            await fs.unlink(imgPath);
          } catch {
            // image might not exist
          }
        }
      }
    }
  }

  // Filter out deleted jobs from all tables
  const newJobPosts = jobposts.filter((jp) => !deleteIds.has(jp.id));
  const newProperties = jobproperties.filter((p) => !deleteIds.has(p.jobPostId));
  const newSalaries = jobsalaries.filter((s) => !deleteIds.has(s.jobPostId));
  const newEmpTypes = jobemploymenttypes.filter((e) => !deleteIds.has(e.jobPostId));
  const newLocations = joblocations.filter((l) => !deleteIds.has(l.jobPostId));
  const newSkillSets = skillsets.filter((s) => !deleteIds.has(s.jobPostId));
  const newJobStatuses = jobStatuses.filter((s) => !deleteIds.has(s.jobPostId));
  const newApplications = applications.filter((app) => !deleteIds.has(Number(app.jobId)));

  await Promise.all([
    writeTable("jobposts", newJobPosts),
    writeTable("jobproperties", newProperties),
    writeTable("jobsalaries", newSalaries),
    writeTable("jobemploymenttypes", newEmpTypes),
    writeTable("joblocations", newLocations),
    writeTable("skillsets", newSkillSets),
    writeTable("jobStatus", newJobStatuses),
    writeTable("applications", newApplications),
  ]);

  return jobsToDelete.length;
}