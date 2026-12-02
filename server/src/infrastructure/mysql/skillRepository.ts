// MySQL implementation of SkillRepository.
// Tables: skillCategories, skillKeys, jobSkills.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import type { SkillCategoryRow, SkillKeyRow } from "../../domain/job.js";
import type { SkillRepository } from "../../domain/ports/skillRepository.js";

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

export const mysqlSkillRepository: SkillRepository = {
  async listCategories() {
    const [rows] = await pool.query<CategoryDbRow[]>(
      "SELECT id, companyId, name FROM skillCategories ORDER BY id"
    );
    return rows.map(toCategoryRow);
  },

  async listSkillKeys() {
    const [rows] = await pool.query<SkillKeyDbRow[]>(
      "SELECT id, skillCategoryId, name FROM skillKeys ORDER BY id"
    );
    return rows.map(toSkillKeyRow);
  },

  async listSkillSets() {
    const [rows] = await pool.query<SkillSetDbRow[]>(
      "SELECT id, jobPostId, skillKeyId, importanceLevel FROM jobSkills ORDER BY id"
    );
    return rows.map((r: SkillSetDbRow) => ({
      id: Number(r.id),
      jobPostId: Number(r.jobPostId),
      skillKeyId: Number(r.skillKeyId),
      importanceLevel: toImportanceLabel(r.importanceLevel),
    }));
  },

  async listCategoryIdsByCompany({ companyId }) {
    const [rows] = await pool.query<(RowDataPacket & { id: number })[]>(
      "SELECT id FROM skillCategories WHERE companyId = ?",
      [companyId]
    );
    return rows.map((r: { id: number }) => Number(r.id));
  },

  async listSkillKeyIdsByCategoryIds({ categoryIds }) {
    const placeholders = categoryIds.map(() => "?").join(", ");
    const [rows] = await pool.query<(RowDataPacket & { id: number })[]>(
      `SELECT id FROM skillKeys WHERE skillCategoryId IN (${placeholders})`,
      categoryIds
    );
    return rows.map((r: { id: number }) => Number(r.id));
  },

  // Cascades keep this accurate because deleting a job or a skill key
  // also deletes its jobSkills rows.
  async listUsedSkillKeyIds() {
    const [rows] = await pool.query<(RowDataPacket & { skillKeyId: number })[]>(
      "SELECT DISTINCT skillKeyId FROM jobSkills"
    );
    return new Set(rows.map((r: { skillKeyId: number }) => Number(r.skillKeyId)));
  },

  async findCategoryById({ id }) {
    const [rows] = await pool.query<CategoryDbRow[]>(
      "SELECT id, companyId, name FROM skillCategories WHERE id = ? LIMIT 1",
      [id]
    );
    if (rows.length === 0) return null;
    return toCategoryRow(rows[0]);
  },

  async categoryExists({ id }) {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT 1 FROM skillCategories WHERE id = ? LIMIT 1",
      [id]
    );
    return rows.length > 0;
  },

  async categoryNameExists({ companyId, name }) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM skillCategories
        WHERE companyId = ? AND LOWER(name) = LOWER(?)
        LIMIT 1`,
      [companyId, name]
    );
    return rows.length > 0;
  },

  async otherCategoryNameExists({ id, companyId, name }) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM skillCategories
        WHERE id <> ? AND companyId = ? AND LOWER(name) = LOWER(?)
        LIMIT 1`,
      [id, companyId, name]
    );
    return rows.length > 0;
  },

  async insertCategory({ companyId, name }) {
    const [result] = await pool.query<ResultSetHeader>(
      "INSERT INTO skillCategories (companyId, name) VALUES (?, ?)",
      [companyId, name]
    );
    return result.insertId;
  },

  async updateCategoryName({ id, name }) {
    await pool.query("UPDATE skillCategories SET name = ? WHERE id = ?", [name, id]);
  },

  async listSkillKeyIdsByCategory({ categoryId }) {
    const [rows] = await pool.query<(RowDataPacket & { id: number })[]>(
      "SELECT id FROM skillKeys WHERE skillCategoryId = ?",
      [categoryId]
    );
    return rows.map((r: { id: number }) => Number(r.id));
  },

  async isCategoryUsedByJobs({ categoryId }) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM jobSkills js
        JOIN skillKeys sk ON sk.id = js.skillKeyId
        WHERE sk.skillCategoryId = ? LIMIT 1`,
      [categoryId]
    );
    return rows.length > 0;
  },

  // SQL cascades skillKeys; skillKeys cascade any remaining jobSkills rows.
  async deleteCategory({ id }) {
    await pool.query("DELETE FROM skillCategories WHERE id = ?", [id]);
  },

  async findSkillKeyById({ id }) {
    const [rows] = await pool.query<SkillKeyDbRow[]>(
      "SELECT id, skillCategoryId, name FROM skillKeys WHERE id = ? LIMIT 1",
      [id]
    );
    if (rows.length === 0) return null;
    return toSkillKeyRow(rows[0]);
  },

  async skillKeyNameExists({ skillCategoryId, name }) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM skillKeys
        WHERE skillCategoryId = ? AND LOWER(name) = LOWER(?)
        LIMIT 1`,
      [skillCategoryId, name]
    );
    return rows.length > 0;
  },

  async otherSkillKeyNameExists({ id, skillCategoryId, name }) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM skillKeys
        WHERE id <> ? AND skillCategoryId = ? AND LOWER(name) = LOWER(?)
        LIMIT 1`,
      [id, skillCategoryId, name]
    );
    return rows.length > 0;
  },

  async insertSkillKey({ skillCategoryId, name }) {
    const [result] = await pool.query<ResultSetHeader>(
      "INSERT INTO skillKeys (skillCategoryId, name) VALUES (?, ?)",
      [skillCategoryId, name]
    );
    return result.insertId;
  },

  async updateSkillKeyName({ id, name }) {
    await pool.query("UPDATE skillKeys SET name = ? WHERE id = ?", [name, id]);
  },

  async isSkillKeyUsedByJobs({ id }) {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT 1 FROM jobSkills WHERE skillKeyId = ? LIMIT 1",
      [id]
    );
    return rows.length > 0;
  },

  // SQL cascades any remaining jobSkills rows for this key.
  async deleteSkillKey({ id }) {
    await pool.query("DELETE FROM skillKeys WHERE id = ?", [id]);
  },
};
