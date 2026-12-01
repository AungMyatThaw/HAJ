import type { RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import type { CountryRow } from "../types/job.js";

// A country with MORE than this many job posts goes in the "common" list.
const COMMON_THRESHOLD = 10;

// RowDataPacket is mysql2's base type for a result row; we add our own columns on top.
interface CountryCountRow extends RowDataPacket {
  code: string;
  name: string;
  jobCount: number;
}

export async function getCountryOptions(): Promise<{
  common: CountryRow[];
  others: CountryRow[];
}> {
  // One query replaces: read countries + read all jobs + count in a JS Map.
  // LEFT JOIN keeps countries that have zero jobs (they go to "others").
  const [rows] = await pool.query<CountryCountRow[]>(
    `SELECT c.countryCode AS code, c.name, COUNT(j.id) AS jobCount
       FROM countries c
       LEFT JOIN jobPosts j ON j.countryId = c.id
      GROUP BY c.id, c.countryCode, c.name
      ORDER BY c.name`
  );

  const common: CountryRow[] = [];
  const others: CountryRow[] = [];

  for (const r of rows) {
    const country: CountryRow = { code: r.code, name: r.name };
    if (Number(r.jobCount) > COMMON_THRESHOLD) {
      common.push(country);
    } else {
      others.push(country);
    }
  }

  return { common, others };
}