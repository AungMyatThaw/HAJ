// SQL-backed job property section titles (previously client-only JSON).

import type { RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";

export async function getJobSectionTitles(): Promise<string[]> {
  const [rows] = await pool.query<(RowDataPacket & { name: string })[]>(
    "SELECT name FROM jobSectionTitles ORDER BY id"
  );
  return rows.map((row) => row.name);
}
