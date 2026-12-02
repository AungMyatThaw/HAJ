// SQL-backed company service.
// Companies, companyImages, locations and job posts live in MySQL.
// Public display selections (displayLocationIds/displayImages) are the JSON
// columns kept on the companies row.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import { AppError } from "../utils/errorResponse.js";
import {
  createLocation,
  deleteLocationById,
  listLocationsByCompanyId,
} from "./locationService.js";
import type { CompanyRow, LocationRow } from "../types/job.js";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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

export interface CompanyRecord extends CompanyRow {
  description: string;
}

export interface CompanyDetail extends CompanyRecord {
  locations: LocationRow[];
}

const COMPANY_COLUMNS = "id, name, prefix, logo, companyPhone, description";

// File names that count as a logo image (checked without case).
const LOGO_FILE_PATTERN = /\.(png|jpe?g|webp|gif|avif)$/i;

function mapCompany(row: CompanyDbRow, images: string[]): CompanyRecord {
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

// The logo lives in uploads/companies/<id>/logo/. If that folder has an image,
// that file wins. The newest file wins. ?v=<time> stops a stale cached logo.
// Also used by companyDisplayService.
export async function findLogoFromFolder(companyId: number): Promise<string | null> {
  try {
    const dir = path.resolve(__dirname, "../../../data/uploads/companies", String(companyId), "logo");
    const names = await fs.readdir(dir);
    let best: { name: string; mtime: number } | null = null;

    for (const name of names) {
      if (!LOGO_FILE_PATTERN.test(name)) continue;
      const { mtimeMs } = await fs.stat(path.join(dir, name));
      if (!best || mtimeMs > best.mtime) best = { name, mtime: mtimeMs };
    }

    if (!best) return null;
    return `/uploads/companies/${companyId}/logo/${best.name}?v=${Math.round(best.mtime)}`;
  } catch {
    return null; // no logo folder yet
  }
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

/** All companies with their gallery URLs, in id order. */
export async function listCompanies(): Promise<CompanyRecord[]> {
  const [rows] = await pool.query<CompanyDbRow[]>(
    `SELECT ${COMPANY_COLUMNS} FROM companies ORDER BY id`
  );
  const images = await imagesByCompanyId();
  return rows.map((row) => mapCompany(row, images.get(Number(row.id)) ?? []));
}

export async function getCompanyRecord(id: string | number): Promise<CompanyRecord | null> {
  const companyId = Number(id);
  if (!Number.isInteger(companyId)) return null;

  const [rows] = await pool.query<CompanyDbRow[]>(
    `SELECT ${COMPANY_COLUMNS} FROM companies WHERE id = ?`,
    [companyId]
  );
  if (rows.length === 0) return null;

  const [imageRows] = await pool.query<CompanyImageDbRow[]>(
    "SELECT companyId, url FROM companyImages WHERE companyId = ? ORDER BY id",
    [companyId]
  );
  return mapCompany(rows[0], imageRows.map((r) => r.url));
}

export async function companyRecordExists(id: number): Promise<boolean> {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM companies WHERE id = ? LIMIT 1",
    [id]
  );
  return rows.length > 0;
}

export async function getCompanyName(id: number): Promise<string | null> {
  const [rows] = await pool.query<(RowDataPacket & { name: string })[]>(
    "SELECT name FROM companies WHERE id = ? LIMIT 1",
    [id]
  );
  return rows[0]?.name ?? null;
}

export interface CreateCompanyInput {
  name: string;
  prefix: string;
  companyPhone: string;
  logo?: string | null;
  description?: string | null;
}

export async function createCompanyRecord(input: CreateCompanyInput): Promise<CompanyRecord> {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO companies (name, prefix, companyPhone, logo, description)
     VALUES (?, ?, ?, ?, ?)`,
    [input.name, input.prefix, input.companyPhone, input.logo ?? null, input.description ?? null]
  );

  const created = await getCompanyRecord(result.insertId);
  if (!created) throw new Error("Failed to load the newly created company.");
  return created;
}

export interface UpdateCompanyCoreInput {
  name?: string | null;
  prefix?: string | null;
  companyPhone?: string | null;
  logo?: string | null;
  description?: string | null;
}

/** Update only the supplied company columns. Used by company and job endpoints. */
// Undo a company that was created a moment ago, when a later step of the
// creation failed. Locations and plans are removed by ON DELETE CASCADE.
// NOTE: admins also CASCADE, so unlink the admin (companyId = NULL) BEFORE this.
export async function removeNewCompanyRecord(companyId: number): Promise<void> {
  await pool.query("DELETE FROM companies WHERE id = ?", [companyId]);
}

export async function updateCompanyCore(
  id: string | number,
  data: UpdateCompanyCoreInput
): Promise<boolean> {
  const companyId = Number(id);
  if (!Number.isInteger(companyId)) return false;

  const sets: string[] = [];
  const values: unknown[] = [];

  const add = (column: string, value: unknown): void => {
    sets.push(`${column} = ?`);
    values.push(value);
  };

  if (data.name !== undefined) add("name", data.name);
  if (data.prefix !== undefined) add("prefix", data.prefix);
  if (data.companyPhone !== undefined) add("companyPhone", data.companyPhone);
  if (data.logo !== undefined) add("logo", data.logo);
  if (data.description !== undefined) add("description", data.description);

  if (sets.length === 0) return await companyRecordExists(companyId);

  values.push(companyId);
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE companies SET ${sets.join(", ")} WHERE id = ?`,
    values
  );
  return result.affectedRows > 0;
}

export async function getCompanyById(id: string | number): Promise<CompanyDetail | null> {
  const company = await getCompanyRecord(id);
  if (!company) return null;

  // locationService maps the merged DB address into both API address fields.
  const companyLocations = await listLocationsByCompanyId(company.id);

  const folderLogo = await findLogoFromFolder(company.id);
  return {
    ...company,
    logo: folderLogo ?? company.logo,
    locations: companyLocations,
  };
}

export interface AddLocationInput {
  title: string;
  displayAddress: string;
  address?: string;
  postalCodes?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
}

export async function addCompanyLocation(
  companyId: string | number,
  data: AddLocationInput
): Promise<LocationRow | null> {
  const id = Number(companyId);
  if (!(await companyRecordExists(id))) return null;

  return createLocation({
    companyId: id,
    title: data.title,
    // Accept either incoming name; displayAddress wins when both are supplied.
    displayAddress: data.displayAddress || data.address || "",
    address: data.address,
    postalCodes: data.postalCodes,
    country: data.country,
    latitude: data.latitude,
    longitude: data.longitude,
  });
}

// Jobs store a plain copied address text (not a relational link to
// a location id), so "in use" is a string comparison against this company's jobs.
async function isLocationUsedByJob(companyId: number, displayAddress: string): Promise<boolean> {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM jobPosts WHERE companyId = ? AND location = ? LIMIT 1",
    [companyId, displayAddress]
  );
  return rows.length > 0;
}

export async function deleteCompanyLocation(
  companyId: string | number,
  locationId: string | number
): Promise<boolean> {
  const id = Number(companyId);
  const locId = Number(locationId);
  if (!(await companyRecordExists(id))) return false;

  const locations = await listLocationsByCompanyId(id);
  const target = locations.find((l) => Number(l.id) === locId);
  if (!target) return false;

  if (locations.length <= 1) {
    throw new AppError("Cannot delete the last remaining location for this company", 409);
  }

  if (await isLocationUsedByJob(id, target.displayAddress)) {
    throw new AppError("This location is used by an active job post and can't be deleted", 409);
  }

  return deleteLocationById(id, locId);
}

async function isImageUsedByJob(companyId: number, imagePath: string): Promise<boolean> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM jobImages ji
     JOIN jobPosts jp ON jp.id = ji.jobPostId
     WHERE jp.companyId = ? AND ji.url = ? LIMIT 1`,
    [companyId, imagePath]
  );
  return rows.length > 0;
}

export async function getCompanyImageCount(id: string | number): Promise<number> {
  const companyId = Number(id);
  const [rows] = await pool.query<(RowDataPacket & { count: number })[]>(
    "SELECT COUNT(*) AS count FROM companyImages WHERE companyId = ?",
    [companyId]
  );
  return Number(rows[0]?.count ?? 0);
}

export async function addCompanyImages(
  id: string | number,
  filePaths: string[]
): Promise<CompanyRecord | null> {
  const companyId = Number(id);
  if (!(await companyRecordExists(companyId))) return null;
  if (filePaths.length === 0) return getCompanyRecord(companyId);

  await pool.query(
    "INSERT INTO companyImages (companyId, url) VALUES ?",
    [filePaths.map((url) => [companyId, url])]
  );
  return getCompanyRecord(companyId);
}

export async function deleteCompanyImage(
  id: string | number,
  imagePath: string
): Promise<CompanyRecord | null> {
  const companyId = Number(id);
  if (!(await companyRecordExists(companyId))) return null;

  if (await isImageUsedByJob(companyId, imagePath)) {
    throw new AppError("This image is used by an active job post and can't be deleted", 409);
  }

  const [result] = await pool.query<ResultSetHeader>(
    "DELETE FROM companyImages WHERE companyId = ? AND url = ?",
    [companyId, imagePath]
  );

  // imagePath comes from the request body. Delete the file only when it was
  // really this company's gallery image (a row was deleted) AND the path stays
  // inside this company's upload folder. This blocks paths like "/uploads/../../.env".
  const companyDir = path.resolve(__dirname, "../../../data/uploads/companies", String(companyId));
  const filePath = path.resolve(
    __dirname,
    "../../../data/uploads",
    imagePath.replace(/^\/uploads\//, "")
  );
  if (result.affectedRows > 0 && filePath.startsWith(companyDir + path.sep)) {
    try {
      await fs.unlink(filePath);
    } catch (err) {
      console.log("Could not delete file:", filePath, err);
    }
  }

  return getCompanyRecord(companyId);
}

export interface UpdateCompanyInput {
  name?: string;
  companyPhone?: string;
  logo?: string;
}

export async function updateCompanyFull(
  id: string | number,
  data: UpdateCompanyInput
): Promise<CompanyDetail | null> {
  const updated = await updateCompanyCore(id, {
    name: data.name,
    companyPhone: data.companyPhone,
    logo: data.logo === undefined ? undefined : data.logo || null,
  });
  if (!updated) return null;
  return getCompanyById(id);
}
