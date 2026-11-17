// SQL-backed company service.
// Companies + companyImages live in MySQL; locations and jobposts are still
// JSON-backed for now and will move in a later pass.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { readTable, writeTable } from "../utils/jsonDB.js";
import { pool } from "../utils/db.js";
import { parseJsonArray } from "../utils/sqlValues.js";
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
  displayLocationIds: unknown;
  displayImages: unknown;
}

interface CompanyImageDbRow extends RowDataPacket {
  companyId: number;
  url: string;
}

export interface CompanyRecord extends CompanyRow {
  description: string;
  displayLocationIds: number[];
  displayImages: string[];
}

export interface CompanyDetail extends CompanyRecord {
  locations: LocationRow[];
}

const COMPANY_COLUMNS =
  "id, name, prefix, logo, companyPhone, description, displayLocationIds, displayImages";

function mapCompany(row: CompanyDbRow, images: string[]): CompanyRecord {
  return {
    id: Number(row.id),
    name: row.name,
    prefix: row.prefix ?? "",
    logo: row.logo ?? undefined,
    companyPhone: row.companyPhone ?? undefined,
    description: row.description ?? "",
    displayLocationIds: parseJsonArray<number>(row.displayLocationIds).map(Number),
    displayImages: parseJsonArray<string>(row.displayImages).map(String),
    images,
  };
}

// The logo lives in uploads/companies/<id>/logo/. If that folder has an image,
// that file wins. The newest file wins. ?v=<time> stops a stale cached logo.
async function findLogoFromFolder(companyId: number): Promise<string | null> {
  try {
    const dir = path.resolve(__dirname, "../../../data/uploads/companies", String(companyId), "logo");
    const names = await fs.readdir(dir);
    let best: { name: string; mtime: number } | null = null;

    for (const name of names) {
      if (!/\.(png|jpe?g|webp|gif|avif)$/i.test(name)) continue;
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
}

export async function createCompanyRecord(input: CreateCompanyInput): Promise<CompanyRecord> {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO companies (name, prefix, companyPhone, logo)
     VALUES (?, ?, ?, ?)`,
    [input.name, input.prefix, input.companyPhone, input.logo ?? null]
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
  displayLocationIds?: number[] | null;
  displayImages?: string[] | null;
}

/** Update only the supplied company columns. Used by company and job endpoints. */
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
  if (data.displayLocationIds !== undefined) {
    add("displayLocationIds", data.displayLocationIds === null ? null : JSON.stringify(data.displayLocationIds));
  }
  if (data.displayImages !== undefined) {
    add("displayImages", data.displayImages === null ? null : JSON.stringify(data.displayImages));
  }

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

  const locations = await readTable<LocationRow>("locations");
  const companyLocations = locations
    .filter((l) => Number(l.companyId) === company.id)
    .map((l) => ({
      ...l,
      displayAddress: l.displayAddress || l.address || "",
    }));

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

  const locations = await readTable<LocationRow>("locations");
  const nextId =
    locations.length > 0
      ? Math.max(...locations.map((location) => Number(location.id))) + 1
      : 1;

  const now = new Date().toISOString();
  const newLocation: LocationRow = {
    id: nextId,
    companyId: id,
    title: data.title,
    displayAddress: data.displayAddress,
    address: data.address,
    postalCodes: data.postalCodes ?? "",
    country: data.country ?? "",
    latitude: data.latitude ?? 0,
    longitude: data.longitude ?? 0,
    createdAt: now,
    updatedAt: now,
  };

  locations.push(newLocation);
  await writeTable("locations", locations);
  return newLocation;
}

// Jobs store a plain copied displayAddress string (not a relational link to
// a location id), so "in use" is a string comparison against this company's jobs.
async function isLocationUsedByJob(companyId: number, displayAddress: string): Promise<boolean> {
  const jobs = await readTable<{ companyId: number; location?: string | null }>("jobposts");
  return jobs.some(
    (job) => Number(job.companyId) === companyId && job.location === displayAddress
  );
}

export async function deleteCompanyLocation(
  companyId: string | number,
  locationId: string | number
): Promise<boolean> {
  const id = Number(companyId);
  const locId = Number(locationId);
  if (!(await companyRecordExists(id))) return false;

  const locations = await readTable<LocationRow>("locations");
  const target = locations.find(
    (l) => Number(l.id) === locId && Number(l.companyId) === id
  );
  if (!target) return false;

  const companyLocationCount = locations.filter((l) => Number(l.companyId) === id).length;
  if (companyLocationCount <= 1) {
    throw new Error("Cannot delete the last remaining location for this company");
  }

  if (await isLocationUsedByJob(id, target.displayAddress)) {
    throw new Error("This location is used by an active job post and can't be deleted");
  }

  const remaining = locations.filter(
    (l) => !(Number(l.id) === locId && Number(l.companyId) === id)
  );
  await writeTable("locations", remaining);
  return true;
}

async function isImageUsedByJob(companyId: number, imagePath: string): Promise<boolean> {
  const jobs = await readTable<{ companyId: number; images?: string[] }>("jobposts");
  return jobs.some(
    (job) => Number(job.companyId) === companyId && (job.images ?? []).includes(imagePath)
  );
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
    throw new Error("This image is used by an active job post and can't be deleted");
  }

  await pool.query(
    "DELETE FROM companyImages WHERE companyId = ? AND url = ?",
    [companyId, imagePath]
  );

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
