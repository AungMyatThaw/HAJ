// Pure rules for job posts. No database, no files, no HTTP.

import { InvalidInputError } from "./errors.js";
import type { SkillKeyRow, SkillSetRow, SkillCategoryRow } from "./job.js";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// Only files under this URL prefix belong to a job post. Other image URLs
// (for example "/uploads/companies/...") are references to the company
// gallery and must never be deleted together with a job.
export const JOB_OWNED_IMAGE_URL_PREFIX = "/uploads/jobs/";

// jobSkills.importanceLevel values.
export const IMPORTANCE_LEVEL_REQUIRED = 1;
export const IMPORTANCE_LEVEL_PREFERRED = 2;

// jobProperties keys that are stored as their own fields in the API.
export const PROPERTY_KEY_TITLE = "title";
export const PROPERTY_KEY_DESCRIPTION = "description";
export const PROPERTY_KEY_REQUIREMENT = "Requirement";

// An inactive job is deleted when its end date is this long in the past.
const INACTIVE_JOB_RETENTION_MONTHS = 3;
const INACTIVE_JOB_RETENTION_DAYS = 90;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Width of the month and day parts in "YYYY-MM-DD".
const DATE_PART_WIDTH = 2;
// Date.getMonth() starts at 0; people count months from 1.
const MONTH_OFFSET = 1;

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

// MySQL DATETIME comes back as "YYYY-MM-DD HH:mm:ss" (dateStrings: true).
// Convert to an ISO string so the client keeps seeing the same shape.
export function toIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) {
    return `${text.replace(" ", "T")}Z`;
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

export function assertDateOrder({
  startDate,
  endDate,
}: {
  startDate: string | null | undefined;
  endDate: string | null | undefined;
}): void {
  if (startDate && endDate && endDate < startDate) {
    throw new InvalidInputError(`End date cannot be earlier than start date (${startDate}).`);
  }
}

// Today's local date as "YYYY-MM-DD".
function todayText(): string {
  const today = new Date();
  const month = String(today.getMonth() + MONTH_OFFSET).padStart(DATE_PART_WIDTH, "0");
  const day = String(today.getDate()).padStart(DATE_PART_WIDTH, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

// A new end date must be today or later.
export function assertEndDateNotPast(endDate: string | null | undefined): void {
  if (endDate && endDate < todayText()) {
    throw new InvalidInputError("End date cannot be earlier than today.");
  }
}

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

// Returns true if the given date string (YYYY-MM-DD or ISO) is in the past.
export function isDateExpired(dateStr: string | undefined | null): boolean {
  if (!dateStr) return false;
  const end = new Date(dateStr);
  if (Number.isNaN(end.getTime())) return false;
  return startOfDay(end) < startOfDay(new Date());
}

// Returns true if the job is expired and inactive for more than three months.
export function isExpiredAndInactiveOverThreeMonths({
  endDateStr,
  isActive,
}: {
  endDateStr: string | undefined | null;
  isActive: boolean;
}): boolean {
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

// ---------------------------------------------------------------------------
// Status and visibility
// ---------------------------------------------------------------------------

// A job with no jobStatus row counts as active.
export function isManuallyActive(status: { isActive: number | boolean } | undefined): boolean {
  return status ? Boolean(status.isActive) : true;
}

export function filterByAssignedGroups<T extends { jobGroup: string | null }>({
  posts,
  assignedGroups,
}: {
  posts: T[];
  assignedGroups?: string[];
}): T[] {
  if (!assignedGroups || assignedGroups.length === 0) return posts;
  return posts.filter((jp) => !!jp.jobGroup && assignedGroups.includes(jp.jobGroup));
}

// ---------------------------------------------------------------------------
// Property keys
// ---------------------------------------------------------------------------

// "Requirements:" → "requirements"
export function normalizePropertyKey(key?: string): string {
  return (key ?? "").trim().toLowerCase().replace(/:$/, "");
}

export function isRequirementKey(key?: string): boolean {
  const normalized = normalizePropertyKey(key);
  return normalized === "requirement" || normalized === "requirements";
}

export function isTitleKey(key?: string): boolean {
  return normalizePropertyKey(key) === PROPERTY_KEY_TITLE;
}

export function isDescriptionKey(key?: string): boolean {
  return normalizePropertyKey(key) === PROPERTY_KEY_DESCRIPTION;
}

// Any section other than title / description / requirements.
export function isCustomSectionKey(key?: string): boolean {
  return !isTitleKey(key) && !isDescriptionKey(key) && !isRequirementKey(key);
}

// True when two property keys are the same kind (title, description, requirement, or same name).
export function isSamePropertyKind({ key, other }: { key: string; other: string }): boolean {
  if (isRequirementKey(key)) return isRequirementKey(other);
  if (isDescriptionKey(key)) return isDescriptionKey(other);
  if (isTitleKey(key)) return isTitleKey(other);
  return normalizePropertyKey(other) === normalizePropertyKey(key);
}

// ---------------------------------------------------------------------------
// Images and locations
// ---------------------------------------------------------------------------

export function cleanImageUrls(urls: unknown[] | undefined): string[] {
  const valid = (urls ?? []).filter((url): url is string => typeof url === "string" && url.trim() !== "");
  return Array.from(new Set(valid));
}

export function isJobOwnedImage(url: unknown): url is string {
  return typeof url === "string" && url.startsWith(JOB_OWNED_IMAGE_URL_PREFIX);
}

// Minimal shape needed when matching a job to one of the company's branches.
export type JobLocationCandidate = {
  id: number;
  companyId: number;
  title?: string | null;
  address?: string | null;
};

// Match a job's location text to one of the company's branch rows. Only the
// locations.address column is used now (it holds the single branch text).
export function findMatchingLocationRow({
  locations,
  companyId,
  locationText,
}: {
  locations: JobLocationCandidate[];
  companyId: number;
  locationText: string | null | undefined;
}): JobLocationCandidate | undefined {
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

// ---------------------------------------------------------------------------
// Skills
// ---------------------------------------------------------------------------

// jobSkills stores IMPORTANCE_LEVEL_REQUIRED / IMPORTANCE_LEVEL_PREFERRED.
// Accept already-labelled values too so callers can keep using the public
// "Required"/"Preferred" API.
export function toImportanceLabel(value: unknown): "Required" | "Preferred" {
  const normalized = String(value ?? "").trim().toLowerCase();
  return normalized === "preferred" || normalized === String(IMPORTANCE_LEVEL_PREFERRED)
    ? "Preferred"
    : "Required";
}

export function toImportanceDbValue(value: unknown): number {
  return String(value ?? "").trim().toLowerCase() === "preferred"
    ? IMPORTANCE_LEVEL_PREFERRED
    : IMPORTANCE_LEVEL_REQUIRED;
}

// Skill rows for one job. skillcategories is needed only by some helpers.
export type JobSkillLookup = {
  jobPostId: number;
  skillsets: SkillSetRow[];
  skillkeys: SkillKeyRow[];
  skillcategories?: SkillCategoryRow[];
};

// Resolve the unique skill category names used by a given job.
export function getSkillCategoriesForJob({
  jobPostId,
  skillsets,
  skillkeys,
  skillcategories = [],
}: JobSkillLookup): string[] {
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
export function getSkillsForJob({ jobPostId, skillsets, skillkeys }: JobSkillLookup): string[] {
  const skillNames = new Set<string>();
  for (const ss of skillsets) {
    if (Number(ss.jobPostId) !== jobPostId) continue;
    const key = skillkeys.find((k) => Number(k.id) === Number(ss.skillKeyId));
    if (key) skillNames.add(key.name);
  }
  return Array.from(skillNames);
}

// Raw (skillCategoryId, skillKeyId, importanceLevel) rows for the edit UI.
export function getRawSkillSetsForJob({ jobPostId, skillsets, skillkeys }: JobSkillLookup): { skillCategoryId: number; skillKeyId: number; importanceLevel: string }[] {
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
export function getSkillsByCategoryForJob({
  jobPostId,
  skillsets,
  skillkeys,
  skillcategories = [],
}: JobSkillLookup): { category: string; required: string[]; preferred: string[] }[] {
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
