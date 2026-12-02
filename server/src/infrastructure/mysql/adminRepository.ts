// MySQL implementation of AdminRepository (admins, assignments, superAdmins).

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import type {
  AdminContactRow,
  AdminRecord,
  AdminRepository,
  NewAdminRow,
  SuperAdminUser,
} from "../../domain/ports/adminRepository.js";

interface AdminDbRow extends RowDataPacket {
  id: number;
  companyId: number | null;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role: string;
}

interface SuperAdminDbRow extends RowDataPacket {
  id: number;
  userName: string;
  email: string;
  passwordHash: string;
  role: string | null;
}

// Columns read for every admin query.
const ADMIN_COLUMNS = "id, companyId, name, username, email, passwordHash, role";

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

function mapAdmin({
  row,
  assignedJobGroups,
}: {
  row: AdminDbRow;
  assignedJobGroups: string[];
}): AdminRecord {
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

// Load the job groups of one admin, then build the AdminRecord.
async function mapAdminWithGroups({
  row,
  id,
}: {
  row: AdminDbRow;
  id: number;
}): Promise<AdminRecord> {
  const groups = await groupsByAdminId([id]);
  return mapAdmin({ row, assignedJobGroups: groups.get(id) ?? [] });
}

export const mysqlAdminRepository: AdminRepository = {
  async list(companyId?: number): Promise<AdminRecord[]> {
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
    return rows.map((r) => mapAdmin({ row: r, assignedJobGroups: groups.get(Number(r.id)) ?? [] }));
  },

  async findById(id: number): Promise<AdminRecord | null> {
    const [rows] = await pool.query<AdminDbRow[]>(
      `SELECT ${ADMIN_COLUMNS}
         FROM admins WHERE id = ? LIMIT 1`,
      [id]
    );
    if (rows.length === 0) return null;
    return mapAdminWithGroups({ row: rows[0], id });
  },

  async findByUsernameOrEmail(needle: string): Promise<AdminRecord | null> {
    const [rows] = await pool.query<AdminDbRow[]>(
      `SELECT ${ADMIN_COLUMNS}
         FROM admins
        WHERE LOWER(username) = ? OR LOWER(email) = ?
        LIMIT 1`,
      [needle, needle]
    );
    if (rows.length === 0) return null;
    return mapAdminWithGroups({ row: rows[0], id: Number(rows[0].id) });
  },

  async usernameOrNameExists(needle: string): Promise<boolean> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM admins
        WHERE LOWER(username) = ? OR LOWER(name) = ?
        LIMIT 1`,
      [needle, needle]
    );
    return rows.length > 0;
  },

  async emailExists(needle: string): Promise<boolean> {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT 1 FROM admins WHERE LOWER(email) = ? LIMIT 1",
      [needle]
    );
    return rows.length > 0;
  },

  async exists(id: number): Promise<boolean> {
    const [rows] = await pool.query<RowDataPacket[]>("SELECT 1 FROM admins WHERE id = ? LIMIT 1", [id]);
    return rows.length > 0;
  },

  async insert(row: NewAdminRow): Promise<number> {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO admins (companyId, name, username, email, passwordHash, role)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [row.companyId, row.name, row.username, row.email, row.passwordHash, row.role]
    );
    return result.insertId;
  },

  async replaceAssignments({ adminId, groupNames }: { adminId: number; groupNames: string[] }): Promise<void> {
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
  },

  async updateCompanyId({ adminId, companyId }: { adminId: number; companyId: number | null }): Promise<void> {
    await pool.query("UPDATE admins SET companyId = ? WHERE id = ?", [companyId, adminId]);
  },

  async updatePassword({ adminId, passwordHash }: { adminId: number; passwordHash: string }): Promise<void> {
    await pool.query("UPDATE admins SET passwordHash = ? WHERE id = ?", [passwordHash, adminId]);
  },

  async deleteById(adminId: number): Promise<boolean> {
    const [result] = await pool.query<ResultSetHeader>("DELETE FROM admins WHERE id = ?", [adminId]);
    return result.affectedRows > 0;
  },

  async listChiefEmailsByCompany(companyId: number): Promise<string[]> {
    const [rows] = await pool.query<(RowDataPacket & { email: string })[]>(
      `SELECT email FROM admins WHERE companyId = ? AND role = 'chief' ORDER BY id`,
      [companyId]
    );
    return rows.map((r) => r.email);
  },

  async findFirstContactForCompany(companyId: number): Promise<AdminContactRow | null> {
    const [rows] = await pool.query<(RowDataPacket & { email: string; name: string; username: string })[]>(
      `SELECT email, name, username FROM admins
        WHERE companyId = ?
        ORDER BY (role = 'chief') DESC, id ASC
        LIMIT 1`,
      [companyId]
    );
    if (rows.length === 0) return null;
    return { email: rows[0].email, name: rows[0].name, username: rows[0].username };
  },

  async listSuperAdmins(): Promise<SuperAdminUser[]> {
    const [rows] = await pool.query<SuperAdminDbRow[]>(
      "SELECT id, userName, email, passwordHash, role FROM superAdmins ORDER BY id"
    );
    return rows.map((row) => ({
      id: Number(row.id),
      userName: row.userName,
      email: row.email,
      passwordHash: row.passwordHash,
      role: row.role ?? undefined,
    }));
  },

  async updateSuperAdminPasswordHash({ id, passwordHash }: { id: number; passwordHash: string }): Promise<void> {
    await pool.query("UPDATE superAdmins SET passwordHash = ? WHERE id = ?", [passwordHash, id]);
  },
};
