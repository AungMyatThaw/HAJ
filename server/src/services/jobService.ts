// SQL-backed job posts and their child tables.
// JSON files are no longer read or written here.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { Pool, PoolConnection } from "mysql2/promise";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { pool } from "../utils/db.js";
import { AppError } from "../utils/errorResponse.js";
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

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Uploaded files live under <repo>/data/uploads. A URL like
// "/uploads/jobs/5/a.jpg" maps to <DATA_DIR>/uploads/jobs/5/a.jpg.
const DATA_DIR = path.resolve(__dirname, "../../../data");
const CVS_DIR = path.join(DATA_DIR, "uploads", "cvs");

// Only files under this URL prefix belong to a job post. Other image URLs
// (for example "/uploads/companies/...") are references to the company
// gallery and must never be deleted together with a job.
const JOB_OWNED_IMAGE_URL_PREFIX = "/uploads/jobs/";

const DEFAULT_CURRENCY = "MMK";
const DEFAULT_SALARY_AMOUNT = 0;

// jobSkills.importanceLevel values.
const IMPORTANCE_LEVEL_REQUIRED = 1;
const IMPORTANCE_LEVEL_PREFERRED = 2;

// TINYINT(1) values for boolean columns.
const DB_TRUE = 1;
const DB_FALSE = 0;

// Length of "YYYY-MM-DDTHH:mm:ss" and "YYYY-MM-DD".
const DATETIME_TEXT_LENGTH = 19;
const DATE_TEXT_LENGTH = 10;

// An inactive job is deleted when its end date is this long in the past.
const INACTIVE_JOB_RETENTION_MONTHS = 3;
const INACTIVE_JOB_RETENTION_DAYS = 90;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Shown in the admin overview when a job has no end date.
// NOTE: this is a fixed date. After it passes, such jobs show as "Inactive".
const FALLBACK_OVERVIEW_END_DATE = "2026-12-31";

// jobProperties keys that are stored as their own fields in the API.
const PROPERTY_KEY_TITLE = "title";
const PROPERTY_KEY_DESCRIPTION = "description";
const PROPERTY_KEY_REQUIREMENT = "Requirement";

const UNTITLED_JOB_TITLE = "(Untitled)";

// ---------------------------------------------------------------------------
// Small DB helpers
// ---------------------------------------------------------------------------

// Either the shared pool or one connection inside a transaction.
type Db = Pool | PoolConnection;

// pool.query returns [rows, fields]; we only need rows.
async function rows<T extends RowDataPacket>(
  sql: string,
  params: unknown[] = [],
  db: Db = pool
): Promise<T[]> {
  const [result] = await db.query<T[]>(sql, params);
  return result;
}

// Run `work` in one transaction: all writes are saved, or none are.
async function withTransaction<T>(work: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// ---------------------------------------------------------------------------
// Value helpers
// ---------------------------------------------------------------------------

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
  return toIso(value).slice(0, DATETIME_TEXT_LENGTH).replace("T", " ");
}

function parseJobId(id: string | number): number {
  return typeof id === "string" ? parseInt(id, 10) : Number(id);
}

// A job with no jobStatus row counts as active.
function isManuallyActive(status: { isActive: number | boolean } | undefined): boolean {
  return status ? Boolean(status.isActive) : true;
}

function filterByAssignedGroups<T extends { jobGroup: string | null }>(
  posts: T[],
  assignedGroups?: string[]
): T[] {
  if (!assignedGroups || assignedGroups.length === 0) return posts;
  return posts.filter((jp) => !!jp.jobGroup && assignedGroups.includes(jp.jobGroup));
}

function assertDateOrder(startDate: string | null | undefined, endDate: string | null | undefined): void {
  if (startDate && endDate && endDate < startDate) {
    throw new AppError(`End date cannot be earlier than start date (${startDate}).`, 400);
  }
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

// Job post query, optionally limited to one company.
function buildJobPostQuery(companyId: number | undefined, orderBy: string): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  let sql = JOB_POST_SELECT;
  if (companyId !== undefined) {
    sql += " WHERE jp.companyId = ?";
    params.push(companyId);
  }
  sql += ` ORDER BY ${orderBy}`;
  return { sql, params };
}

async function findJobPost(jobId: number, db: Db = pool): Promise<JobPostDbRow | undefined> {
  const found = await rows<JobPostDbRow>(`${JOB_POST_SELECT} WHERE jp.id = ?`, [jobId], db);
  return found[0];
}

async function jobPostExists(jobId: number): Promise<boolean> {
  const found = await rows<RowDataPacket & { id: number }>("SELECT id FROM jobPosts WHERE id = ?", [jobId]);
  return found.length > 0;
}

// ---------------------------------------------------------------------------
// Lookups (read only)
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

// jobSkills stores IMPORTANCE_LEVEL_REQUIRED / IMPORTANCE_LEVEL_PREFERRED.
// Accept already-labelled values too so callers can keep using the public
// "Required"/"Preferred" API.
function toImportanceLabel(value: unknown): "Required" | "Preferred" {
  const normalized = String(value ?? "").trim().toLowerCase();
  return normalized === "preferred" || normalized === String(IMPORTANCE_LEVEL_PREFERRED)
    ? "Preferred"
    : "Required";
}

function toImportanceDbValue(value: unknown): number {
  return String(value ?? "").trim().toLowerCase() === "preferred"
    ? IMPORTANCE_LEVEL_PREFERRED
    : IMPORTANCE_LEVEL_REQUIRED;
}

// Resolve an employment type name to its lookup id, creating the name on demand.
// Safe to repeat: INSERT IGNORE does nothing when the name already exists.
async function resolveEmploymentTypeId(name: string | null | undefined, db: Db = pool): Promise<number> {
  const typeName = (name ?? "").trim();
  await db.query("INSERT IGNORE INTO employmentTypes (name) VALUES (?)", [typeName]);
  const found = await rows<RowDataPacket & { id: number }>(
    "SELECT id FROM employmentTypes WHERE name = ? LIMIT 1",
    [typeName],
    db
  );
  if (found.length === 0) {
    throw new Error(`Employment type "${typeName}" could not be saved.`);
  }
  return Number(found[0].id);
}

// jobPropertyKey stays the source of truth; sectionTitleId is filled only for
// an exact (case-insensitive) preset section title name.
async function resolveSectionTitleId(jobPropertyKey: string, db: Db = pool): Promise<number | null> {
  const match = await rows<RowDataPacket & { id: number }>(
    "SELECT id FROM jobSectionTitles WHERE LOWER(name) = LOWER(?) LIMIT 1",
    [jobPropertyKey],
    db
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

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

// Returns true if the given date string (YYYY-MM-DD or ISO) is in the past.
function isDateExpired(dateStr: string | undefined | null): boolean {
  if (!dateStr) return false;
  const end = new Date(dateStr);
  if (Number.isNaN(end.getTime())) return false;
  return startOfDay(end) < startOfDay(new Date());
}

// Returns true if the job is expired and inactive for more than three months.
export function isExpiredAndInactiveOverThreeMonths(
  endDateStr: string | undefined | null,
  isActive: boolean
): boolean {
  if (isActive) return false;
  if (!endDateStr) return false;
  const parsed = new Date(endDateStr);
  if (Number.isNaN(parsed.getTime())) return false;

  const today = startOfDay(new Date());
  const end = startOfDay(parsed);
  if (end >= today) return false;

  const retentionEnd = new Date(end);
  retentionEnd.setMonth(retentionEnd.getMonth() + INACTIVE_JOB_RETENTION_MONTHS);

  const retentionMs = INACTIVE_JOB_RETENTION_DAYS * MS_PER_DAY;
  return today >= retentionEnd || today.getTime() - end.getTime() >= retentionMs;
}

// "Requirements:" → "requirements"
function normalizePropertyKey(key?: string): string {
  return (key ?? "").trim().toLowerCase().replace(/:$/, "");
}

function isRequirementKey(key?: string): boolean {
  const normalized = normalizePropertyKey(key);
  return normalized === "requirement" || normalized === "requirements";
}

function isTitleKey(key?: string): boolean {
  return normalizePropertyKey(key) === PROPERTY_KEY_TITLE;
}

function isDescriptionKey(key?: string): boolean {
  return normalizePropertyKey(key) === PROPERTY_KEY_DESCRIPTION;
}

// Any section other than title / description / requirements.
function isCustomSectionKey(key?: string): boolean {
  return !isTitleKey(key) && !isDescriptionKey(key) && !isRequirementKey(key);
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
    throw new AppError(`Country code "${code}" is not valid.`, 400);
  }
  return match.id;
}

// ---------------------------------------------------------------------------
// Skill shaping (pure functions)
// ---------------------------------------------------------------------------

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

export async function getJobs(
  includeInactive = false,
  companyId?: number,
  assignedGroups?: string[]
): Promise<JobListItem[]> {
  const { sql, params } = buildJobPostQuery(
    companyId,
    "jp.startDate DESC, jp.createdAt DESC, jp.id DESC"
  );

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

  let visiblePosts = filterByAssignedGroups(posts, assignedGroups);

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
      skillCategories: getSkillCategoriesForJob(id, skillsets, skillkeys, skillcategories),
      skills: getSkillsForJob(id, skillsets, skillkeys),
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

export async function getJobById(
  id: string | number,
  includeInactive = false
): Promise<JobDetail | null> {
  const jobId = parseJobId(id);
  if (!Number.isInteger(jobId)) return null;

  const jp = await findJobPost(jobId);
  if (!jp) return null;

  // Only apply the status/expiry gate for public (non-admin) requests.
  if (!includeInactive) {
    const statusRows = await rows<StatusDbRow>(
      "SELECT jobPostId, isActive FROM jobStatus WHERE jobPostId = ?",
      [jobId]
    );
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
    skillCategories: getSkillCategoriesForJob(jobId, skillsets, skillkeys, skillcategories),
    skills: getSkillsForJob(jobId, skillsets, skillkeys),
    skillSets: getRawSkillSetsForJob(jobId, skillsets, skillkeys),
    skillsByCategory: getSkillsByCategoryForJob(jobId, skillsets, skillkeys, skillcategories),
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

export async function getAdminJobOverview(
  companyId?: number,
  assignedGroups?: string[]
): Promise<AdminJobOverviewItem[]> {
  // TODO: this read also deletes old jobs. Move it to a scheduled task
  // (like expirationNotifier) so this function only reads.
  await cleanupExpiredInactiveJobs();

  const { sql, params } = buildJobPostQuery(companyId, "jp.id");

  const [posts, properties, statusRows, applicantCounts] = await Promise.all([
    rows<JobPostDbRow>(sql, params),
    rows<PropertyDbRow>("SELECT id, jobPostId, jobPropertyKey, body FROM jobProperties ORDER BY id"),
    rows<StatusDbRow>("SELECT jobPostId, isActive FROM jobStatus"),
    rows<RowDataPacket & { jobPostId: number; n: number }>(
      "SELECT jobPostId, COUNT(*) AS n FROM applications GROUP BY jobPostId"
    ),
  ]);

  const countsByJob = new Map<number, number>();
  for (const row of applicantCounts) countsByJob.set(Number(row.jobPostId), Number(row.n));

  return filterByAssignedGroups(posts, assignedGroups).map((jp) => {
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
// Child table writers
// Each one writes one table. "replace" / "save" writers are safe to repeat:
// running them twice with the same input gives the same rows.
// ---------------------------------------------------------------------------

type SkillInput = { skillKeyId?: number | null; importanceLevel?: unknown };
type SalaryInput = { salaryMin: number; salaryMax: number; salaryType: string; currency: string };

async function replaceJobLocation(conn: PoolConnection, jobId: number, locationId: number | null): Promise<void> {
  await conn.query("DELETE FROM jobLocations WHERE jobPostId = ?", [jobId]);
  if (locationId !== null) {
    await conn.query("INSERT INTO jobLocations (jobPostId, locationId) VALUES (?, ?)", [jobId, locationId]);
  }
}

// jobSalaries.jobPostId is unique per job, so this is an upsert.
async function saveJobSalary(conn: PoolConnection, jobId: number, salary: SalaryInput): Promise<void> {
  await conn.query(
    `INSERT INTO jobSalaries (jobPostId, salaryMin, salaryMax, salaryType, currency) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE salaryMin = VALUES(salaryMin), salaryMax = VALUES(salaryMax),
                             salaryType = VALUES(salaryType), currency = VALUES(currency)`,
    [jobId, salary.salaryMin, salary.salaryMax, salary.salaryType, salary.currency]
  );
}

async function saveJobEmploymentType(conn: PoolConnection, jobId: number, typeName: string | null | undefined): Promise<void> {
  const employmentTypeId = await resolveEmploymentTypeId(typeName, conn);
  await conn.query("DELETE FROM jobEmploymentTypes WHERE jobPostId = ?", [jobId]);
  await conn.query("INSERT INTO jobEmploymentTypes (jobPostId, employmentTypeId) VALUES (?, ?)", [
    jobId,
    employmentTypeId,
  ]);
}

function cleanImageUrls(urls: unknown[] | undefined): string[] {
  const valid = (urls ?? []).filter((url): url is string => typeof url === "string" && url.trim() !== "");
  return Array.from(new Set(valid));
}

async function replaceJobImages(conn: PoolConnection, jobId: number, urls: unknown[] | undefined): Promise<void> {
  await conn.query("DELETE FROM jobImages WHERE jobPostId = ?", [jobId]);
  for (const url of cleanImageUrls(urls)) {
    await conn.query("INSERT INTO jobImages (jobPostId, url) VALUES (?, ?)", [jobId, url]);
  }
}

async function replaceJobSkills(conn: PoolConnection, jobId: number, skills: SkillInput[]): Promise<void> {
  await conn.query("DELETE FROM jobSkills WHERE jobPostId = ?", [jobId]);
  for (const skill of skills) {
    if (skill.skillKeyId == null) continue;
    await conn.query(
      `INSERT INTO jobSkills (jobPostId, skillKeyId, importanceLevel) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE importanceLevel = VALUES(importanceLevel)`,
      [jobId, Number(skill.skillKeyId), toImportanceDbValue(skill.importanceLevel)]
    );
  }
}

async function insertJobProperty(
  conn: PoolConnection,
  jobId: number,
  key: string,
  body: string,
  id?: number
): Promise<void> {
  const sectionTitleId = await resolveSectionTitleId(key, conn);
  if (id !== undefined) {
    await conn.query(
      "INSERT INTO jobProperties (id, jobPostId, sectionTitleId, jobPropertyKey, body) VALUES (?, ?, ?, ?, ?)",
      [id, jobId, sectionTitleId, key, body]
    );
  } else {
    await conn.query(
      "INSERT INTO jobProperties (jobPostId, sectionTitleId, jobPropertyKey, body) VALUES (?, ?, ?, ?)",
      [jobId, sectionTitleId, key, body]
    );
  }
}

// Save title / description / requirement: one row per kind. Extra rows of the
// same kind are removed, so repeating the call leaves exactly one row.
async function upsertFixedProperty(conn: PoolConnection, jobId: number, key: string, body: string): Promise<void> {
  const sameKind = (other: string) => {
    if (isRequirementKey(key)) return isRequirementKey(other);
    if (isDescriptionKey(key)) return isDescriptionKey(other);
    if (isTitleKey(key)) return isTitleKey(other);
    return normalizePropertyKey(other) === normalizePropertyKey(key);
  };

  const existing = await rows<PropertyDbRow>(
    "SELECT id, jobPropertyKey FROM jobProperties WHERE jobPostId = ?",
    [jobId],
    conn
  );
  const matches = existing.filter((p) => sameKind(p.jobPropertyKey));

  if (matches.length === 0) {
    await insertJobProperty(conn, jobId, key, body);
    return;
  }
  await conn.query("UPDATE jobProperties SET body = ?, jobPropertyKey = ? WHERE id = ?", [
    body,
    key,
    matches[0].id,
  ]);
  for (const duplicate of matches.slice(1)) {
    await conn.query("DELETE FROM jobProperties WHERE id = ?", [duplicate.id]);
  }
}

// Replace the custom sections (Responsibilities, Experience Level, ...).
// Keep ids the edit UI already had, so React keys don't change on every save.
async function replaceCustomSections(
  conn: PoolConnection,
  jobId: number,
  sections: { id?: number; jobPropertyKey: string; body: string }[]
): Promise<void> {
  const existing = await rows<PropertyDbRow>(
    "SELECT id, jobPropertyKey FROM jobProperties WHERE jobPostId = ?",
    [jobId],
    conn
  );
  const oldSections = existing.filter((p) => isCustomSectionKey(p.jobPropertyKey));
  const reusableIds = new Set(oldSections.map((p) => Number(p.id)));
  for (const p of oldSections) await conn.query("DELETE FROM jobProperties WHERE id = ?", [p.id]);

  for (const section of sections) {
    const incomingId = Number(section.id);
    const keepId = Number.isInteger(incomingId) && incomingId > 0 && reusableIds.has(incomingId);
    await insertJobProperty(conn, jobId, section.jobPropertyKey, section.body, keepId ? incomingId : undefined);
    if (keepId) reusableIds.delete(incomingId); // the same id cannot be used twice
  }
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
    readCompaniesForJobs(),
    listLocations(),
    getAllJobGroups(),
    resolveCountryId(data.countryCode),
  ]);

  const companyRow = companies.find(
    (c) => c.name.trim().toLowerCase() === data.company.trim().toLowerCase()
  );
  if (!companyRow) {
    throw new AppError(
      `Company "${data.company.trim()}" was not found. Please create the company profile first.`, 400
    );
  }

  // The job must point at one of THIS company's existing branches.
  const locationRow = findMatchingLocationRow(locations, Number(companyRow.id), data.location);
  if (!locationRow) {
    throw new AppError(
      `Location "${data.location.trim()}" does not match any branch of ${companyRow.name}. Please choose one of the company's locations.`, 400
    );
  }

  const currency = data.currency || DEFAULT_CURRENCY;
  const salaryError = validateSalary(currency, data.salaryType, data.salaryMin, data.salaryMax);
  if (salaryError) throw new AppError(salaryError, 400);

  assertDateOrder(data.startDate, data.endDate);

  const group = groups.find(
    (g) => g.name.trim().toLowerCase() === data.jobGroup.trim().toLowerCase()
  );
  if (!group) {
    throw new AppError(`Job group "${data.jobGroup}" was not found.`, 400);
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

export async function createJob(data: CreateJobPayload): Promise<JobDetail> {
  const job = await validateNewJob(data);

  const newJobId = await withTransaction(async (conn) => {
    const [insertResult] = await conn.query<ResultSetHeader>(
      `INSERT INTO jobPosts
         (jobGroupId, companyId, location, startDate, endDate, countryId, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        job.jobGroupId,
        job.companyId,
        job.locationText,
        data.startDate,
        data.endDate,
        job.countryId,
        toMysqlDateTime(new Date().toISOString()),
      ]
    );
    const jobId = Number(insertResult.insertId);

    await replaceJobLocation(conn, jobId, job.locationId);
    await saveJobSalary(conn, jobId, job.salary);
    await saveJobEmploymentType(conn, jobId, data.type);
    await replaceJobImages(conn, jobId, data.images);

    await insertJobProperty(conn, jobId, PROPERTY_KEY_TITLE, data.title);
    await insertJobProperty(conn, jobId, PROPERTY_KEY_DESCRIPTION, data.description);
    if (data.requirements) {
      await insertJobProperty(conn, jobId, PROPERTY_KEY_REQUIREMENT, data.requirements);
    }
    for (const section of data.properties) {
      await insertJobProperty(conn, jobId, section.jobPropertyKey, section.body);
    }

    await replaceJobSkills(conn, jobId, data.skills);
    return jobId;
  });

  const created = await getJobById(newJobId);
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
async function resolveUpdatedSalary(jobId: number, data: UpdateJobInput): Promise<SalaryInput> {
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

  const salaryError = validateSalary(
    data.currency ?? current?.currency ?? DEFAULT_CURRENCY,
    salary.salaryType,
    data.salaryMin !== undefined ? data.salaryMin : current?.salaryMin,
    salary.salaryMax
  );
  if (salaryError) throw new AppError(salaryError, 400);
  return salary;
}

// Build "SET location = ?, ..." for the columns on jobPosts itself.
function buildJobPostUpdate(
  data: UpdateJobInput,
  countryId: number | null | undefined
): { updates: string[]; params: unknown[] } {
  const updates: string[] = [];
  const params: unknown[] = [];
  if (data.location !== undefined) {
    updates.push("location = ?");
    params.push(data.location);
  }
  if (countryId !== undefined) {
    updates.push("countryId = ?");
    params.push(countryId);
  }
  if (data.startDate !== undefined) {
    updates.push("startDate = ?");
    params.push(data.startDate);
  }
  if (data.endDate !== undefined) {
    updates.push("endDate = ?");
    params.push(data.endDate);
  }
  return { updates, params };
}

export async function updateJob(
  id: string | number,
  data: UpdateJobInput
): Promise<JobDetail | null> {
  const jobId = parseJobId(id);
  const jp = await findJobPost(jobId);
  if (!jp) return null;

  // 1. Validate and resolve everything first. Nothing is written if this fails.
  assertDateOrder(data.startDate ?? jp.startDate, data.endDate ?? jp.endDate);
  const countryId = data.countryCode !== undefined ? await resolveCountryId(data.countryCode) : undefined;
  const salary = hasSalaryChange(data) ? await resolveUpdatedSalary(jobId, data) : undefined;
  const locationId = data.location !== undefined
    ? (findMatchingLocationRow(await listLocations(), Number(jp.companyId), data.location)?.id ?? null)
    : undefined;

  // 2. Write all job tables in one transaction.
  await withTransaction(async (conn) => {
    if (data.title !== undefined) {
      await upsertFixedProperty(conn, jobId, PROPERTY_KEY_TITLE, data.title);
    }
    if (data.description !== undefined) {
      await upsertFixedProperty(conn, jobId, PROPERTY_KEY_DESCRIPTION, data.description ?? "");
    }
    if (data.requirements !== undefined) {
      await upsertFixedProperty(conn, jobId, PROPERTY_KEY_REQUIREMENT, data.requirements ?? "");
    }
    if (data.properties) await replaceCustomSections(conn, jobId, data.properties);
    if (data.images !== undefined) await replaceJobImages(conn, jobId, data.images);
    if (salary) await saveJobSalary(conn, jobId, salary);
    if (data.type !== undefined) await saveJobEmploymentType(conn, jobId, data.type);

    const { updates, params } = buildJobPostUpdate(data, countryId);
    if (updates.length > 0) {
      await conn.query(`UPDATE jobPosts SET ${updates.join(", ")} WHERE id = ?`, [...params, jobId]);
    }
    if (locationId !== undefined) await replaceJobLocation(conn, jobId, locationId);

    if (data.skillSets !== undefined) await replaceJobSkills(conn, jobId, data.skillSets);
  });

  // 3. Company logo/phone belong to the company, not the job. The edit form
  //    still sends them, so pass them on to the company service.
  if (data.logo !== undefined || data.companyPhone !== undefined) {
    await updateCompanyCore(Number(jp.companyId), {
      logo: data.logo === undefined ? undefined : data.logo || null,
      companyPhone: data.companyPhone === undefined ? undefined : data.companyPhone || null,
    });
  }

  return getJobById(jobId, true); // admin context: bypass status/expiry gate
}

export async function updateJobStatus(
  id: string | number,
  isActive: boolean,
  startDate?: string,
  endDate?: string
): Promise<{ jobPostId: number; isActive: boolean; startDate?: string; endDate?: string }> {
  const jobId = parseJobId(id);

  // Validate before any write.
  const jp = startDate || endDate ? await findJobPost(jobId) : undefined;
  const finalStartDate = startDate || jp?.startDate || undefined;
  const finalEndDate = endDate || jp?.endDate || undefined;
  if (endDate) assertDateOrder(finalStartDate, endDate);

  await withTransaction(async (conn) => {
    await conn.query(
      `INSERT INTO jobStatus (jobPostId, isActive) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE isActive = VALUES(isActive)`,
      [jobId, isActive ? DB_TRUE : DB_FALSE]
    );
    if (jp && (startDate || endDate)) {
      await conn.query("UPDATE jobPosts SET startDate = ?, endDate = ? WHERE id = ?", [
        finalStartDate ?? null,
        finalEndDate ?? null,
        jobId,
      ]);
    }
  });

  return { jobPostId: jobId, isActive, startDate: finalStartDate, endDate: finalEndDate };
}

// ---------------------------------------------------------------------------
// Files on disk
// ---------------------------------------------------------------------------

function isJobOwnedImage(url: unknown): url is string {
  return typeof url === "string" && url.startsWith(JOB_OWNED_IMAGE_URL_PREFIX);
}

function imageUrlToFilePath(url: string): string {
  return path.resolve(DATA_DIR, url.replace(/^\/+/, ""));
}

function cvPathToFilePath(cvPath: string): string {
  return path.resolve(CVS_DIR, path.basename(cvPath));
}

// Delete files. A missing file is fine: deleting twice gives the same result.
async function removeFiles(filePaths: string[]): Promise<void> {
  for (const filePath of filePaths) {
    try {
      await fs.unlink(filePath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        console.log("Could not delete file:", filePath, err);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Job images
// ---------------------------------------------------------------------------

// Adds only the URLs the job does not have yet, so a retried upload does
// not create duplicate rows.
export async function addJobImages(
  id: string | number,
  filePaths: string[]
): Promise<JobDetail | null> {
  const jobId = parseJobId(id);
  if (!(await jobPostExists(jobId))) return null;

  const existing = await rows<ImageDbRow>("SELECT jobPostId, url FROM jobImages WHERE jobPostId = ?", [jobId]);
  const existingUrls = new Set(existing.map((row) => row.url));
  for (const url of cleanImageUrls(filePaths)) {
    if (existingUrls.has(url)) continue;
    await pool.query("INSERT INTO jobImages (jobPostId, url) VALUES (?, ?)", [jobId, url]);
  }
  return getJobById(jobId, true);
}

export async function deleteJobImage(
  id: string | number,
  imagePath: string
): Promise<JobDetail | null> {
  const jobId = parseJobId(id);
  if (!(await jobPostExists(jobId))) return null;

  await pool.query("DELETE FROM jobImages WHERE jobPostId = ? AND url = ?", [jobId, imagePath]);

  // Company gallery images are only referenced here, so keep their files.
  if (isJobOwnedImage(imagePath)) {
    await removeFiles([imageUrlToFilePath(imagePath)]);
  }

  return getJobById(jobId, true);
}

// ---------------------------------------------------------------------------
// Delete / cleanup
// ---------------------------------------------------------------------------

// Delete job posts and the files that belong only to them. Rows go first, so a
// failed file delete never leaves a row that points at a missing file.
// Returns the number of deleted applications.
async function deleteJobPosts(jobIds: number[]): Promise<number> {
  if (jobIds.length === 0) return 0;
  const placeholders = jobIds.map(() => "?").join(", ");

  const [applications, imageRows] = await Promise.all([
    rows<ApplicationDbRow>(
      `SELECT id, cvPath FROM applications WHERE jobPostId IN (${placeholders})`,
      jobIds
    ),
    rows<ImageDbRow>(
      `SELECT jobPostId, url FROM jobImages WHERE jobPostId IN (${placeholders})`,
      jobIds
    ),
  ]);

  // Deleting the post cascades jobStatus, jobImages, jobSalaries,
  // jobLocations, jobEmploymentTypes, jobProperties, jobSkills and applications.
  await pool.query(`DELETE FROM jobPosts WHERE id IN (${placeholders})`, jobIds);

  const cvFiles = applications
    .filter((app) => typeof app.cvPath === "string" && app.cvPath !== "")
    .map((app) => cvPathToFilePath(app.cvPath as string));
  const imageFiles = imageRows
    .filter((image) => isJobOwnedImage(image.url))
    .map((image) => imageUrlToFilePath(image.url));
  await removeFiles([...cvFiles, ...imageFiles]);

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
  const posts = await rows<RowDataPacket & { id: number; endDate: string | null; isActive: number }>(`
    SELECT jp.id, jp.endDate, COALESCE(js.isActive, ${DB_TRUE}) AS isActive
    FROM jobPosts jp
    LEFT JOIN jobStatus js ON js.jobPostId = jp.id
  `);

  const ids = posts
    .filter((jp) => isExpiredAndInactiveOverThreeMonths(jp.endDate, Boolean(jp.isActive)))
    .map((jp) => Number(jp.id));

  await deleteJobPosts(ids);
  return ids.length;
}
