// services/jobGroupService.ts
import type { RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";

export interface JobGroup {
  id: number;
  name: string;
}

// All job groups, in id order (the same order the old jobgroups.json had).
export async function getAllJobGroups(): Promise<JobGroup[]> {
  const [rows] = await pool.query<(JobGroup & RowDataPacket)[]>(
    "SELECT id, name FROM jobGroups ORDER BY id"
  );
  return rows;
}

// Names only. GET /job-groups returns this shape today, so the React side stays unchanged.
export async function getJobGroupNames(): Promise<string[]> {
  const groups = await getAllJobGroups();
  return groups.map((g) => g.name);
}