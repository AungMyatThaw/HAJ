// scripts/ImportApplications.ts
// One-time import of applications.json into the SQL applications table.
// Run from the server folder:  npx tsx src/scripts/ImportApplications.ts
//
// Run AFTER ImportJobTables.ts. JSON "jobId" strings are converted to the
// jobPostId foreign key. Orphan rows (jobs deleted long ago in JSON) are skipped.

import type { RowDataPacket } from "mysql2";
import { readTable } from "../infrastructure/jsonDB.js";
import { pool } from "../infrastructure/db.js";

// Rows sent in one INSERT query. Keeps each query small.
const INSERT_BATCH_SIZE = 400;
// Every imported application starts with this status.
const STATUS_PENDING = "pending";

interface ApplicationJson {
  id: number;
  jobId: string | number;
  name: string;
  email: string;
  phone?: string;
  cvPath?: string;
  appliedAt?: string;
}

// Date -> "YYYY-MM-DD HH:MM:SS" (UTC), the MySQL DATETIME text format.
function formatMysqlDateTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

function toMysqlDateTime(value: unknown): string {
  if (!value) return formatMysqlDateTime(new Date());
  if (value instanceof Date) return formatMysqlDateTime(value);
  const text = String(value);
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return formatMysqlDateTime(new Date());
  return formatMysqlDateTime(parsed);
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
      STATUS_PENDING, // status
    ]);
  }

  await pool.query("DELETE FROM applications");
  if (rows.length > 0) {
    for (let i = 0; i < rows.length; i += INSERT_BATCH_SIZE) {
      await pool.query(
        `INSERT INTO applications
           (id, jobPostId, name, email, phone, birthDate, cvPath, appliedAt, status)
         VALUES ?`,
        [rows.slice(i, i + INSERT_BATCH_SIZE)]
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
