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
    // The legacy JSON has gender/age but no real birth dates, so birthDate is
    // left NULL. Every imported application starts with the default status.
    rows.push([
      Number(app.id),
      jobPostId,
      String(app.name ?? ""),
      String(app.email ?? ""),
      app.phone ?? null,
      null, // birthDate
      app.cvPath ?? null,
      toMysqlDateTime(app.appliedAt),
      "pending", // status
    ]);
  }

  await pool.query("DELETE FROM applications");
  if (rows.length > 0) {
    for (let i = 0; i < rows.length; i += 400) {
      await pool.query(
        `INSERT INTO applications
           (id, jobPostId, name, email, phone, birthDate, cvPath, appliedAt, status)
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
