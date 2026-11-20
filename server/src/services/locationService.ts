// SQL-backed company branch locations.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import type { LocationRow } from "../types/job.js";

interface LocationDbRow extends RowDataPacket {
  id: number;
  companyId: number;
  title: string | null;
  address: string;
  postalCodes: string | null;
  countryId: number | null;
  countryName: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  createdAt: string | Date | null;
  updatedAt: string | Date | null;
}

// Incoming country text may use a localized alias. Keys are lower-cased so the
// lookup is case-insensitive (notably "Guinée"/"guinée").
const COUNTRY_ALIASES: Record<string, string> = {
  "မြန်မာ": "Myanmar",
  "日本": "Japan",
  "guinée": "Guinea",
};

/**
 * Resolve incoming country text (localized alias, English name or ISO alpha-2
 * code) to a countries.id. Unknown or empty values are stored as NULL.
 */
export async function resolveCountryIdByName(
  country: string | null | undefined
): Promise<number | null> {
  const raw = typeof country === "string" ? country.trim() : "";
  if (!raw) return null;

  const name = COUNTRY_ALIASES[raw.toLowerCase()] ?? raw;
  const code = name.length === 2 ? name.toUpperCase() : "";

  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM countries WHERE name = ? OR countryCode = ? LIMIT 1",
    [name, code]
  );
  const id = rows.length > 0 ? Number(rows[0].id) : NaN;
  return Number.isInteger(id) ? id : null;
}

function toIso(value: unknown): string {
  if (value === null || value === undefined || value === "") return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) {
    return `${text.replace(" ", "T")}Z`;
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function mapLocation(row: LocationDbRow): LocationRow {
  // The DB has one merged `address` column; the API still exposes both names.
  const mergedAddress = row.address ?? "";
  return {
    id: Number(row.id),
    companyId: Number(row.companyId),
    title: row.title ?? "",
    displayAddress: mergedAddress,
    address: mergedAddress,
    postalCodes: row.postalCodes ?? "",
    country: row.countryName ?? "",
    latitude: row.latitude === null || row.latitude === undefined ? 0 : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? 0 : Number(row.longitude),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

// countryName is joined so the API can keep returning `country` as a string.
const LOCATION_COLUMNS =
  "l.id, l.companyId, l.title, l.address, l.postalCodes, l.countryId, " +
  "c.name AS countryName, l.latitude, l.longitude, l.createdAt, l.updatedAt";
const LOCATION_FROM = " FROM locations l LEFT JOIN countries c ON c.id = l.countryId";

export async function listLocations(): Promise<LocationRow[]> {
  const [rows] = await pool.query<LocationDbRow[]>(
    `SELECT ${LOCATION_COLUMNS}${LOCATION_FROM} ORDER BY l.id`
  );
  return rows.map(mapLocation);
}

export async function listLocationsByCompanyId(companyId: number): Promise<LocationRow[]> {
  const [rows] = await pool.query<LocationDbRow[]>(
    `SELECT ${LOCATION_COLUMNS}${LOCATION_FROM} WHERE l.companyId = ? ORDER BY l.id`,
    [companyId]
  );
  return rows.map(mapLocation);
}

export async function getLocationById(id: number): Promise<LocationRow | null> {
  const [rows] = await pool.query<LocationDbRow[]>(
    `SELECT ${LOCATION_COLUMNS}${LOCATION_FROM} WHERE l.id = ? LIMIT 1`,
    [id]
  );
  return rows.length > 0 ? mapLocation(rows[0]) : null;
}

export interface CreateLocationInput {
  companyId: number;
  title: string;
  displayAddress: string;
  address?: string;
  postalCodes?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
}

export async function createLocation(input: CreateLocationInput): Promise<LocationRow> {
  const incomingDisplayAddress =
    typeof input.displayAddress === "string" ? input.displayAddress.trim() : "";
  // Accept either API name; displayAddress wins when both are supplied.
  const addressText =
    incomingDisplayAddress ||
    (typeof input.address === "string" ? input.address.trim() : "");
  const countryId = await resolveCountryIdByName(input.country);

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO locations
       (companyId, title, address, postalCodes, countryId, latitude, longitude)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.companyId,
      input.title ?? "",
      addressText,
      input.postalCodes ?? null,
      countryId,
      input.latitude ?? 0,
      input.longitude ?? 0,
    ]
  );
  const created = await getLocationById(result.insertId);
  if (!created) throw new Error("Failed to load the newly created location.");
  return created;
}

export async function deleteLocationById(companyId: number, locationId: number): Promise<boolean> {
  const [result] = await pool.query<ResultSetHeader>(
    "DELETE FROM locations WHERE id = ? AND companyId = ?",
    [locationId, companyId]
  );
  return result.affectedRows > 0;
}

export async function updateLocationAddress(
  companyId: number,
  locationId: number,
  displayAddress: string
): Promise<LocationRow | null> {
  const [rows] = await pool.query<LocationDbRow[]>(
    `SELECT ${LOCATION_COLUMNS}${LOCATION_FROM} WHERE l.id = ? AND l.companyId = ? LIMIT 1`,
    [locationId, companyId]
  );
  if (rows.length === 0) return null;

  const oldAddress = mapLocation(rows[0]).displayAddress;

  await pool.query(
    "UPDATE locations SET address = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ? AND companyId = ?",
    [displayAddress, locationId, companyId]
  );

  // Jobs store a copy of the branch address; keep them in sync in SQL.
  await pool.query(
    "UPDATE jobPosts SET location = ? WHERE companyId = ? AND location = ?",
    [displayAddress, companyId, oldAddress]
  );

  return getLocationById(locationId);
}
