// MySQL implementation of the location repository (company branch locations).

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import type { LocationRepository } from "../../domain/ports/locationRepository.js";
import type { LocationRow } from "../../domain/job.js";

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

export const mysqlLocationRepository: LocationRepository = {
  async findCountryId({ name, code }) {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT id FROM countries WHERE name = ? OR countryCode = ? LIMIT 1",
      [name, code]
    );
    const id = rows.length > 0 ? Number(rows[0].id) : NaN;
    return Number.isInteger(id) ? id : null;
  },

  async listAll() {
    const [rows] = await pool.query<LocationDbRow[]>(
      `SELECT ${LOCATION_COLUMNS}${LOCATION_FROM} ORDER BY l.id`
    );
    return rows.map(mapLocation);
  },

  async listByCompanyId(companyId) {
    const [rows] = await pool.query<LocationDbRow[]>(
      `SELECT ${LOCATION_COLUMNS}${LOCATION_FROM} WHERE l.companyId = ? ORDER BY l.id`,
      [companyId]
    );
    return rows.map(mapLocation);
  },

  async findById(id) {
    const [rows] = await pool.query<LocationDbRow[]>(
      `SELECT ${LOCATION_COLUMNS}${LOCATION_FROM} WHERE l.id = ? LIMIT 1`,
      [id]
    );
    return rows.length > 0 ? mapLocation(rows[0]) : null;
  },

  async findCompanyLocation({ companyId, locationId }) {
    const [rows] = await pool.query<LocationDbRow[]>(
      `SELECT ${LOCATION_COLUMNS}${LOCATION_FROM} WHERE l.id = ? AND l.companyId = ? LIMIT 1`,
      [locationId, companyId]
    );
    return rows.length > 0 ? mapLocation(rows[0]) : null;
  },

  async insert(data) {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO locations
         (companyId, title, address, postalCodes, countryId, latitude, longitude)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.companyId,
        data.title,
        data.address,
        data.postalCodes,
        data.countryId,
        data.latitude,
        data.longitude,
      ]
    );
    return result.insertId;
  },

  async deleteCompanyLocation({ companyId, locationId }) {
    const [result] = await pool.query<ResultSetHeader>(
      "DELETE FROM locations WHERE id = ? AND companyId = ?",
      [locationId, companyId]
    );
    return result.affectedRows > 0;
  },

  async updateAddress({ companyId, locationId, address }) {
    await pool.query(
      "UPDATE locations SET address = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ? AND companyId = ?",
      [address, locationId, companyId]
    );
  },

  async updateJobAddresses({ companyId, oldAddress, newAddress }) {
    await pool.query(
      "UPDATE jobPosts SET location = ? WHERE companyId = ? AND location = ?",
      [newAddress, companyId, oldAddress]
    );
  },
};
