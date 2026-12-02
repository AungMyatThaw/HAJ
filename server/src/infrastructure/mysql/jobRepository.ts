// MySQL version of the JobRepository port: job posts and their child tables.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { Pool, PoolConnection } from "mysql2/promise";
import { pool } from "../db.js";
import type { CompanyRow } from "../../domain/job.js";
import {
  isCustomSectionKey,
  isSamePropertyKind,
  PROPERTY_KEY_DESCRIPTION,
  PROPERTY_KEY_REQUIREMENT,
  PROPERTY_KEY_TITLE,
  toImportanceDbValue,
  toIso,
} from "../../domain/jobRules.js";
import type {
  ApplicantCountRecord,
  ApplicationFileRecord,
  CountryJobCountRecord,
  CountryRecord,
  CustomSectionInput,
  EmploymentRecord,
  ImageRecord,
  JobChanges,
  JobGroup,
  JobPostOrder,
  JobPostRecord,
  JobRepository,
  JobRetentionRecord,
  PropertyRecord,
  SalaryInput,
  SalaryRecord,
  SkillInput,
  StatusRecord,
} from "../../domain/ports/jobRepository.js";

// TINYINT(1) values for boolean columns.
const DB_TRUE = 1;
const DB_FALSE = 0;

// Length of "YYYY-MM-DDTHH:mm:ss".
const DATETIME_TEXT_LENGTH = 19;

// ---------------------------------------------------------------------------
// Small DB helpers
// ---------------------------------------------------------------------------

// Either the shared pool or one connection inside a transaction.
type Db = Pool | PoolConnection;

// pool.query returns [rows, fields]; we only need rows.
async function rows<T>({
  sql,
  params = [],
  db = pool,
}: {
  sql: string;
  params?: unknown[];
  db?: Db;
}): Promise<T[]> {
  const [result] = await db.query<(T & RowDataPacket)[]>(sql, params);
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

function toMysqlDateTime(value: unknown): string {
  return toIso(value).slice(0, DATETIME_TEXT_LENGTH).replace("T", " ");
}

// ---------------------------------------------------------------------------
// Job post queries
// ---------------------------------------------------------------------------

const JOB_POST_SELECT = `
  SELECT jp.id, jp.companyId, jp.jobGroupId, jg.name AS jobGroup,
         jp.location, c.countryCode AS countryCode, c.name AS countryName,
         jp.startDate, jp.endDate, jp.createdAt
  FROM jobPosts jp
  JOIN jobGroups jg ON jg.id = jp.jobGroupId
  LEFT JOIN countries c ON c.id = jp.countryId`;

const ORDER_BY_SQL: Record<JobPostOrder, string> = {
  newest: "jp.startDate DESC, jp.createdAt DESC, jp.id DESC",
  id: "jp.id",
};

// Job post query, optionally limited to one company.
function buildJobPostQuery({
  companyId,
  order,
}: {
  companyId: number | undefined;
  order: JobPostOrder;
}): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  let sql = JOB_POST_SELECT;
  if (companyId !== undefined) {
    sql += " WHERE jp.companyId = ?";
    params.push(companyId);
  }
  sql += ` ORDER BY ${ORDER_BY_SQL[order]}`;
  return { sql, params };
}

// ---------------------------------------------------------------------------
// Child table writers (used inside a transaction)
// Each one writes one table. "replace" / "save" writers are safe to repeat:
// running them twice with the same input gives the same rows.
// ---------------------------------------------------------------------------

// Every job child-table writer gets the transaction connection and the job id.
type JobWrite = { conn: PoolConnection; jobId: number };

// Resolve an employment type name to its lookup id, creating the name on demand.
// Safe to repeat: INSERT IGNORE does nothing when the name already exists.
async function resolveEmploymentTypeId({
  name,
  db = pool,
}: {
  name: string | null | undefined;
  db?: Db;
}): Promise<number> {
  const typeName = (name ?? "").trim();
  await db.query("INSERT IGNORE INTO employmentTypes (name) VALUES (?)", [typeName]);
  const found = await rows<{ id: number }>({
    sql: "SELECT id FROM employmentTypes WHERE name = ? LIMIT 1",
    params: [typeName],
    db,
  });
  if (found.length === 0) {
    throw new Error(`Employment type "${typeName}" could not be saved.`);
  }
  return Number(found[0].id);
}

// jobPropertyKey stays the source of truth; sectionTitleId is filled only for
// an exact (case-insensitive) preset section title name.
async function resolveSectionTitleId({
  jobPropertyKey,
  db = pool,
}: {
  jobPropertyKey: string;
  db?: Db;
}): Promise<number | null> {
  const match = await rows<{ id: number }>({
    sql: "SELECT id FROM jobSectionTitles WHERE LOWER(name) = LOWER(?) LIMIT 1",
    params: [jobPropertyKey],
    db,
  });
  return match.length > 0 ? Number(match[0].id) : null;
}

async function replaceJobLocation({
  conn,
  jobId,
  locationId,
}: JobWrite & { locationId: number | null }): Promise<void> {
  await conn.query("DELETE FROM jobLocations WHERE jobPostId = ?", [jobId]);
  if (locationId !== null) {
    await conn.query("INSERT INTO jobLocations (jobPostId, locationId) VALUES (?, ?)", [jobId, locationId]);
  }
}

// jobSalaries.jobPostId is unique per job, so this is an upsert.
async function saveJobSalary({ conn, jobId, salary }: JobWrite & { salary: SalaryInput }): Promise<void> {
  await conn.query(
    `INSERT INTO jobSalaries (jobPostId, salaryMin, salaryMax, salaryType, currency) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE salaryMin = VALUES(salaryMin), salaryMax = VALUES(salaryMax),
                             salaryType = VALUES(salaryType), currency = VALUES(currency)`,
    [jobId, salary.salaryMin, salary.salaryMax, salary.salaryType, salary.currency]
  );
}

async function saveJobEmploymentType({
  conn,
  jobId,
  typeName,
}: JobWrite & { typeName: string | null | undefined }): Promise<void> {
  const employmentTypeId = await resolveEmploymentTypeId({ name: typeName, db: conn });
  await conn.query("DELETE FROM jobEmploymentTypes WHERE jobPostId = ?", [jobId]);
  await conn.query("INSERT INTO jobEmploymentTypes (jobPostId, employmentTypeId) VALUES (?, ?)", [
    jobId,
    employmentTypeId,
  ]);
}

// `urls` must already be cleaned (see cleanImageUrls in domain/jobRules.ts).
async function replaceJobImages({ conn, jobId, urls }: JobWrite & { urls: string[] }): Promise<void> {
  await conn.query("DELETE FROM jobImages WHERE jobPostId = ?", [jobId]);
  for (const url of urls) {
    await conn.query("INSERT INTO jobImages (jobPostId, url) VALUES (?, ?)", [jobId, url]);
  }
}

async function replaceJobSkills({ conn, jobId, skills }: JobWrite & { skills: SkillInput[] }): Promise<void> {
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

async function insertJobProperty({
  conn,
  jobId,
  key,
  body,
  id,
}: JobWrite & { key: string; body: string; id?: number }): Promise<void> {
  const sectionTitleId = await resolveSectionTitleId({ jobPropertyKey: key, db: conn });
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
async function upsertFixedProperty({
  conn,
  jobId,
  key,
  body,
}: JobWrite & { key: string; body: string }): Promise<void> {
  const existing = await rows<PropertyRecord>({
    sql: "SELECT id, jobPropertyKey FROM jobProperties WHERE jobPostId = ?",
    params: [jobId],
    db: conn,
  });
  const matches = existing.filter((p) => isSamePropertyKind({ key, other: p.jobPropertyKey }));

  if (matches.length === 0) {
    await insertJobProperty({ conn, jobId, key, body });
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
async function replaceCustomSections({
  conn,
  jobId,
  sections,
}: JobWrite & { sections: CustomSectionInput[] }): Promise<void> {
  const existing = await rows<PropertyRecord>({
    sql: "SELECT id, jobPropertyKey FROM jobProperties WHERE jobPostId = ?",
    params: [jobId],
    db: conn,
  });
  const oldSections = existing.filter((p) => isCustomSectionKey(p.jobPropertyKey));
  const reusableIds = new Set(oldSections.map((p) => Number(p.id)));
  for (const p of oldSections) await conn.query("DELETE FROM jobProperties WHERE id = ?", [p.id]);

  for (const section of sections) {
    const incomingId = Number(section.id);
    const keepId = Number.isInteger(incomingId) && incomingId > 0 && reusableIds.has(incomingId);
    await insertJobProperty({
      conn,
      jobId,
      key: section.jobPropertyKey,
      body: section.body,
      id: keepId ? incomingId : undefined,
    });
    if (keepId) reusableIds.delete(incomingId); // the same id cannot be used twice
  }
}

// Build "SET location = ?, ..." for the columns on jobPosts itself.
function buildJobPostUpdate(changes: JobChanges): { updates: string[]; params: unknown[] } {
  const updates: string[] = [];
  const params: unknown[] = [];
  if (changes.location !== undefined) {
    updates.push("location = ?");
    params.push(changes.location);
  }
  if (changes.countryId !== undefined) {
    updates.push("countryId = ?");
    params.push(changes.countryId);
  }
  if (changes.startDate !== undefined) {
    updates.push("startDate = ?");
    params.push(changes.startDate);
  }
  if (changes.endDate !== undefined) {
    updates.push("endDate = ?");
    params.push(changes.endDate);
  }
  return { updates, params };
}

// "WHERE jobPostId = ?" only when one job is asked for.
function forOneJob({ sql, jobPostId, where }: { sql: string; jobPostId?: number; where: string }): {
  sql: string;
  params: unknown[];
} {
  return jobPostId === undefined ? { sql, params: [] } : { sql: `${sql} ${where}`, params: [jobPostId] };
}

// ---------------------------------------------------------------------------
// The repository
// ---------------------------------------------------------------------------

export const mysqlJobRepository: JobRepository = {
  async listJobPosts({ companyId, order }) {
    const { sql, params } = buildJobPostQuery({ companyId, order });
    return rows<JobPostRecord>({ sql, params });
  },

  async findJobPost({ jobId }) {
    const found = await rows<JobPostRecord>({ sql: `${JOB_POST_SELECT} WHERE jp.id = ?`, params: [jobId] });
    return found[0];
  },

  async jobPostExists({ jobId }) {
    const found = await rows<{ id: number }>({
      sql: "SELECT id FROM jobPosts WHERE id = ?",
      params: [jobId],
    });
    return found.length > 0;
  },

  async listJobRetention() {
    return rows<JobRetentionRecord>({
      sql: `
      SELECT jp.id, jp.endDate, COALESCE(js.isActive, ${DB_TRUE}) AS isActive
      FROM jobPosts jp
      LEFT JOIN jobStatus js ON js.jobPostId = jp.id
    `,
    });
  },

  // Companies are in SQL; job reads only need these core fields for joins.
  async listCompaniesForJobs(): Promise<CompanyRow[]> {
    const result = await rows<{
      id: number;
      name: string;
      prefix: string | null;
      logo: string | null;
      companyPhone: string | null;
    }>({
      sql: "SELECT id, name, prefix, logo, companyPhone FROM companies ORDER BY id",
    });

    return result.map((row) => ({
      id: Number(row.id),
      name: row.name,
      prefix: row.prefix ?? "",
      logo: row.logo ?? undefined,
      companyPhone: row.companyPhone ?? undefined,
      images: [],
    }));
  },

  // countries.countryCode is the ISO code column.
  async listCountries(): Promise<CountryRecord[]> {
    const result = await rows<{ id: number; countryCode: string; name: string }>({
      sql: "SELECT id, countryCode, name FROM countries ORDER BY name",
    });
    return result.map((r) => ({
      id: Number(r.id),
      countryCode: r.countryCode,
      name: r.name,
    }));
  },

  // LEFT JOIN keeps countries that have zero jobs.
  async listCountryJobCounts() {
    return rows<CountryJobCountRecord>({
      sql: `SELECT c.countryCode AS code, c.name, COUNT(j.id) AS jobCount
       FROM countries c
       LEFT JOIN jobPosts j ON j.countryId = c.id
      GROUP BY c.id, c.countryCode, c.name
      ORDER BY c.name`,
    });
  },

  // In id order (the same order the old jobgroups.json had).
  async listJobGroups() {
    return rows<JobGroup>({ sql: "SELECT id, name FROM jobGroups ORDER BY id" });
  },

  async listJobSectionTitleNames() {
    const result = await rows<{ name: string }>({ sql: "SELECT name FROM jobSectionTitles ORDER BY id" });
    return result.map((row) => row.name);
  },

  async listSalaries({ jobPostId }) {
    const { sql, params } = forOneJob({
      sql: "SELECT jobPostId, salaryMin, salaryMax, salaryType, currency FROM jobSalaries",
      jobPostId,
      where: "WHERE jobPostId = ?",
    });
    return rows<SalaryRecord>({ sql, params });
  },

  async listProperties({ jobPostId }) {
    const sql = jobPostId === undefined
      ? "SELECT id, jobPostId, jobPropertyKey, body FROM jobProperties ORDER BY id"
      : "SELECT id, jobPostId, jobPropertyKey, body FROM jobProperties WHERE jobPostId = ? ORDER BY id";
    return rows<PropertyRecord>({ sql, params: jobPostId === undefined ? [] : [jobPostId] });
  },

  async listEmploymentTypes({ jobPostId }) {
    const { sql, params } = forOneJob({
      sql: `SELECT jet.jobPostId, e.name
         FROM jobEmploymentTypes jet
         JOIN employmentTypes e ON e.id = jet.employmentTypeId`,
      jobPostId,
      where: "WHERE jet.jobPostId = ?",
    });
    return rows<EmploymentRecord>({ sql, params });
  },

  async listStatuses({ jobPostId }) {
    const { sql, params } = forOneJob({
      sql: "SELECT jobPostId, isActive FROM jobStatus",
      jobPostId,
      where: "WHERE jobPostId = ?",
    });
    return rows<StatusRecord>({ sql, params });
  },

  async listImages() {
    return rows<ImageRecord>({ sql: "SELECT jobPostId, url FROM jobImages ORDER BY id" });
  },

  async listImagesForJob({ jobId }) {
    return rows<ImageRecord>({
      sql: "SELECT jobPostId, url FROM jobImages WHERE jobPostId = ?",
      params: [jobId],
    });
  },

  async countApplicantsByJob() {
    return rows<ApplicantCountRecord>({
      sql: "SELECT jobPostId, COUNT(*) AS n FROM applications GROUP BY jobPostId",
    });
  },

  async createJob({ job }) {
    return withTransaction(async (conn) => {
      const [insertResult] = await conn.query<ResultSetHeader>(
        `INSERT INTO jobPosts
           (jobGroupId, companyId, location, startDate, endDate, countryId, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          job.jobGroupId,
          job.companyId,
          job.locationText,
          job.startDate,
          job.endDate,
          job.countryId,
          toMysqlDateTime(new Date().toISOString()),
        ]
      );
      const jobId = Number(insertResult.insertId);

      await replaceJobLocation({ conn, jobId, locationId: job.locationId });
      await saveJobSalary({ conn, jobId, salary: job.salary });
      await saveJobEmploymentType({ conn, jobId, typeName: job.employmentTypeName });
      await replaceJobImages({ conn, jobId, urls: job.imageUrls });

      for (const property of job.properties) {
        await insertJobProperty({ conn, jobId, key: property.key, body: property.body });
      }

      await replaceJobSkills({ conn, jobId, skills: job.skills });
      return jobId;
    });
  },

  async updateJob({ jobId, changes }) {
    await withTransaction(async (conn) => {
      if (changes.title !== undefined) {
        await upsertFixedProperty({ conn, jobId, key: PROPERTY_KEY_TITLE, body: changes.title });
      }
      if (changes.description !== undefined) {
        await upsertFixedProperty({ conn, jobId, key: PROPERTY_KEY_DESCRIPTION, body: changes.description });
      }
      if (changes.requirements !== undefined) {
        await upsertFixedProperty({ conn, jobId, key: PROPERTY_KEY_REQUIREMENT, body: changes.requirements });
      }
      if (changes.sections) await replaceCustomSections({ conn, jobId, sections: changes.sections });
      if (changes.imageUrls !== undefined) await replaceJobImages({ conn, jobId, urls: changes.imageUrls });
      if (changes.salary) await saveJobSalary({ conn, jobId, salary: changes.salary });
      if (changes.employmentTypeName !== undefined) {
        await saveJobEmploymentType({ conn, jobId, typeName: changes.employmentTypeName });
      }

      const { updates, params } = buildJobPostUpdate(changes);
      if (updates.length > 0) {
        await conn.query(`UPDATE jobPosts SET ${updates.join(", ")} WHERE id = ?`, [...params, jobId]);
      }
      if (changes.locationId !== undefined) {
        await replaceJobLocation({ conn, jobId, locationId: changes.locationId });
      }

      if (changes.skills !== undefined) await replaceJobSkills({ conn, jobId, skills: changes.skills });
    });
  },

  async saveJobStatus({ jobId, isActive, dates }) {
    await withTransaction(async (conn) => {
      await conn.query(
        `INSERT INTO jobStatus (jobPostId, isActive) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE isActive = VALUES(isActive)`,
        [jobId, isActive ? DB_TRUE : DB_FALSE]
      );
      if (dates) {
        await conn.query("UPDATE jobPosts SET startDate = ?, endDate = ? WHERE id = ?", [
          dates.startDate,
          dates.endDate,
          jobId,
        ]);
      }
    });
  },

  async addImages({ jobId, urls }) {
    for (const url of urls) {
      await pool.query("INSERT INTO jobImages (jobPostId, url) VALUES (?, ?)", [jobId, url]);
    }
  },

  async deleteImage({ jobId, url }) {
    await pool.query("DELETE FROM jobImages WHERE jobPostId = ? AND url = ?", [jobId, url]);
  },

  async listApplicationsForJobs({ jobIds }) {
    const placeholders = jobIds.map(() => "?").join(", ");
    return rows<ApplicationFileRecord>({
      sql: `SELECT id, cvPath FROM applications WHERE jobPostId IN (${placeholders})`,
      params: jobIds,
    });
  },

  async listImagesForJobs({ jobIds }) {
    const placeholders = jobIds.map(() => "?").join(", ");
    return rows<ImageRecord>({
      sql: `SELECT jobPostId, url FROM jobImages WHERE jobPostId IN (${placeholders})`,
      params: jobIds,
    });
  },

  // Deleting the post cascades jobStatus, jobImages, jobSalaries,
  // jobLocations, jobEmploymentTypes, jobProperties, jobSkills and applications.
  async deleteJobPosts({ jobIds }) {
    const placeholders = jobIds.map(() => "?").join(", ");
    await pool.query(`DELETE FROM jobPosts WHERE id IN (${placeholders})`, jobIds);
  },
};
