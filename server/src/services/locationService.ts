// SQL-backed company branch locations.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import type { LocationRow } from "../types/job.js";

interface LocationDbRow extends RowDataPacket {
  id: number;
  companyId: number;
  title: string | null;
  displayAddress: string;
  address: string | null;
  postalCodes: string | null;
  country: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  createdAt: string | Date | null;
  updatedAt: string | Date | null;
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
  return {
    id: Number(row.id),
    companyId: Number(row.companyId),
    title: row.title ?? "",
    displayAddress: row.displayAddress ?? "",
    address: row.address ?? undefined,
    postalCodes: row.postalCodes ?? "",
    country: row.country ?? "",
    latitude: row.latitude === null || row.latitude === undefined ? 0 : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? 0 : Number(row.longitude),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

const LOCATION_COLUMNS =
  "id, companyId, title, displayAddress, address, postalCodes, country, latitude, longitude, createdAt, updatedAt";

export async function listLocations(): Promise<LocationRow[]> {
  const [rows] = await pool.query<LocationDbRow[]>(
    `SELECT ${LOCATION_COLUMNS} FROM locations ORDER BY id`
  );
  return rows.map(mapLocation);
}

export async function listLocationsByCompanyId(companyId: number): Promise<LocationRow[]> {
  const [rows] = await pool.query<LocationDbRow[]>(
    `SELECT ${LOCATION_COLUMNS} FROM locations WHERE companyId = ? ORDER BY id`,
    [companyId]
  );
  return rows.map(mapLocation);
}

export async function getLocationById(id: number): Promise<LocationRow | null> {
  const [rows] = await pool.query<LocationDbRow[]>(
    `SELECT ${LOCATION_COLUMNS} FROM locations WHERE id = ? LIMIT 1`,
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
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO locations
       (companyId, title, displayAddress, address, postalCodes, country, latitude, longitude)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.companyId,
      input.title ?? "",
      input.displayAddress,
      input.address ?? null,
      input.postalCodes ?? null,
      input.country ?? null,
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
    `SELECT ${LOCATION_COLUMNS} FROM locations WHERE id = ? AND companyId = ? LIMIT 1`,
    [locationId, companyId]
  );
  if (rows.length === 0) return null;

  const oldAddress = rows[0].displayAddress;

  await pool.query(
    "UPDATE locations SET displayAddress = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ? AND companyId = ?",
    [displayAddress, locationId, companyId]
  );

  // Jobs store a copy of the branch address; keep them in sync in SQL.
  await pool.query(
    "UPDATE jobPosts SET location = ? WHERE companyId = ? AND location = ?",
    [displayAddress, companyId, oldAddress]
  );

  return getLocationById(locationId);
}
