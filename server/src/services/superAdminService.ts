// SQL-backed super admin accounts (used by /system-admin/login).

import type { RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";

export interface SuperAdminUser {
  id: number;
  userName: string;
  email: string;
  passwordHash: string;
  role?: string;
}

interface SuperAdminDbRow extends RowDataPacket {
  id: number;
  userName: string;
  email: string;
  passwordHash: string;
  role: string | null;
}

export async function listSuperAdmins(): Promise<SuperAdminUser[]> {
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
}

export async function updateSuperAdminPasswordHash(
  id: number,
  passwordHash: string
): Promise<void> {
  await pool.query("UPDATE superAdmins SET passwordHash = ? WHERE id = ?", [passwordHash, id]);
}
