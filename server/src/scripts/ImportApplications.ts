// scripts/ImportApplications.ts
// One-time import of applications.json into the SQL applications table.
// Run from the server folder:  npx tsx src/scripts/ImportApplications.ts
//
// Run AFTER ImportJobTables.ts. JSON "jobId" strings are converted to the
// jobPostId foreign key. Orphan rows (jobs deleted long ago in JSON) are skipped.

import type { RowDataPacket } from "mysql2";
import { readTable } from "../utils/jsonDB.js";
import { pool } from "../utils/db.js";

interface ApplicationJson {
  id: number;
  jobId: string | number;
  name: string;
  email: string;
  phone?: string;
  gender?: string;
  age?: string | number;
  cvPath?: string;
  appliedAt?: string;
}

function toMysqlDateTime(value: unknown): string {
  if (!value) return new Date().toISOString().slice(0, 19).replace("T", " ");
  if (value instanceof Date) return value.toISOString().slice(0, 19).replace("T", " ");
  const text = String(value);
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 19).replace("T", " ");
  return parsed.toISOString().slice(0, 19).replace("T", " ");
}

async function main(): Promise<void> {
  const applications = await readTable<ApplicationJson>("applications");
  const [jobRows] = await pool.query<(RowDataPacket & { id: number })[]>(
    "SELECT id FROM jobPosts"
  );
  const jobIds = new Set(jobRows.map((r) => Number(r.id)));

  const rows: unknown[][] = [];
  let skipped = 0;

  for (const app of applications) {
    const jobPostId = Number(app.jobId);
    if (!jobIds.has(jobPostId)) {
      skipped += 1;
      continue;
    }
    const numericAge = Number(app.age);
    // applications.age is TINYINT UNSIGNED (0-255); the JSON contains "-46".
    const validAge = Number.isInteger(numericAge) && numericAge >= 0 && numericAge <= 255
      ? numericAge
      : null;
    rows.push([
      Number(app.id),
      jobPostId,
      String(app.name ?? ""),
      String(app.email ?? ""),
      app.phone ?? null,
      app.gender ?? null,
      validAge,
      app.cvPath ?? null,
      toMysqlDateTime(app.appliedAt),
    ]);
  }

  await pool.query("DELETE FROM applications");
  if (rows.length > 0) {
    for (let i = 0; i < rows.length; i += 400) {
      await pool.query(
        `INSERT INTO applications
           (id, jobPostId, name, email, phone, gender, age, cvPath, appliedAt)
         VALUES ?`,
        [rows.slice(i, i + 400)]
      );
    }
  }

  console.log(`Applications imported: ${rows.length} (skipped ${skipped} orphan rows).`);
  await pool.end();
}

main().catch((error: unknown) => {
  console.error("Import failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
