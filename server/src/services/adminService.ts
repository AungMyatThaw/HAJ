// SQL-backed admin accounts and job-group assignments.

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";

export interface AdminRecord {
  id: number;
  companyId: number | null;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role: string;
  packageLevel?: number;
  assignedJobGroups: string[];
}

interface AdminDbRow extends RowDataPacket {
  id: number;
  companyId: number | null;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role: string;
}

// Columns read for every admin query.
const ADMIN_COLUMNS = "id, companyId, name, username, email, passwordHash, role";

// Name returned when the chief admin has no name and no username.
const DEFAULT_CHIEF_ADMIN_NAME = "Chief Admin";

function normalizeRole(role: unknown): "admin" | "chief" {
  return String(role).toLowerCase() === "chief" ? "chief" : "admin";
}

async function jobGroupIdMap(): Promise<Map<string, number>> {
  const [rows] = await pool.query<(RowDataPacket & { id: number; name: string })[]>(
    "SELECT id, name FROM jobGroups"
  );
  const map = new Map<string, number>();
  for (const row of rows) {
    map.set(String(row.name).trim().toLowerCase(), Number(row.id));
  }
  return map;
}

async function groupsByAdminId(adminIds: number[]): Promise<Map<number, string[]>> {
  const map = new Map<number, string[]>();
  if (adminIds.length === 0) return map;

  const placeholders = adminIds.map(() => "?").join(", ");
  const [rows] = await pool.query<(RowDataPacket & { adminId: number; name: string })[]>(
    `SELECT a.adminId, g.name
       FROM assignments a
       JOIN jobGroups g ON g.id = a.jobGroupId
      WHERE a.adminId IN (${placeholders})
      ORDER BY g.name`,
    adminIds
  );

  for (const row of rows) {
    const id = Number(row.adminId);
    const list = map.get(id) ?? [];
    list.push(String(row.name));
    map.set(id, list);
  }
  return map;
}

// Load the job groups of one admin, then build the AdminRecord.
async function mapAdminWithGroups(row: AdminDbRow, id: number): Promise<AdminRecord> {
  const groups = await groupsByAdminId([id]);
  return mapAdmin(row, groups.get(id) ?? []);
}

function mapAdmin(row: AdminDbRow, assignedJobGroups: string[]): AdminRecord {
  return {
    id: Number(row.id),
    companyId: row.companyId === null ? null : Number(row.companyId),
    name: row.name,
    username: row.username,
    email: row.email,
    passwordHash: row.passwordHash,
    role: normalizeRole(row.role),
    assignedJobGroups,
  };
}

export async function listAdmins(companyId?: number): Promise<AdminRecord[]> {
  const params: unknown[] = [];
  let where = "";
  if (companyId !== undefined) {
    where = "WHERE companyId = ?";
    params.push(companyId);
  }

  const [rows] = await pool.query<AdminDbRow[]>(
    `SELECT ${ADMIN_COLUMNS}
       FROM admins ${where}
      ORDER BY id`,
    params
  );

  const groups = await groupsByAdminId(rows.map((r) => Number(r.id)));
  return rows.map((r) => mapAdmin(r, groups.get(Number(r.id)) ?? []));
}

export async function getAdminById(id: number): Promise<AdminRecord | null> {
  const [rows] = await pool.query<AdminDbRow[]>(
    `SELECT ${ADMIN_COLUMNS}
       FROM admins WHERE id = ? LIMIT 1`,
    [id]
  );
  if (rows.length === 0) return null;
  return mapAdminWithGroups(rows[0], id);
}

export async function findAdminByUsernameOrEmail(value: string): Promise<AdminRecord | null> {
  const needle = value.trim().toLowerCase();
  const [rows] = await pool.query<AdminDbRow[]>(
    `SELECT ${ADMIN_COLUMNS}
       FROM admins
      WHERE LOWER(username) = ? OR LOWER(email) = ?
      LIMIT 1`,
    [needle, needle]
  );
  if (rows.length === 0) return null;
  return mapAdminWithGroups(rows[0], Number(rows[0].id));
}

export async function adminUsernameTaken(usernameOrName: string): Promise<boolean> {
  const needle = usernameOrName.trim().toLowerCase();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM admins
      WHERE LOWER(username) = ? OR LOWER(name) = ?
      LIMIT 1`,
    [needle, needle]
  );
  return rows.length > 0;
}

export async function adminEmailTaken(email: string): Promise<boolean> {
  const needle = email.trim().toLowerCase();
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM admins WHERE LOWER(email) = ? LIMIT 1",
    [needle]
  );
  return rows.length > 0;
}

async function replaceAssignments(adminId: number, groupNames: string[]): Promise<void> {
  await pool.query("DELETE FROM assignments WHERE adminId = ?", [adminId]);
  if (groupNames.length === 0) return;

  const idByName = await jobGroupIdMap();
  const ids: number[] = [];
  const seen = new Set<number>();
  for (const name of groupNames) {
    const id = idByName.get(String(name).trim().toLowerCase());
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  if (ids.length === 0) return;

  await pool.query(
    "INSERT INTO assignments (adminId, jobGroupId) VALUES ?",
    [ids.map((jobGroupId) => [adminId, jobGroupId])]
  );
}

export interface CreateAdminInput {
  companyId: number | null;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role: "admin" | "chief";
  /** Accepted for API compatibility; the SQL admins table has no package column. */
  packageLevel?: number | null;
  assignedJobGroups?: string[];
}

export async function createAdmin(input: CreateAdminInput): Promise<AdminRecord> {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO admins (companyId, name, username, email, passwordHash, role)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.companyId,
      input.name,
      input.username,
      input.email,
      input.passwordHash,
      input.role,
    ]
  );

  const id = result.insertId;
  await replaceAssignments(id, input.assignedJobGroups ?? []);
  const created = await getAdminById(id);
  if (!created) throw new Error("Failed to load the newly created admin.");
  return created;
}

export async function updateAdminCompanyId(adminId: number, companyId: number | null): Promise<void> {
  await pool.query("UPDATE admins SET companyId = ? WHERE id = ?", [companyId, adminId]);
}

export async function updateAdminPassword(adminId: number, passwordHash: string): Promise<void> {
  await pool.query("UPDATE admins SET passwordHash = ? WHERE id = ?", [passwordHash, adminId]);
}

export async function updateAdminAssignedGroups(
  adminId: number,
  groupNames: string[]
): Promise<AdminRecord | null> {
  const [rows] = await pool.query<RowDataPacket[]>("SELECT 1 FROM admins WHERE id = ? LIMIT 1", [adminId]);
  if (rows.length === 0) return null;
  await replaceAssignments(adminId, groupNames);
  return getAdminById(adminId);
}

export async function deleteAdminById(adminId: number): Promise<boolean> {
  const [result] = await pool.query<ResultSetHeader>("DELETE FROM admins WHERE id = ?", [adminId]);
  return result.affectedRows > 0;
}

export async function listChiefAdminEmailsByCompany(companyId: number): Promise<string[]> {
  const [rows] = await pool.query<(RowDataPacket & { email: string })[]>(
    `SELECT email FROM admins WHERE companyId = ? AND role = 'chief' ORDER BY id`,
    [companyId]
  );
  return rows.map((r) => r.email).filter(Boolean);
}

export async function findChiefAdminForCompany(
  companyId: number
): Promise<{ email: string; name: string } | null> {
  const [rows] = await pool.query<(RowDataPacket & { email: string; name: string; username: string })[]>(
    `SELECT email, name, username FROM admins
      WHERE companyId = ?
      ORDER BY (role = 'chief') DESC, id ASC
      LIMIT 1`,
    [companyId]
  );
  if (rows.length === 0 || !rows[0].email) return null;
  return {
    email: rows[0].email,
    name: rows[0].name || rows[0].username || DEFAULT_CHIEF_ADMIN_NAME,
  };
}
