// MySQL implementation of the company repository.
// Companies, companyImages and the display JSON columns on the companies row.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import type { CompanyRepository } from "../../domain/ports/companyRepository.js";
import type { CompanyRecord, DisplaySettings } from "../../domain/company.js";

interface CompanyDbRow extends RowDataPacket {
  id: number;
  name: string;
  prefix: string | null;
  logo: string | null;
  companyPhone: string | null;
  description: string | null;
}

interface CompanyImageDbRow extends RowDataPacket {
  companyId: number;
  url: string;
}

// The only JSON columns in the schema. mysql2 parses JSON columns into JS
// values automatically, but handle raw strings too so this also works with
// drivers/types that return the stored text as-is.
interface CompanyDisplayDbRow extends RowDataPacket {
  displayLocationIds: unknown;
  displayImages: unknown;
}

const COMPANY_COLUMNS = "id, name, prefix, logo, companyPhone, description";

function mapCompany({ row, images }: { row: CompanyDbRow; images: string[] }): CompanyRecord {
  return {
    id: Number(row.id),
    name: row.name,
    prefix: row.prefix ?? "",
    logo: row.logo ?? undefined,
    companyPhone: row.companyPhone ?? undefined,
    description: row.description ?? "",
    images,
  };
}

function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function imagesByCompanyId(): Promise<Map<number, string[]>> {
  const [rows] = await pool.query<CompanyImageDbRow[]>(
    "SELECT companyId, url FROM companyImages ORDER BY id"
  );

  const map = new Map<number, string[]>();
  for (const row of rows) {
    const id = Number(row.companyId);
    const list = map.get(id) ?? [];
    list.push(row.url);
    map.set(id, list);
  }
  return map;
}

export const mysqlCompanyRepository: CompanyRepository = {
  async listCompanies() {
    const [rows] = await pool.query<CompanyDbRow[]>(
      `SELECT ${COMPANY_COLUMNS} FROM companies ORDER BY id`
    );
    const images = await imagesByCompanyId();
    return rows.map((row) => mapCompany({ row, images: images.get(Number(row.id)) ?? [] }));
  },

  async findById(id) {
    const [rows] = await pool.query<CompanyDbRow[]>(
      `SELECT ${COMPANY_COLUMNS} FROM companies WHERE id = ?`,
      [id]
    );
    if (rows.length === 0) return null;

    const [imageRows] = await pool.query<CompanyImageDbRow[]>(
      "SELECT companyId, url FROM companyImages WHERE companyId = ? ORDER BY id",
      [id]
    );
    return mapCompany({ row: rows[0], images: imageRows.map((r) => r.url) });
  },

  async exists(id) {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT 1 FROM companies WHERE id = ? LIMIT 1",
      [id]
    );
    return rows.length > 0;
  },

  async findName(id) {
    const [rows] = await pool.query<(RowDataPacket & { name: string })[]>(
      "SELECT name FROM companies WHERE id = ? LIMIT 1",
      [id]
    );
    return rows[0]?.name ?? null;
  },

  async insert(input) {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO companies (name, prefix, companyPhone, logo, description)
       VALUES (?, ?, ?, ?, ?)`,
      [input.name, input.prefix, input.companyPhone, input.logo ?? null, input.description ?? null]
    );
    return result.insertId;
  },

  async deleteById(id) {
    await pool.query("DELETE FROM companies WHERE id = ?", [id]);
  },

  async updateColumns({ id, data }) {
    const sets: string[] = [];
    const values: unknown[] = [];

    const add = ({ column, value }: { column: string; value: unknown }): void => {
      sets.push(`${column} = ?`);
      values.push(value);
    };

    if (data.name !== undefined) add({ column: "name", value: data.name });
    if (data.prefix !== undefined) add({ column: "prefix", value: data.prefix });
    if (data.companyPhone !== undefined) add({ column: "companyPhone", value: data.companyPhone });
    if (data.logo !== undefined) add({ column: "logo", value: data.logo });
    if (data.description !== undefined) add({ column: "description", value: data.description });

    values.push(id);
    const [result] = await pool.query<ResultSetHeader>(
      `UPDATE companies SET ${sets.join(", ")} WHERE id = ?`,
      values
    );
    return result.affectedRows > 0;
  },

  // Jobs store a plain copied address text (not a relational link to
  // a location id), so "in use" is a string comparison against this company's jobs.
  async isLocationUsedByJob({ companyId, displayAddress }) {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT 1 FROM jobPosts WHERE companyId = ? AND location = ? LIMIT 1",
      [companyId, displayAddress]
    );
    return rows.length > 0;
  },

  async isImageUsedByJob({ companyId, imagePath }) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM jobImages ji
       JOIN jobPosts jp ON jp.id = ji.jobPostId
       WHERE jp.companyId = ? AND ji.url = ? LIMIT 1`,
      [companyId, imagePath]
    );
    return rows.length > 0;
  },

  async countImages(companyId) {
    const [rows] = await pool.query<(RowDataPacket & { count: number })[]>(
      "SELECT COUNT(*) AS count FROM companyImages WHERE companyId = ?",
      [companyId]
    );
    return Number(rows[0]?.count ?? 0);
  },

  async insertImages({ companyId, urls }) {
    await pool.query(
      "INSERT INTO companyImages (companyId, url) VALUES ?",
      [urls.map((url) => [companyId, url])]
    );
  },

  async deleteImage({ companyId, url }) {
    const [result] = await pool.query<ResultSetHeader>(
      "DELETE FROM companyImages WHERE companyId = ? AND url = ?",
      [companyId, url]
    );
    return result.affectedRows > 0;
  },

  async readDisplaySettings(companyId): Promise<DisplaySettings> {
    const [rows] = await pool.query<CompanyDisplayDbRow[]>(
      "SELECT displayLocationIds, displayImages FROM companies WHERE id = ? LIMIT 1",
      [companyId]
    );
    const row = rows[0];
    if (!row) return { locationIds: [], images: [] };

    return {
      locationIds: parseJsonArray(row.displayLocationIds).map(Number).filter(Number.isInteger),
      images: parseJsonArray(row.displayImages).map(String),
    };
  },

  async writeDisplaySettings({ companyId, settings }) {
    // Pass strings explicitly so mysql2 does not expand the arrays as value lists.
    await pool.query(
      "UPDATE companies SET displayLocationIds = ?, displayImages = ? WHERE id = ?",
      [JSON.stringify(settings.locationIds), JSON.stringify(settings.images), companyId]
    );
  },

  async findCompanyIdOfJob(jobId) {
    const [jobRows] = await pool.query<(RowDataPacket & { id: number; companyId: number })[]>(
      "SELECT id, companyId FROM jobPosts WHERE id = ? LIMIT 1",
      [jobId]
    );
    const job = jobRows[0];
    if (!job) return null;
    return Number(job.companyId);
  },
};
