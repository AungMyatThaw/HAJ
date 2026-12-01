// SQL-backed skill categories, skill keys and job skills (API: skill sets).

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import { AppError } from "../utils/errorResponse.js";
import type { SkillCategoryRow, SkillKeyRow, SkillSetRow } from "../types/job.js";

interface CategoryDbRow extends RowDataPacket {
  id: number;
  companyId: number;
  name: string;
}

interface SkillKeyDbRow extends RowDataPacket {
  id: number;
  skillCategoryId: number;
  name: string;
}

interface SkillSetDbRow extends RowDataPacket {
  id: number;
  jobPostId: number;
  skillKeyId: number;
  importanceLevel: number | null;
}

// jobSkills.importanceLevel values in SQL. The API still exposes the labels.
const IMPORTANCE_REQUIRED = 1; // "Required"
const IMPORTANCE_PREFERRED = 2; // "Preferred"

function toImportanceLabel(level: number | null): string {
  if (Number(level) === IMPORTANCE_REQUIRED) return "Required";
  if (Number(level) === IMPORTANCE_PREFERRED) return "Preferred";
  return "";
}

// Turn one skillCategories DB row into the API shape.
function toCategoryRow(row: CategoryDbRow): SkillCategoryRow {
  return { id: Number(row.id), companyId: Number(row.companyId), name: row.name };
}

// Turn one skillKeys DB row into the API shape.
function toSkillKeyRow(row: SkillKeyDbRow): SkillKeyRow {
  return {
    id: Number(row.id),
    skillCategoryId: Number(row.skillCategoryId),
    name: row.name,
  };
}

export interface SkillCategoryWithKeys {
  id: number;
  companyId: number;
  name: string;
  inUse?: boolean;
  keys: { id: number; name: string; inUse?: boolean }[];
}

export function toTitleCase(str: string): string {
  return str
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return "";
      // If word contains special characters like & or /, keep them intact
      if (word === "&" || word === "/") return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export async function listSkillCategories(): Promise<SkillCategoryRow[]> {
  const [rows] = await pool.query<CategoryDbRow[]>(
    "SELECT id, companyId, name FROM skillCategories ORDER BY id"
  );
  return rows.map(toCategoryRow);
}

export async function listSkillKeys(): Promise<SkillKeyRow[]> {
  const [rows] = await pool.query<SkillKeyDbRow[]>(
    "SELECT id, skillCategoryId, name FROM skillKeys ORDER BY id"
  );
  return rows.map(toSkillKeyRow);
}

export async function listSkillSets(): Promise<SkillSetRow[]> {
  const [rows] = await pool.query<SkillSetDbRow[]>(
    "SELECT id, jobPostId, skillKeyId, importanceLevel FROM jobSkills ORDER BY id"
  );
  return rows.map((r) => ({
    id: Number(r.id),
    jobPostId: Number(r.jobPostId),
    skillKeyId: Number(r.skillKeyId),
    importanceLevel: toImportanceLabel(r.importanceLevel),
  }));
}

export async function listSkillCategoryIdsByCompany(companyId: number): Promise<number[]> {
  const [rows] = await pool.query<(RowDataPacket & { id: number })[]>(
    "SELECT id FROM skillCategories WHERE companyId = ?",
    [companyId]
  );
  return rows.map((r) => Number(r.id));
}

export async function listSkillKeyIdsByCategoryIds(categoryIds: number[]): Promise<number[]> {
  if (categoryIds.length === 0) return [];
  const placeholders = categoryIds.map(() => "?").join(", ");
  const [rows] = await pool.query<(RowDataPacket & { id: number })[]>(
    `SELECT id FROM skillKeys WHERE skillCategoryId IN (${placeholders})`,
    categoryIds
  );
  return rows.map((r) => Number(r.id));
}

// Skill keys referenced by at least one job post. Cascades keep this accurate
// because deleting a job or a skill key also deletes its jobSkills rows.
export async function listUsedSkillKeyIds(): Promise<Set<number>> {
  const [rows] = await pool.query<(RowDataPacket & { skillKeyId: number })[]>(
    "SELECT DISTINCT skillKeyId FROM jobSkills"
  );
  return new Set(rows.map((r) => Number(r.skillKeyId)));
}

export async function getSkillCategoriesWithKeys(
  companyId?: number
): Promise<SkillCategoryWithKeys[]> {
  const [categories, keys, usedKeyIds] = await Promise.all([
    listSkillCategories(),
    listSkillKeys(),
    listUsedSkillKeyIds(),
  ]);

  const filteredCategories =
    companyId !== undefined && companyId > 0
      ? categories.filter((cat) => Number(cat.companyId) === Number(companyId))
      : categories;

  return filteredCategories.map((cat) => {
    const catKeys = keys
      .filter((k) => k.skillCategoryId === cat.id)
      .map((k) => ({
        id: k.id,
        name: k.name,
        inUse: usedKeyIds.has(Number(k.id)),
      }));

    const catInUse = catKeys.some((k) => k.inUse);

    return {
      id: cat.id,
      companyId: cat.companyId,
      name: cat.name,
      inUse: catInUse,
      keys: catKeys,
    };
  });
}

async function getCategoryRow(id: number): Promise<SkillCategoryRow | null> {
  const [rows] = await pool.query<CategoryDbRow[]>(
    "SELECT id, companyId, name FROM skillCategories WHERE id = ? LIMIT 1",
    [id]
  );
  if (rows.length === 0) return null;
  return toCategoryRow(rows[0]);
}

export async function createCategory(companyId: number, rawName: string): Promise<SkillCategoryRow> {
  const name = toTitleCase(rawName);
  if (!name) {
    throw new AppError("Category name cannot be empty.");
  }
  if (!companyId || companyId <= 0) {
    throw new AppError("Company ID is required.");
  }

  const [existing] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM skillCategories
      WHERE companyId = ? AND LOWER(name) = LOWER(?)
      LIMIT 1`,
    [companyId, name]
  );
  if (existing.length > 0) {
    throw new AppError("Category with this name already exists for this company.");
  }

  const [result] = await pool.query<ResultSetHeader>(
    "INSERT INTO skillCategories (companyId, name) VALUES (?, ?)",
    [companyId, name]
  );
  return { id: result.insertId, companyId, name };
}

export async function updateCategory(id: number, rawName: string): Promise<SkillCategoryRow> {
  const name = toTitleCase(rawName);
  if (!name) {
    throw new AppError("Category name cannot be empty.");
  }

  const target = await getCategoryRow(id);
  if (!target) {
    throw new AppError("Category not found.");
  }

  const [duplicate] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM skillCategories
      WHERE id <> ? AND companyId = ? AND LOWER(name) = LOWER(?)
      LIMIT 1`,
    [id, target.companyId, name]
  );
  if (duplicate.length > 0) {
    throw new AppError("Category with this name already exists for this company.");
  }

  await pool.query("UPDATE skillCategories SET name = ? WHERE id = ?", [name, id]);
  return { ...target, name };
}

export async function deleteCategory(id: number): Promise<{ deletedKeyCount: number }> {
  const category = await getCategoryRow(id);
  if (!category) {
    throw new AppError("Category not found.");
  }

  const [rows] = await pool.query<(RowDataPacket & { id: number })[]>(
    "SELECT id FROM skillKeys WHERE skillCategoryId = ?",
    [id]
  );
  const removedKeys = rows.map((r) => Number(r.id));

  // A category cannot be removed while any of its keys is attached to a job.
  const [used] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM jobSkills js
      JOIN skillKeys sk ON sk.id = js.skillKeyId
      WHERE sk.skillCategoryId = ? LIMIT 1`,
    [id]
  );
  if (used.length > 0) {
    throw new AppError(
      "Cannot delete this category because it is connected to existing job post(s).",
      400
    );
  }

  // SQL cascades skillKeys; skillKeys cascade any remaining jobSkills rows.
  await pool.query("DELETE FROM skillCategories WHERE id = ?", [id]);
  return { deletedKeyCount: removedKeys.length };
}

async function getSkillKeyRow(id: number): Promise<SkillKeyRow | null> {
  const [rows] = await pool.query<SkillKeyDbRow[]>(
    "SELECT id, skillCategoryId, name FROM skillKeys WHERE id = ? LIMIT 1",
    [id]
  );
  if (rows.length === 0) return null;
  return toSkillKeyRow(rows[0]);
}

export async function createSkillKey(
  skillCategoryId: number,
  rawName: string
): Promise<SkillKeyRow> {
  const name = rawName.trim();
  if (!name) {
    throw new AppError("Skill name cannot be empty.");
  }

  const [category] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM skillCategories WHERE id = ? LIMIT 1",
    [skillCategoryId]
  );
  if (category.length === 0) {
    throw new AppError("Category does not exist.");
  }

  const [existing] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM skillKeys
      WHERE skillCategoryId = ? AND LOWER(name) = LOWER(?)
      LIMIT 1`,
    [skillCategoryId, name]
  );
  if (existing.length > 0) {
    throw new AppError("Skill with this name already exists in this category.");
  }

  const [result] = await pool.query<ResultSetHeader>(
    "INSERT INTO skillKeys (skillCategoryId, name) VALUES (?, ?)",
    [skillCategoryId, name]
  );
  return { id: result.insertId, skillCategoryId, name };
}

export async function updateSkillKey(id: number, rawName: string): Promise<SkillKeyRow> {
  const name = rawName.trim();
  if (!name) {
    throw new AppError("Skill name cannot be empty.");
  }

  const target = await getSkillKeyRow(id);
  if (!target) {
    throw new AppError("Skill not found.");
  }

  const [duplicate] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM skillKeys
      WHERE id <> ? AND skillCategoryId = ? AND LOWER(name) = LOWER(?)
      LIMIT 1`,
    [id, target.skillCategoryId, name]
  );
  if (duplicate.length > 0) {
    throw new AppError("Skill with this name already exists in this category.");
  }

  await pool.query("UPDATE skillKeys SET name = ? WHERE id = ?", [name, id]);
  return { ...target, name };
}

export async function deleteSkillKey(id: number): Promise<void> {
  const key = await getSkillKeyRow(id);
  if (!key) {
    throw new AppError("Skill not found.", 404);
  }

  const [used] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM jobSkills WHERE skillKeyId = ? LIMIT 1",
    [id]
  );
  if (used.length > 0) {
    throw new AppError(
      "Cannot delete this skill because it is connected to existing job post(s).",
      400
    );
  }

  // SQL cascades any remaining jobSkills rows for this key.
  await pool.query("DELETE FROM skillKeys WHERE id = ?", [id]);
}
