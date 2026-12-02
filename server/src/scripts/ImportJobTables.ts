// scripts/ImportJobTables.ts
// One-time import of job posts and their child tables from models/data/*.json.
// Run from the server folder:  npx tsx src/scripts/ImportJobTables.ts
//
// Run AFTER countries, companies, jobGroups, skillCategories, skillKeys and
// jobSectionTitles are imported. Applications are imported separately.
//
// Orphaned JSON rows (left over from deleted jobs) are skipped. Re-running the
// script replaces the SQL job rows, so it is safe to run more than once.

import type { RowDataPacket } from "mysql2";
import { readTable } from "../infrastructure/jsonDB.js";
import { pool } from "../infrastructure/db.js";

// Rows sent in one INSERT query. Keeps each query small.
const INSERT_BATCH_SIZE = 400;
// jobSkills.importanceLevel values (TINYINT).
const IMPORTANCE_REQUIRED = 1;
const IMPORTANCE_PREFERRED = 2;
// Used when a job has no startDate and no createdAt.
const DEFAULT_START_DATE = "2026-01-01";
// Used when a JSON salary row has no salaryType / currency.
const DEFAULT_SALARY_TYPE = "Negotiable";
const DEFAULT_CURRENCY = "MMK";

interface JobPostJson {
  id: number;
  images?: string[];
  companyId: number;
  location?: string | null;
  countryCode?: string | null;
  jobGroup?: string;
  startDate?: string;
  endDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface ByJobJson {
  jobPostId: number;
  isActive?: boolean;
  salaryMin?: number;
  salaryMax?: number;
  salaryType?: string;
  currency?: string;
  name?: string;
}

interface PropertyJson {
  id: number;
  jobPostId: number;
  jobPropertyKey: string;
  body: string;
}

interface SkillSetJson {
  id: number;
  jobPostId: number;
  skillKeyId: number;
  importanceLevel: string;
}

interface JobLocationJson {
  jobPostId: number;
  locationId: number;
}

function chunks<T>({ items, size = INSERT_BATCH_SIZE }: { items: T[]; size?: number }): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

async function bulkInsert({
  table,
  columns,
  values,
}: {
  table: string;
  columns: string[];
  values: unknown[][];
}): Promise<number> {
  if (values.length === 0) return 0;
  const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES ?`;
  for (const chunk of chunks({ items: values })) {
    await pool.query(sql, [chunk]);
  }
  return values.length;
}

// Date -> "YYYY-MM-DD HH:MM:SS" (UTC), the MySQL DATETIME text format.
function formatMysqlDateTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

function toMysqlDateTime(value: unknown): string {
  if (!value) return formatMysqlDateTime(new Date());
  if (value instanceof Date) return formatMysqlDateTime(value);
  const text = String(value);
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return formatMysqlDateTime(new Date());
  return formatMysqlDateTime(parsed);
}

// Keep only the first row for each key. Later rows with the same key are dropped.
function keepFirstBy<T, K>({ rows, keyOf }: { rows: T[]; keyOf: (row: T) => K }): T[] {
  const seen = new Set<K>();
  return rows.filter((row) => {
    const key = keyOf(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function dedupeByJob(rows: ByJobJson[]): ByJobJson[] {
  return keepFirstBy({ rows, keyOf: (row) => Number(row.jobPostId) });
}

/** "Preferred" -> IMPORTANCE_PREFERRED, anything else -> IMPORTANCE_REQUIRED. */
function importanceToNumber(value: unknown): number {
  return String(value ?? "").trim().toLowerCase() === "preferred"
    ? IMPORTANCE_PREFERRED
    : IMPORTANCE_REQUIRED;
}

async function main(): Promise<void> {
  const [
    postsJson,
    statusJson,
    salaryJson,
    employmentJson,
    propertyJson,
    skillSetJson,
    jobLocationJson,
  ] = await Promise.all([
    readTable<JobPostJson>("jobposts"),
    readTable<ByJobJson>("jobStatus"),
    readTable<ByJobJson>("jobsalaries"),
    readTable<ByJobJson>("jobemploymenttypes"),
    readTable<PropertyJson>("jobproperties"),
    readTable<SkillSetJson>("skillsets"),
    readTable<JobLocationJson>("joblocations"),
  ]);

  const [companyRows, countryRows, groupRows, keyRows, sectionRows] = await Promise.all([
    pool.query<(RowDataPacket & { id: number })[]>("SELECT id FROM companies"),
    pool.query<(RowDataPacket & { id: number; countryCode: string })[]>(
      "SELECT id, countryCode FROM countries"
    ),
    pool.query<(RowDataPacket & { id: number; name: string })[]>("SELECT id, name FROM jobGroups"),
    pool.query<(RowDataPacket & { id: number })[]>("SELECT id FROM skillKeys"),
    pool.query<(RowDataPacket & { id: number; name: string })[]>("SELECT id, name FROM jobSectionTitles"),
  ]);

  const companyIds = new Set(companyRows[0].map((r) => Number(r.id)));
  const countryIdByCode = new Map(
    countryRows[0].map((r) => [String(r.countryCode).trim().toUpperCase(), Number(r.id)])
  );
  const keyIds = new Set(keyRows[0].map((r) => Number(r.id)));
  const sectionIdByName = new Map(
    sectionRows[0].map((r) => [String(r.name).trim().toLowerCase(), Number(r.id)])
  );

  // Create any job group referenced by the JSON posts but missing in SQL.
  const referencedGroups = new Set(
    postsJson.map((p) => String(p.jobGroup ?? "").trim()).filter(Boolean)
  );
  for (const name of referencedGroups) {
    if (!groupRows[0].some((g) => g.name.trim().toLowerCase() === name.toLowerCase())) {
      console.warn(`Job group "${name}" was missing in SQL; creating it.`);
      await pool.query("INSERT IGNORE INTO jobGroups (name) VALUES (?)", [name]);
    }
  }
  const refreshedGroups = await pool.query<(RowDataPacket & { id: number; name: string })[]>(
    "SELECT id, name FROM jobGroups"
  );
  const groupByName = new Map<string, number>();
  for (const g of refreshedGroups[0]) groupByName.set(g.name.trim().toLowerCase(), Number(g.id));

  // employmentTypes is the one ENUM replaced by a lookup table. Seed it from
  // the distinct names in the legacy JSON before wiring the FK rows.
  const employmentNames = Array.from(
    new Set(employmentJson.map((r) => String(r.name ?? "").trim()).filter(Boolean))
  ).sort();
  for (const name of employmentNames) {
    await pool.query("INSERT IGNORE INTO employmentTypes (name) VALUES (?)", [name]);
  }
  const employmentTypeRows = await pool.query<
    (RowDataPacket & { id: number; name: string })[]
  >("SELECT id, name FROM employmentTypes");
  const typeIdByName = new Map(
    employmentTypeRows[0].map((r) => [r.name.trim().toLowerCase(), Number(r.id)])
  );

  const validPosts = postsJson.filter((p) => companyIds.has(Number(p.companyId)));
  const validPostIds = new Set(validPosts.map((p) => Number(p.id)));

  const postValues: unknown[][] = [];
  const imageValues: unknown[][] = [];
  for (const p of validPosts) {
    const groupId = groupByName.get(String(p.jobGroup ?? "").trim().toLowerCase());
    if (!groupId) {
      console.warn(`Skipping job ${p.id}: unknown job group "${p.jobGroup}".`);
      continue;
    }
    const countryCode = p.countryCode ? String(p.countryCode).trim().toUpperCase() : null;
    const countryId = countryCode ? countryIdByCode.get(countryCode) ?? null : null;
    if (countryCode && countryId === null) {
      console.warn(`Job ${p.id}: country code "${countryCode}" is missing in countries; using NULL.`);
    }
    const start = p.startDate || p.createdAt?.slice(0, 10) || DEFAULT_START_DATE;
    const end = p.endDate || start;

    postValues.push([
      Number(p.id),
      groupId,
      Number(p.companyId),
      countryId,
      p.location ?? null,
      start,
      end >= start ? end : start,
      toMysqlDateTime(p.createdAt),
    ]);

    for (const url of p.images ?? []) {
      if (typeof url === "string" && url.trim()) {
        imageValues.push([Number(p.id), url]);
      }
    }
  }

  const valid = (jobPostId: number) => validPostIds.has(Number(jobPostId));

  const statusValues = dedupeByJob(statusJson.filter((r) => valid(r.jobPostId)))
    .filter((r) => Number(r.jobPostId) > 0)
    .map((r) => [Number(r.jobPostId), r.isActive ? 1 : 0]);

  const salaryValues = dedupeByJob(salaryJson.filter((r) => valid(r.jobPostId))).map((r) => [
    Number(r.jobPostId),
    r.salaryMin ?? 0,
    r.salaryMax ?? 0,
    String(r.salaryType ?? DEFAULT_SALARY_TYPE),
    r.currency ?? DEFAULT_CURRENCY,
  ]);

  const employmentValues = dedupeByJob(employmentJson.filter((r) => valid(r.jobPostId)))
    .map((r) => [Number(r.jobPostId), typeIdByName.get(String(r.name ?? "").trim().toLowerCase())])
    .filter((r) => r[1] !== undefined);

  // The JSON data contains a duplicated jobProperties.id (164). Keep the first
  // occurrence and give any later duplicate a fresh id. sectionTitleId is only
  // filled when the free-text key exactly matches a preset section title.
  const usedPropertyIds = new Set<number>();
  let nextPropertyId = propertyJson.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1;
  const propertyValues = propertyJson
    .filter((r) => valid(r.jobPostId))
    .map((r) => {
      let id = Number(r.id);
      if (!Number.isInteger(id) || id <= 0 || usedPropertyIds.has(id)) {
        console.warn(`jobProperties id ${r.id} is duplicated/invalid; using ${nextPropertyId}.`);
        id = nextPropertyId++;
      }
      usedPropertyIds.add(id);
      const key = String(r.jobPropertyKey ?? "");
      return [
        id,
        Number(r.jobPostId),
        sectionIdByName.get(key.trim().toLowerCase()) ?? null,
        key,
        r.body ?? "",
      ];
    });

  const skillValues = keepFirstBy({
    rows: skillSetJson.filter(
      (r) =>
        valid(r.jobPostId) &&
        keyIds.has(Number(r.skillKeyId)) &&
        String(r.importanceLevel ?? "").trim() !== ""
    ),
    keyOf: (r) => `${r.jobPostId}:${r.skillKeyId}`,
  }).map((r) => [
    Number(r.jobPostId),
    Number(r.skillKeyId),
    importanceToNumber(r.importanceLevel),
  ]);

  // jobLocations links a job to the company branches imported in group 1.
  const locationRows = await pool.query<(RowDataPacket & { id: number })[]>("SELECT id FROM locations");
  const locationIds = new Set(locationRows[0].map((r) => Number(r.id)));
  const jobLocationValues = keepFirstBy({
    rows: jobLocationJson.filter((r) => valid(r.jobPostId) && locationIds.has(Number(r.locationId))),
    keyOf: (r) => `${r.jobPostId}:${r.locationId}`,
  }).map((r) => [Number(r.jobPostId), Number(r.locationId)]);

  // Deleting posts cascades every child table, so this makes the import idempotent.
  await pool.query("DELETE FROM jobPosts");

  const importedPosts = await bulkInsert({
    table: "jobPosts",
    columns: ["id", "jobGroupId", "companyId", "countryId", "location", "startDate", "endDate", "createdAt"],
    values: postValues,
  });
  const importedImages = await bulkInsert({
    table: "jobImages",
    columns: ["jobPostId", "url"],
    values: imageValues,
  });
  const importedStatuses = await bulkInsert({
    table: "jobStatus",
    columns: ["jobPostId", "isActive"],
    values: statusValues,
  });
  const importedSalaries = await bulkInsert({
    table: "jobSalaries",
    columns: ["jobPostId", "salaryMin", "salaryMax", "salaryType", "currency"],
    values: salaryValues,
  });
  const importedEmployment = await bulkInsert({
    table: "jobEmploymentTypes",
    columns: ["jobPostId", "employmentTypeId"],
    values: employmentValues,
  });
  const importedProperties = await bulkInsert({
    table: "jobProperties",
    columns: ["id", "jobPostId", "sectionTitleId", "jobPropertyKey", "body"],
    values: propertyValues,
  });
  const importedSkills = await bulkInsert({
    table: "jobSkills",
    columns: ["jobPostId", "skillKeyId", "importanceLevel"],
    values: skillValues,
  });
  const importedJobLocations = await bulkInsert({
    table: "jobLocations",
    columns: ["jobPostId", "locationId"],
    values: jobLocationValues,
  });

  console.log("Job tables imported:");
  console.log(`  jobPosts            : ${importedPosts}`);
  console.log(`  jobImages           : ${importedImages}`);
  console.log(`  jobStatus           : ${importedStatuses}`);
  console.log(`  jobSalaries         : ${importedSalaries}`);
  console.log(`  employmentTypes     : ${employmentNames.length}`);
  console.log(`  jobEmploymentTypes  : ${importedEmployment}`);
  console.log(`  jobProperties       : ${importedProperties}`);
  console.log(`  jobSkills           : ${importedSkills}`);
  console.log(`  jobLocations        : ${importedJobLocations}`);
  console.log(
    `  skipped orphan rows : ${
      statusJson.length +
      salaryJson.length +
      employmentJson.length +
      propertyJson.length +
      skillSetJson.length +
      jobLocationJson.length -
      (statusValues.length +
        salaryValues.length +
        employmentValues.length +
        propertyValues.length +
        skillValues.length +
        jobLocationValues.length)
    }`
  );

  await pool.end();
}

main().catch((error: unknown) => {
  console.error("Import failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
