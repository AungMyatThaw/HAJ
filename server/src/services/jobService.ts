// SQL-backed job posts and their child tables.
// JSON files are no longer read or written here.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { pool } from "../utils/db.js";
import { validateSalary } from "../utils/salaryRules.js";
import { updateCompanyCore } from "./companyService.js";
import { getAllJobGroups } from "./jobGroupService.js";
import { listLocations } from "./locationService.js";
import { listSkillCategories, listSkillKeys, listSkillSets } from "./skillService.js";
import type {
  JobPostRow,
  CompanyRow,
  CountryRow,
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cvsDir = path.resolve(__dirname, "../../../data/uploads/cvs");

// ---------------------------------------------------------------------------
// Small query helper: pool.query returns [rows, fields]; we only need rows.
// ---------------------------------------------------------------------------
async function rows<T extends RowDataPacket>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [result] = await pool.query<T[]>(sql, params);
  return result;
}

// MySQL DATETIME comes back as "YYYY-MM-DD HH:mm:ss" (dateStrings: true).
// Convert to an ISO string so the client keeps seeing the same shape.
function toIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) {
    return `${text.replace(" ", "T")}Z`;
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function toMysqlDateTime(value: unknown): string {
  return toIso(value).slice(0, 19).replace("T", " ");
}

// ---------------------------------------------------------------------------
// DB row shapes
// ---------------------------------------------------------------------------
interface JobPostDbRow extends RowDataPacket {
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

// Internal country lookup shape (countries.countryCode replaced the old `code`).
interface CountryInfo {
  id: number;
  countryCode: string;
  name: string;
}

// Minimal shape needed when matching a job to one of the company's branches.
type JobLocationCandidate = {
  id: number;
  companyId: number;
  title?: string | null;
  address?: string | null;
};

interface SalaryDbRow extends RowDataPacket {
  jobPostId: number;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryType: string;
  currency: string | null;
}

interface PropertyDbRow extends RowDataPacket {
  id: number;
  jobPostId: number;
  jobPropertyKey: string;
  body: string | null;
}

interface EmploymentDbRow extends RowDataPacket {
  jobPostId: number;
  name: string;
}

interface StatusDbRow extends RowDataPacket {
  jobPostId: number;
  isActive: number | boolean;
}

interface ImageDbRow extends RowDataPacket {
  jobPostId: number;
  url: string;
}

interface ApplicationDbRow extends RowDataPacket {
  id: number;
  jobPostId: number;
  cvPath: string | null;
}

const JOB_POST_SELECT = `
  SELECT jp.id, jp.companyId, jp.jobGroupId, jg.name AS jobGroup,
         jp.location, c.countryCode AS countryCode, c.name AS countryName,
         jp.startDate, jp.endDate, jp.createdAt
  FROM jobPosts jp
  JOIN jobGroups jg ON jg.id = jp.jobGroupId
  LEFT JOIN countries c ON c.id = jp.countryId`;

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

// Companies are in SQL; job reads only need these core fields for joins.
async function readCompaniesForJobs(): Promise<CompanyRow[]> {
  const result = await rows<
    RowDataPacket & {
      id: number;
      name: string;
      prefix: string | null;
      logo: string | null;
      companyPhone: string | null;
    }
  >("SELECT id, name, prefix, logo, companyPhone FROM companies ORDER BY id");

  return result.map((row) => ({
    id: Number(row.id),
    name: row.name,
    prefix: row.prefix ?? "",
    logo: row.logo ?? undefined,
    companyPhone: row.companyPhone ?? undefined,
    images: [],
  }));
}

// jobSkills stores 1 = Required and 2 = Preferred. Accept already-labelled
// values too so callers can keep using the public "Required"/"Preferred" API.
function toImportanceLabel(value: unknown): "Required" | "Preferred" {
  const normalized = String(value ?? "").trim().toLowerCase();
  return normalized === "preferred" || normalized === "2" ? "Preferred" : "Required";
}

function toImportanceDbValue(value: unknown): number {
  return String(value ?? "").trim().toLowerCase() === "preferred" ? 2 : 1;
}

// Resolve an employment type name to its lookup id, creating the name on demand.
async function resolveEmploymentTypeId(name: string | null | undefined): Promise<number> {
  const typeName = (name ?? "").trim();
  await pool.query("INSERT IGNORE INTO employmentTypes (name) VALUES (?)", [typeName]);
  const found = await rows<RowDataPacket & { id: number }>(
    "SELECT id FROM employmentTypes WHERE name = ? LIMIT 1",
    [typeName]
  );
  if (found.length === 0) {
    throw new Error(`Employment type "${typeName}" could not be saved.`);
  }
  return Number(found[0].id);
}

// jobPropertyKey stays the source of truth; sectionTitleId is filled only for
// an exact (case-insensitive) preset section title name.
async function resolveSectionTitleId(jobPropertyKey: string): Promise<number | null> {
  const match = await rows<RowDataPacket & { id: number }>(
    "SELECT id FROM jobSectionTitles WHERE LOWER(name) = LOWER(?) LIMIT 1",
    [jobPropertyKey]
  );
  return match.length > 0 ? Number(match[0].id) : null;
}

// Match a job's location text to one of the company's branch rows. Only the
// locations.address column is used now (it holds the single branch text).
function findMatchingLocationRow(
  locations: JobLocationCandidate[],
  companyId: number,
  locationText: string | null | undefined
): JobLocationCandidate | undefined {
  const search = (locationText ?? "").trim().toLowerCase();
  if (!search) return undefined;
  const same = (value?: string | null) => !!value && value.trim().toLowerCase() === search;
  const companyLocations = locations.filter(
    (l) => Number(l.companyId) === Number(companyId)
  );
  return companyLocations.find((l, index) => {
    const branchLabel = l.title?.trim() || `Branch ${index + 1}`;
    return (
      same(l.address) ||
      same(l.title) ||
      same(`${branchLabel}, ${l.address ?? ""}`)
    );
  });
}

// Returns true if the given date string (YYYY-MM-DD or ISO) is in the past.
function isDateExpired(dateStr: string | undefined | null): boolean {
  if (!dateStr) return false;
  const end = new Date(dateStr);
  if (Number.isNaN(end.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return end < today;
}

// Returns true if the job is expired and inactive for more than three months.
export function isExpiredAndInactiveOverThreeMonths(
  endDateStr: string | undefined | null,
  isActive: boolean
): boolean {
  if (isActive) return false;
  if (!endDateStr) return false;
  const end = new Date(endDateStr);
  if (Number.isNaN(end.getTime())) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);

  if (end >= today) return false;

  const threeMonthsAfterEnd = new Date(end);
  threeMonthsAfterEnd.setMonth(threeMonthsAfterEnd.getMonth() + 3);

  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  return today >= threeMonthsAfterEnd || today.getTime() - end.getTime() >= ninetyDaysMs;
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

// Internal loader: countries.countryCode is the ISO code column.
async function loadCountries(): Promise<CountryInfo[]> {
  const result = await rows<RowDataPacket & { id: number; countryCode: string; name: string }>(
    "SELECT id, countryCode, name FROM countries ORDER BY name"
  );
  return result.map((r) => ({
    id: Number(r.id),
    countryCode: r.countryCode,
    name: r.name,
  }));
}

// Country list for the create/edit job dropdown. The public `code` field is
// preserved; `countryCode` mirrors the new SQL column for internal callers.
type CountryApiRow = CountryRow & {
  id?: number;
  code?: string;
  countryCode?: string;
};

export async function getCountries(): Promise<CountryRow[]> {
  const countries = await loadCountries();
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
  const countries = await loadCountries();
  const match = countries.find((c) => c.countryCode === normalized);
  if (!match) {
    throw new Error(`Country code "${code}" is not valid.`);
  }
  return match.id;
}

// Resolve the unique skill category names used by a given job.
function getSkillCategoriesForJob(
  jobPostId: number,
  skillsets: SkillSetRow[],
  skillkeys: SkillKeyRow[],
  skillcategories: SkillCategoryRow[]
): string[] {
  const categoryNames = new Set<string>();
  for (const ss of skillsets) {
    if (Number(ss.jobPostId) !== jobPostId) continue;
    const key = skillkeys.find((k) => Number(k.id) === Number(ss.skillKeyId));
    if (!key) continue;
    const category = skillcategories.find((c) => Number(c.id) === Number(key.skillCategoryId));
    if (category) categoryNames.add(category.name);
  }
  return Array.from(categoryNames);
}

// Resolve the unique skill key names used by a given job.
function getSkillsForJob(
  jobPostId: number,
  skillsets: SkillSetRow[],
  skillkeys: SkillKeyRow[]
): string[] {
  const skillNames = new Set<string>();
  for (const ss of skillsets) {
    if (Number(ss.jobPostId) !== jobPostId) continue;
    const key = skillkeys.find((k) => Number(k.id) === Number(ss.skillKeyId));
    if (key) skillNames.add(key.name);
  }
  return Array.from(skillNames);
}

// Raw (skillCategoryId, skillKeyId, importanceLevel) rows for the edit UI.
function getRawSkillSetsForJob(
  jobPostId: number,
  skillsets: SkillSetRow[],
  skillkeys: SkillKeyRow[]
): { skillCategoryId: number; skillKeyId: number; importanceLevel: string }[] {
  const result: { skillCategoryId: number; skillKeyId: number; importanceLevel: string }[] = [];
  for (const ss of skillsets) {
    if (Number(ss.jobPostId) !== jobPostId) continue;
    const key = skillkeys.find((k) => Number(k.id) === Number(ss.skillKeyId));
    if (!key) continue;
    result.push({
      skillCategoryId: Number(key.skillCategoryId),
      skillKeyId: Number(ss.skillKeyId),
      importanceLevel: toImportanceLabel(ss.importanceLevel),
    });
  }
  return result;
}

// Group a job's skills by category into Required / Preferred name lists.
function getSkillsByCategoryForJob(
  jobPostId: number,
  skillsets: SkillSetRow[],
  skillkeys: SkillKeyRow[],
  skillcategories: SkillCategoryRow[]
): { category: string; required: string[]; preferred: string[] }[] {
  const map = new Map<string, { required: string[]; preferred: string[] }>();

  for (const ss of skillsets) {
    if (Number(ss.jobPostId) !== jobPostId) continue;
    const key = skillkeys.find((k) => Number(k.id) === Number(ss.skillKeyId));
    if (!key) continue;
    const category = skillcategories.find((c) => Number(c.id) === Number(key.skillCategoryId));
    if (!category) continue;

    const bucket = map.get(category.name) ?? { required: [], preferred: [] };
    if (toImportanceLabel(ss.importanceLevel) === "Required") {
      bucket.required.push(key.name);
    } else {
      bucket.preferred.push(key.name);
    }
    map.set(category.name, bucket);
  }

  return Array.from(map.entries()).map(([category, value]) => ({ category, ...value }));
}

async function getImagesByJob(): Promise<Map<number, string[]>> {
  const result = await rows<ImageDbRow>("SELECT jobPostId, url FROM jobImages ORDER BY id");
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
  const result = jobPostId === undefined
    ? await rows<SalaryDbRow>("SELECT jobPostId, salaryMin, salaryMax, salaryType, currency FROM jobSalaries")
    : await rows<SalaryDbRow>(
        "SELECT jobPostId, salaryMin, salaryMax, salaryType, currency FROM jobSalaries WHERE jobPostId = ?",
        [jobPostId]
      );
  const map = new Map<number, JobSalaryRow>();
  for (const row of result) {
    map.set(Number(row.jobPostId), {
      jobPostId: Number(row.jobPostId),
      salaryMin: Number(row.salaryMin ?? 0),
      salaryMax: Number(row.salaryMax ?? 0),
      salaryType: row.salaryType,
      currency: row.currency ?? "MMK",
    });
  }
  return map;
}

// ---------------------------------------------------------------------------
// Public list / detail reads
// ---------------------------------------------------------------------------

export async function getJobs(
  includeInactive = false,
  companyId?: number,
  assignedGroups?: string[]
): Promise<JobListItem[]> {
  const params: unknown[] = [];
  let sql = JOB_POST_SELECT;
  if (companyId !== undefined) {
    sql += " WHERE jp.companyId = ?";
    params.push(companyId);
  }
  sql += " ORDER BY jp.startDate DESC, jp.createdAt DESC, jp.id DESC";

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
    rows<JobPostDbRow>(sql, params),
    readCompaniesForJobs(),
    getSalaryMap(),
    rows<PropertyDbRow>("SELECT id, jobPostId, jobPropertyKey, body FROM jobProperties ORDER BY id"),
    rows<EmploymentDbRow>(
      `SELECT jet.jobPostId, e.name
       FROM jobEmploymentTypes jet
       JOIN employmentTypes e ON e.id = jet.employmentTypeId`
    ),
    includeInactive
      ? Promise.resolve([] as StatusDbRow[])
      : rows<StatusDbRow>("SELECT jobPostId, isActive FROM jobStatus"),
    listSkillSets(),
    listSkillKeys(),
    listSkillCategories(),
  ]);

  let visiblePosts = posts;
  if (assignedGroups && assignedGroups.length > 0) {
    visiblePosts = visiblePosts.filter((jp) => !!jp.jobGroup && assignedGroups.includes(jp.jobGroup!));
  }

  if (!includeInactive) {
    visiblePosts = visiblePosts.filter((jp) => {
      const statusEntry = statusRows.find((s) => Number(s.jobPostId) === Number(jp.id));
      const manualActive = statusEntry ? Boolean(statusEntry.isActive) : true;
      return manualActive && !isDateExpired(jp.endDate);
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

  const salaryByJob = salaries;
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
    const countryName = jp.countryName ?? null;
    const salary = salaryByJob.get(id);

    return {
      id,
      title: titleByJob.get(id) ?? null,
      description: descByJob.get(id) ?? null,
      company: company?.name ?? null,
      logo: company?.logo ?? null,
      location: jp.location || null,
      countryCode: jp.countryCode ?? null,
      countryName,
      jobGroup: jp.jobGroup ?? null,
      skillCategories: getSkillCategoriesForJob(id, skillsets, skillkeys, skillcategories),
      skills: getSkillsForJob(id, skillsets, skillkeys),
      salaryMin: salary?.salaryMin ?? null,
      salaryMax: salary?.salaryMax ?? null,
      salaryType: salary?.salaryType ?? null,
      currency: salary?.currency ?? "MMK",
      type: typeByJob.get(id) ?? null,
      createdAt: toIso(jp.createdAt),
      startDate: jp.startDate ?? undefined,
      endDate: jp.endDate ?? undefined,
    };
  });
}

export async function getJobById(
  id: string | number,
  includeInactive = false
): Promise<JobDetail | null> {
  const jobId = typeof id === "string" ? parseInt(id, 10) : Number(id);
  if (!Number.isInteger(jobId)) return null;

  const postRows = await rows<JobPostDbRow>(`${JOB_POST_SELECT} WHERE jp.id = ?`, [jobId]);
  if (postRows.length === 0) return null;
  const jp = postRows[0];

  // Only apply the status/expiry gate for public (non-admin) requests.
  if (!includeInactive) {
    const statusRows = await rows<StatusDbRow>(
      "SELECT jobPostId, isActive FROM jobStatus WHERE jobPostId = ?",
      [jobId]
    );
    const statusEntry = statusRows[0];
    const manualActive = statusEntry ? Boolean(statusEntry.isActive) : true;
    if (!manualActive || isDateExpired(jp.endDate)) return null;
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
    readCompaniesForJobs(),
    getSalaryMap(jobId),
    rows<PropertyDbRow>(
      "SELECT id, jobPostId, jobPropertyKey, body FROM jobProperties WHERE jobPostId = ? ORDER BY id",
      [jobId]
    ),
    rows<EmploymentDbRow>(
      `SELECT jet.jobPostId, e.name
       FROM jobEmploymentTypes jet
       JOIN employmentTypes e ON e.id = jet.employmentTypeId
       WHERE jet.jobPostId = ?`,
      [jobId]
    ),
    listSkillSets(),
    listSkillKeys(),
    listSkillCategories(),
    getImagesByJob(),
  ]);

  const company = companies.find((c) => Number(c.id) === Number(jp.companyId));
  const countryName = jp.countryName ?? null;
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
    countryName,
    jobGroup: jp.jobGroup ?? null,
    skillCategories: getSkillCategoriesForJob(jobId, skillsets, skillkeys, skillcategories),
    skills: getSkillsForJob(jobId, skillsets, skillkeys),
    skillSets: getRawSkillSetsForJob(jobId, skillsets, skillkeys),
    skillsByCategory: getSkillsByCategoryForJob(jobId, skillsets, skillkeys, skillcategories),
    salaryMin: salary?.salaryMin ?? null,
    salaryMax: salary?.salaryMax ?? null,
    salaryType: salary?.salaryType ?? null,
    currency: salary?.currency ?? "MMK",
    type: employmentType?.name ?? null,
    createdAt: toIso(jp.createdAt),
    startDate: jp.startDate ?? undefined,
    endDate: jp.endDate ?? undefined,
    title: titleRow?.body ?? "(Untitled)",
    description: descriptionRow?.body ?? "",
    requirements: requirementsRow?.body ?? "",
    images: imageMap.get(jobId) ?? [],
    properties: propertyRows
      .filter(
        (p) =>
          !isTitleKey(p.jobPropertyKey) &&
          !isDescriptionKey(p.jobPropertyKey) &&
          !isRequirementKey(p.jobPropertyKey)
      )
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

export async function getAdminJobOverview(
  companyId?: number,
  assignedGroups?: string[]
): Promise<AdminJobOverviewItem[]> {
  await cleanupExpiredInactiveJobs();

  const params: unknown[] = [];
  let sql = JOB_POST_SELECT;
  if (companyId !== undefined) {
    sql += " WHERE jp.companyId = ?";
    params.push(companyId);
  }
  sql += " ORDER BY jp.id";

  const [posts, properties, statusRows, applicantCounts] = await Promise.all([
    rows<JobPostDbRow>(sql, params),
    rows<PropertyDbRow>("SELECT id, jobPostId, jobPropertyKey, body FROM jobProperties ORDER BY id"),
    rows<StatusDbRow>("SELECT jobPostId, isActive FROM jobStatus"),
    rows<RowDataPacket & { jobPostId: number; n: number }>(
      "SELECT jobPostId, COUNT(*) AS n FROM applications GROUP BY jobPostId"
    ),
  ]);

  let filteredPosts = posts;
  if (assignedGroups && assignedGroups.length > 0) {
    filteredPosts = filteredPosts.filter(
      (jp) => !!jp.jobGroup && assignedGroups.includes(jp.jobGroup!)
    );
  }

  const countsByJob = new Map<number, number>();
  for (const row of applicantCounts) countsByJob.set(Number(row.jobPostId), Number(row.n));

  return filteredPosts.map((jp) => {
    const id = Number(jp.id);
    const titleRow = properties.find(
      (p) => Number(p.jobPostId) === id && p.jobPropertyKey.toLowerCase() === "title"
    );
    const title = titleRow?.body || `Job Post #${id}`;

    const startDate = jp.startDate || toIso(jp.createdAt).slice(0, 10);
    const endDate = jp.endDate || "2026-12-31";

    const statusEntry = statusRows.find((s) => Number(s.jobPostId) === id);
    const manualActive = statusEntry ? Boolean(statusEntry.isActive) : true;
    const expired = isDateExpired(endDate);
    const isActive = manualActive && !expired;
    const status = !manualActive || expired ? "Inactive" : "Active";

    return {
      id,
      group: jp.jobGroup || "",
      title,
      startDate,
      endDate,
      status,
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

export async function createJob(data: CreateJobPayload): Promise<JobDetail> {
  const [companies, locations, groups, countryId] = await Promise.all([
    readCompaniesForJobs(),
    listLocations(),
    getAllJobGroups(),
    resolveCountryId(data.countryCode),
  ]);

  const companyRow = companies.find(
    (c) => c.name.trim().toLowerCase() === data.company.trim().toLowerCase()
  );
  if (!companyRow) {
    throw new Error(
      `Company "${data.company.trim()}" was not found. Please create the company profile first.`
    );
  }

  // The job must point at one of THIS company's existing branches.
  const locationRow = findMatchingLocationRow(
    locations,
    Number(companyRow.id),
    data.location
  );
  if (!locationRow) {
    throw new Error(
      `Location "${data.location.trim()}" does not match any branch of ${companyRow.name}. Please choose one of the company's locations.`
    );
  }

  const salaryError = validateSalary(
    data.currency || "MMK",
    data.salaryType,
    data.salaryMax,
    data.salaryMin
  );
  if (salaryError) throw new Error(salaryError);

  if (data.endDate < data.startDate) {
    throw new Error(`End date cannot be earlier than start date (${data.startDate}).`);
  }

  const group = groups.find(
    (g) => g.name.trim().toLowerCase() === data.jobGroup.trim().toLowerCase()
  );
  if (!group) {
    throw new Error(`Job group "${data.jobGroup}" was not found.`);
  }

  const [insertResult] = await pool.query<ResultSetHeader>(
    `INSERT INTO jobPosts
       (jobGroupId, companyId, location, startDate, endDate, countryId, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      group.id,
      companyRow.id,
      locationRow.address || "",
      data.startDate,
      data.endDate,
      countryId,
      toMysqlDateTime(new Date().toISOString()),
    ]
  );
  const newJobId = Number(insertResult.insertId);

  // Relational link to the matched branch (the legacy location text is kept above).
  await pool.query("INSERT INTO jobLocations (jobPostId, locationId) VALUES (?, ?)", [
    newJobId,
    locationRow.id,
  ]);

  await pool.query(
    "INSERT INTO jobSalaries (jobPostId, salaryMin, salaryMax, salaryType, currency) VALUES (?, ?, ?, ?, ?)",
    [
      newJobId,
      data.salaryMin ?? 0,
      data.salaryMax ?? 0,
      data.salaryType,
      data.currency || "MMK",
    ]
  );

  const employmentTypeId = await resolveEmploymentTypeId(data.type);
  await pool.query("INSERT INTO jobEmploymentTypes (jobPostId, employmentTypeId) VALUES (?, ?)", [
    newJobId,
    employmentTypeId,
  ]);

  for (const url of data.images ?? []) {
    if (typeof url === "string" && url.trim()) {
      await pool.query("INSERT INTO jobImages (jobPostId, url) VALUES (?, ?)", [newJobId, url]);
    }
  }

  const propertyInputs: { key: string; body: string }[] = [
    { key: "title", body: data.title },
    { key: "description", body: data.description },
  ];
  if (data.requirements) {
    propertyInputs.push({ key: "Requirement", body: data.requirements });
  }
  for (const section of data.properties) {
    propertyInputs.push({ key: section.jobPropertyKey, body: section.body });
  }
  const propertyValues: unknown[][] = [];
  for (const input of propertyInputs) {
    propertyValues.push([
      newJobId,
      await resolveSectionTitleId(input.key),
      input.key,
      input.body,
    ]);
  }
  if (propertyValues.length > 0) {
    await pool.query(
      "INSERT INTO jobProperties (jobPostId, sectionTitleId, jobPropertyKey, body) VALUES ?",
      [propertyValues]
    );
  }

  for (const skill of data.skills) {
    if (skill.skillKeyId == null) continue;
    await pool.query(
      `INSERT INTO jobSkills (jobPostId, skillKeyId, importanceLevel) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE importanceLevel = VALUES(importanceLevel)`,
      [newJobId, Number(skill.skillKeyId), toImportanceDbValue(skill.importanceLevel)]
    );
  }

  const created = await getJobById(newJobId);
  if (!created) throw new Error("Failed to load newly created job.");
  return created;
}

async function upsertProperty(jobPostId: number, key: string, body: string): Promise<void> {
  const isReq = isRequirementKey(key);
  const isDesc = isDescriptionKey(key);
  const isTitle = isTitleKey(key);

  const existing = await rows<PropertyDbRow>(
    "SELECT id, jobPropertyKey FROM jobProperties WHERE jobPostId = ?",
    [jobPostId]
  );
  const matches = existing.filter((p) => {
    if (isReq) return isRequirementKey(p.jobPropertyKey);
    if (isDesc) return isDescriptionKey(p.jobPropertyKey);
    if (isTitle) return isTitleKey(p.jobPropertyKey);
    return p.jobPropertyKey.trim().toLowerCase() === key.trim().toLowerCase();
  });

  if (matches.length > 0) {
    await pool.query("UPDATE jobProperties SET body = ?, jobPropertyKey = ? WHERE id = ?", [
      body,
      key,
      matches[0].id,
    ]);
    for (const duplicate of matches.slice(1)) {
      await pool.query("DELETE FROM jobProperties WHERE id = ?", [duplicate.id]);
    }
  } else {
    await pool.query(
      "INSERT INTO jobProperties (jobPostId, sectionTitleId, jobPropertyKey, body) VALUES (?, ?, ?, ?)",
      [jobPostId, await resolveSectionTitleId(key), key, body]
    );
  }
}

export async function updateJob(
  id: string | number,
  data: Partial<JobDetail>
): Promise<JobDetail | null> {
  const jobId = typeof id === "string" ? parseInt(id, 10) : Number(id);
  const postRows = await rows<JobPostDbRow>(`${JOB_POST_SELECT} WHERE jp.id = ?`, [jobId]);
  if (postRows.length === 0) return null;
  const jp = postRows[0];

  // 1. Title, description and requirements live in jobProperties.
  if (data.title !== undefined) await upsertProperty(jobId, "title", data.title);
  if (data.description !== undefined) await upsertProperty(jobId, "description", data.description ?? "");
  if ((data as any).requirements !== undefined) {
    await upsertProperty(jobId, "Requirement", (data as any).requirements ?? "");
  }

  // 2. Other sections (Responsibilities, Experience Level, ...) are replaced wholesale.
  if (data.properties) {
    const existing = await rows<PropertyDbRow>(
      "SELECT id, jobPropertyKey FROM jobProperties WHERE jobPostId = ?",
      [jobId]
    );
    const toDelete = existing.filter(
      (p) =>
        !isTitleKey(p.jobPropertyKey) &&
        !isDescriptionKey(p.jobPropertyKey) &&
        !isRequirementKey(p.jobPropertyKey)
    );
    const reusableIds = new Set(toDelete.map((p) => Number(p.id)));
    for (const p of toDelete) await pool.query("DELETE FROM jobProperties WHERE id = ?", [p.id]);

    for (const section of data.properties) {
      // Keep stable ids for sections the edit UI already had, so React keys
      // don't change on every save.
      const incomingId = Number((section as { id?: number }).id);
      if (Number.isInteger(incomingId) && incomingId > 0 && reusableIds.has(incomingId)) {
        await pool.query(
          "INSERT INTO jobProperties (id, jobPostId, sectionTitleId, jobPropertyKey, body) VALUES (?, ?, ?, ?, ?)",
          [
            incomingId,
            jobId,
            await resolveSectionTitleId(section.jobPropertyKey),
            section.jobPropertyKey,
            section.body,
          ]
        );
      } else {
        await pool.query(
          "INSERT INTO jobProperties (jobPostId, sectionTitleId, jobPropertyKey, body) VALUES (?, ?, ?, ?)",
          [
            jobId,
            await resolveSectionTitleId(section.jobPropertyKey),
            section.jobPropertyKey,
            section.body,
          ]
        );
      }
    }
  }

  // 3. Images (references to company gallery photos).
  if (data.images !== undefined) {
    await pool.query("DELETE FROM jobImages WHERE jobPostId = ?", [jobId]);
    for (const url of data.images) {
      if (typeof url === "string" && url.trim()) {
        await pool.query("INSERT INTO jobImages (jobPostId, url) VALUES (?, ?)", [jobId, url]);
      }
    }
  }

  // 4. Salary (validate before writing).
  if (
    data.salaryMin !== undefined ||
    data.salaryMax !== undefined ||
    data.salaryType !== undefined ||
    data.currency !== undefined
  ) {
    const salaryMap = await getSalaryMap(jobId);
    const current = salaryMap.get(jobId);
    const salaryError = validateSalary(
      data.currency ?? current?.currency ?? "MMK",
      data.salaryType ?? current?.salaryType ?? "",
      data.salaryMin !== undefined ? data.salaryMin : current?.salaryMin
    );
    if (salaryError) throw new Error(salaryError);

    const salaryMin = data.salaryMin !== undefined ? (data.salaryMin ?? 0) : (current?.salaryMin ?? 0);
    const salaryMax = data.salaryMax !== undefined ? (data.salaryMax ?? 0) : (current?.salaryMax ?? 0);
    const salaryType = data.salaryType ?? current?.salaryType ?? "";
    const currency = data.currency || current?.currency || "MMK";

    if (current) {
      await pool.query(
        "UPDATE jobSalaries SET salaryMin = ?, salaryMax = ?, salaryType = ?, currency = ? WHERE jobPostId = ?",
        [salaryMin, salaryMax, salaryType, currency, jobId]
      );
    } else {
      await pool.query(
        "INSERT INTO jobSalaries (jobPostId, salaryMin, salaryMax, salaryType, currency) VALUES (?, ?, ?, ?, ?)",
        [jobId, salaryMin, salaryMax, salaryType, currency]
      );
    }
  }

  // 5. Employment type.
  if (data.type !== undefined) {
    const employmentTypeId = await resolveEmploymentTypeId(data.type);
    const existing = await rows<EmploymentDbRow>(
      "SELECT jobPostId FROM jobEmploymentTypes WHERE jobPostId = ?",
      [jobId]
    );
    if (existing.length > 0) {
      await pool.query("UPDATE jobEmploymentTypes SET employmentTypeId = ? WHERE jobPostId = ?", [
        employmentTypeId,
        jobId,
      ]);
    } else {
      await pool.query(
        "INSERT INTO jobEmploymentTypes (jobPostId, employmentTypeId) VALUES (?, ?)",
        [jobId, employmentTypeId]
      );
    }
  }

  // 6. Location / country / dates on the job post itself.
  const updates: string[] = [];
  const params: unknown[] = [];
  if (data.location !== undefined) {
    updates.push("location = ?");
    params.push(data.location);
  }
  if (data.countryCode !== undefined) {
    updates.push("countryId = ?");
    params.push(await resolveCountryId(data.countryCode));
  }
  if (data.startDate !== undefined) {
    updates.push("startDate = ?");
    params.push(data.startDate);
  }
  if (data.endDate !== undefined) {
    updates.push("endDate = ?");
    params.push(data.endDate);
  }
  if (updates.length > 0) {
    const effectiveStart = data.startDate ?? jp.startDate;
    const effectiveEnd = data.endDate ?? jp.endDate;
    if (effectiveStart && effectiveEnd && effectiveEnd < effectiveStart) {
      throw new Error(`End date cannot be earlier than start date (${effectiveStart}).`);
    }
    params.push(jobId);
    await pool.query(`UPDATE jobPosts SET ${updates.join(", ")} WHERE id = ?`, params);
  }

  // Refresh the relational branch link whenever the job's location text changes.
  if (data.location !== undefined) {
    const locations = await listLocations();
    const matched = findMatchingLocationRow(
      locations,
      Number(jp.companyId),
      data.location
    );
    await pool.query("DELETE FROM jobLocations WHERE jobPostId = ?", [jobId]);
    if (matched) {
      await pool.query("INSERT INTO jobLocations (jobPostId, locationId) VALUES (?, ?)", [
        jobId,
        matched.id,
      ]);
    }
  }

  // 7. Company logo/phone now live in the SQL companies table.
  if (data.logo !== undefined || data.companyPhone !== undefined) {
    await updateCompanyCore(Number(jp.companyId), {
      logo: data.logo === undefined ? undefined : data.logo || null,
      companyPhone:
        data.companyPhone === undefined ? undefined : data.companyPhone || null,
    });
  }

  // 8. Skill sets: replace this job's rows wholesale.
  if (data.skillSets !== undefined) {
    await pool.query("DELETE FROM jobSkills WHERE jobPostId = ?", [jobId]);
    for (const skill of data.skillSets) {
      if (skill.skillKeyId == null) continue;
      await pool.query(
        `INSERT INTO jobSkills (jobPostId, skillKeyId, importanceLevel) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE importanceLevel = VALUES(importanceLevel)`,
        [jobId, Number(skill.skillKeyId), toImportanceDbValue(skill.importanceLevel)]
      );
    }
  }

  return getJobById(jobId, true); // admin context: bypass status/expiry gate
}

export async function updateJobStatus(
  id: string | number,
  isActive: boolean,
  startDate?: string,
  endDate?: string
): Promise<{ jobPostId: number; isActive: boolean; startDate?: string; endDate?: string }> {
  const jobId = typeof id === "string" ? parseInt(id, 10) : Number(id);

  await pool.query(
    `INSERT INTO jobStatus (jobPostId, isActive) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE isActive = VALUES(isActive)`,
    [jobId, isActive ? 1 : 0]
  );

  let finalStartDate = startDate;
  let finalEndDate = endDate;

  if (startDate || endDate) {
    const postRows = await rows<JobPostDbRow>(
      "SELECT startDate, endDate FROM jobPosts WHERE id = ?",
      [jobId]
    );
    const jp = postRows[0];
    if (jp) {
      const effectiveStart = startDate || jp.startDate;
      if (endDate && effectiveStart && endDate < effectiveStart) {
        throw new Error(`End date cannot be earlier than start date (${effectiveStart}).`);
      }
      if (startDate) await pool.query("UPDATE jobPosts SET startDate = ? WHERE id = ?", [startDate, jobId]);
      if (endDate) await pool.query("UPDATE jobPosts SET endDate = ? WHERE id = ?", [endDate, jobId]);
      finalStartDate = startDate || jp.startDate || undefined;
      finalEndDate = endDate || jp.endDate || undefined;
    }
  }

  return { jobPostId: jobId, isActive, startDate: finalStartDate, endDate: finalEndDate };
}

// ---------------------------------------------------------------------------
// Job images
// ---------------------------------------------------------------------------

export async function addJobImages(
  id: string | number,
  filePaths: string[]
): Promise<JobDetail | null> {
  const jobId = typeof id === "string" ? parseInt(id, 10) : Number(id);
  const exists = await rows<RowDataPacket & { id: number }>("SELECT id FROM jobPosts WHERE id = ?", [jobId]);
  if (exists.length === 0) return null;

  for (const filePath of filePaths) {
    await pool.query("INSERT INTO jobImages (jobPostId, url) VALUES (?, ?)", [jobId, filePath]);
  }
  return getJobById(jobId, true);
}

export async function deleteJobImage(
  id: string | number,
  imagePath: string
): Promise<JobDetail | null> {
  const jobId = typeof id === "string" ? parseInt(id, 10) : Number(id);
  const exists = await rows<RowDataPacket & { id: number }>("SELECT id FROM jobPosts WHERE id = ?", [jobId]);
  if (exists.length === 0) return null;

  await pool.query("DELETE FROM jobImages WHERE jobPostId = ? AND url = ?", [jobId, imagePath]);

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

  return getJobById(jobId, true);
}

// ---------------------------------------------------------------------------
// Delete / cleanup
// ---------------------------------------------------------------------------

export async function deleteJob(
  id: string | number
): Promise<{ success: boolean; deletedJobId: number; deletedApplicantsCount: number }> {
  const jobId = typeof id === "string" ? parseInt(id, 10) : Number(id);

  const [applications, imageRows] = await Promise.all([
    rows<ApplicationDbRow>("SELECT id, cvPath FROM applications WHERE jobPostId = ?", [jobId]),
    rows<ImageDbRow>("SELECT jobPostId, url FROM jobImages WHERE jobPostId = ?", [jobId]),
  ]);

  // Remove associated CV files from disk before the rows cascade away.
  for (const app of applications) {
    if (app.cvPath && typeof app.cvPath === "string") {
      const filename = path.basename(app.cvPath);
      try {
        await fs.unlink(path.resolve(cvsDir, filename));
      } catch {
        // file may already be removed or missing
      }
    }
  }
  for (const image of imageRows) {
    if (typeof image.url === "string" && image.url.trim()) {
      const imgPath = path.resolve(__dirname, "../../../data", image.url.replace(/^\/+/, ""));
      try {
        await fs.unlink(imgPath);
      } catch {
        // image might not exist on disk
      }
    }
  }

  // Deleting the post cascades jobStatus, jobImages, jobSalaries,
  // jobLocations, jobEmploymentTypes, jobProperties, jobSkills and applications.
  await pool.query("DELETE FROM jobPosts WHERE id = ?", [jobId]);

  return {
    success: true,
    deletedJobId: jobId,
    deletedApplicantsCount: applications.length,
  };
}

// Auto-delete job posts that are expired and inactive for more than three months,
// along with their related CV/image files and applicant records.
export async function cleanupExpiredInactiveJobs(): Promise<number> {
  const posts = await rows<RowDataPacket & { id: number; endDate: string | null; isActive: number }>(`
    SELECT jp.id, jp.endDate, COALESCE(js.isActive, 1) AS isActive
    FROM jobPosts jp
    LEFT JOIN jobStatus js ON js.jobPostId = jp.id
  `);

  const jobsToDelete = posts.filter((jp) =>
    isExpiredAndInactiveOverThreeMonths(jp.endDate, Boolean(jp.isActive))
  );
  if (jobsToDelete.length === 0) return 0;

  const ids = jobsToDelete.map((j) => Number(j.id));
  const placeholders = ids.map(() => "?").join(", ");

  const [applications, imageRows] = await Promise.all([
    rows<ApplicationDbRow>(
      `SELECT id, cvPath FROM applications WHERE jobPostId IN (${placeholders})`,
      ids
    ),
    rows<ImageDbRow>(
      `SELECT jobPostId, url FROM jobImages WHERE jobPostId IN (${placeholders})`,
      ids
    ),
  ]);

  for (const app of applications) {
    if (app.cvPath && typeof app.cvPath === "string") {
      const filename = path.basename(app.cvPath);
      try {
        await fs.unlink(path.resolve(cvsDir, filename));
      } catch {
        // file might not exist
      }
    }
  }
  for (const image of imageRows) {
    if (typeof image.url === "string" && image.url.trim()) {
      const imgPath = path.resolve(__dirname, "../../../data", image.url.replace(/^\/+/, ""));
      try {
        await fs.unlink(imgPath);
      } catch {
        // image might not exist
      }
    }
  }

  await pool.query(`DELETE FROM jobPosts WHERE id IN (${placeholders})`, ids);
  return jobsToDelete.length;
}
