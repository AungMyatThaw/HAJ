// scripts/ImportJobTables.ts
// One-time import of job posts and their child tables from models/data/*.json.
// Run from the server folder:  npx tsx src/scripts/ImportJobTables.ts
//
// Run AFTER the countries, companies, jobGroups, skillCategories and skillKeys
// imports. Applications are imported separately by ImportApplications.ts.
//
// Orphaned JSON rows (left over from deleted jobs) are skipped. Re-running the
// script replaces the SQL job rows, so it is safe to run more than once.

import type { RowDataPacket } from "mysql2";
import { readTable } from "../utils/jsonDB.js";
import { pool } from "../utils/db.js";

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

function chunks<T>(items: T[], size = 400): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

async function bulkInsert(table: string, columns: string[], values: unknown[][]): Promise<number> {
  if (values.length === 0) return 0;
  const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES ?`;
  for (const chunk of chunks(values)) {
    await pool.query(sql, [chunk]);
  }
  return values.length;
}

function toMysqlDateTime(value: unknown): string {
  if (!value) return new Date().toISOString().slice(0, 19).replace("T", " ");
  if (value instanceof Date) return value.toISOString().slice(0, 19).replace("T", " ");
  const text = String(value);
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 19).replace("T", " ");
  return parsed.toISOString().slice(0, 19).replace("T", " ");
}

function dedupeByJob(rows: ByJobJson[]): ByJobJson[] {
  const seen = new Set<number>();
  return rows.filter((row) => {
    const id = Number(row.jobPostId);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

async function main(): Promise<void> {
  const [postsJson, statusJson, salaryJson, employmentJson, propertyJson, skillSetJson] =
    await Promise.all([
      readTable<JobPostJson>("jobposts"),
      readTable<ByJobJson>("jobStatus"),
      readTable<ByJobJson>("jobsalaries"),
      readTable<ByJobJson>("jobemploymenttypes"),
      readTable<PropertyJson>("jobproperties"),
      readTable<SkillSetJson>("skillsets"),
    ]);

  const [companyRows, countryRows, groupRows, keyRows] = await Promise.all([
    pool.query<(RowDataPacket & { id: number })[]>("SELECT id FROM companies"),
    pool.query<(RowDataPacket & { code: string })[]>("SELECT code FROM countries"),
    pool.query<(RowDataPacket & { id: number; name: string })[]>("SELECT id, name FROM jobGroups"),
    pool.query<(RowDataPacket & { id: number })[]>("SELECT id FROM skillKeys"),
  ]);

  const companyIds = new Set(companyRows[0].map((r) => Number(r.id)));
  const countryCodes = new Set(countryRows[0].map((r) => String(r.code)));
  const keyIds = new Set(keyRows[0].map((r) => Number(r.id)));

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
    if (countryCode && !countryCodes.has(countryCode)) {
      console.warn(`Job ${p.id}: country code "${countryCode}" is missing in countries; using NULL.`);
    }
    const start = p.startDate || p.createdAt?.slice(0, 10) || "2026-01-01";
    const end = p.endDate || start;

    postValues.push([
      Number(p.id),
      groupId,
      Number(p.companyId),
      p.location ?? null,
      start,
      end >= start ? end : start,
      toMysqlDateTime(p.createdAt),
      countryCode && countryCodes.has(countryCode) ? countryCode : null,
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
    String(r.salaryType ?? "Negotiable"),
    r.currency ?? "MMK",
  ]);

  const employmentValues = dedupeByJob(employmentJson.filter((r) => valid(r.jobPostId))).map((r) => [
    Number(r.jobPostId),
    String(r.name ?? ""),
  ]);

  // The JSON data contains a duplicated jobProperties.id (164). Keep the first
  // occurrence and give any later duplicate a fresh id.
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
      return [id, Number(r.jobPostId), String(r.jobPropertyKey ?? ""), r.body ?? ""];
    });

  const seenPairs = new Set<string>();
  const skillSetValues = skillSetJson
    .filter(
      (r) =>
        valid(r.jobPostId) &&
        keyIds.has(Number(r.skillKeyId)) &&
        String(r.importanceLevel ?? "").trim() !== ""
    )
    .filter((r) => {
      const key = `${r.jobPostId}:${r.skillKeyId}`;
      if (seenPairs.has(key)) return false;
      seenPairs.add(key);
      return true;
    })
    .map((r) => [
      Number(r.id),
      Number(r.jobPostId),
      Number(r.skillKeyId),
      String(r.importanceLevel).trim().toLowerCase() === "preferred" ? "preferred" : "required",
    ]);

  // Deleting posts cascades every child table, so this makes the import idempotent.
  await pool.query("DELETE FROM jobPosts");

  const importedPosts = await bulkInsert(
    "jobPosts",
    ["id", "jobGroupId", "companyId", "location", "startDate", "endDate", "createdAt", "countryCode"],
    postValues
  );
  const importedImages = await bulkInsert("jobImages", ["jobPostId", "url"], imageValues);
  const importedStatuses = await bulkInsert("jobStatus", ["jobPostId", "isActive"], statusValues);
  const importedSalaries = await bulkInsert(
    "jobSalaries",
    ["jobPostId", "salaryMin", "salaryMax", "salaryType", "currency"],
    salaryValues
  );
  const importedEmployment = await bulkInsert(
    "jobEmploymentTypes",
    ["jobPostId", "name"],
    employmentValues
  );
  const importedProperties = await bulkInsert(
    "jobProperties",
    ["id", "jobPostId", "jobPropertyKey", "body"],
    propertyValues
  );
  const importedSkillSets = await bulkInsert(
    "skillSets",
    ["id", "jobPostId", "skillKeyId", "importanceLevel"],
    skillSetValues
  );

  console.log("Job tables imported:");
  console.log(`  jobPosts            : ${importedPosts}`);
  console.log(`  jobImages           : ${importedImages}`);
  console.log(`  jobStatus           : ${importedStatuses}`);
  console.log(`  jobSalaries         : ${importedSalaries}`);
  console.log(`  jobEmploymentTypes  : ${importedEmployment}`);
  console.log(`  jobProperties       : ${importedProperties}`);
  console.log(`  skillSets           : ${importedSkillSets}`);
  console.log(
    `  skipped orphan rows : ${
      statusJson.length +
      salaryJson.length +
      employmentJson.length +
      propertyJson.length +
      skillSetJson.length -
      (statusValues.length + salaryValues.length + employmentValues.length + propertyValues.length + skillSetValues.length)
    }`
  );

  await pool.end();
}

main().catch((error: unknown) => {
  console.error("Import failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
