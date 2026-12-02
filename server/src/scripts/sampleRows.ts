// scripts/sampleRows.ts
// Writes the first SAMPLE_ROW_COUNT (3) rows of each JSON table to sample-rows.json (private fields masked).
// Run from the server folder:  npx tsx src/scripts/sampleRows.ts
import { promises as fs } from "fs";
import { readTable } from "../infrastructure/jsonDB.js";

// How many rows to copy from each table.
const SAMPLE_ROW_COUNT = 3;
// Output file, written in the current folder.
const OUTPUT_FILE = "sample-rows.json";
// Text that replaces a private value.
const MASK_TEXT = "***masked***";

const TABLES = [
  "admins",
  "applications",
  "approvalRequests",
  "companies",
  "companiesSelectedValues",
  "jobgroups",
  "jobemploymenttypes",
  "jobposts",
  "jobproperties",
  "jobsalaries",
  "jobSectionTitles",
  "jobStatus",
  "locations",
  "planList",
  "skillcategories",
  "skillkeys",
  "skillsets",
];

// Any field with one of these names is replaced before the sample is written.
const MASKED = new Set(["email", "phone", "passwordHash", "password", "username", "otp"]);

function mask(row: unknown): unknown {
  if (typeof row !== "object" || row === null) return row;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row as Record<string, unknown>)) {
    out[key] = MASKED.has(key) ? MASK_TEXT : value;
  }
  return out;
}

async function main(): Promise<void> {
  const result: Record<string, unknown> = {};

  for (const name of TABLES) {
    try {
      const rows = await readTable<unknown>(name);
      result[name] = { totalRows: rows.length, sample: rows.slice(0, SAMPLE_ROW_COUNT).map(mask) };
    } catch (err: unknown) {
      result[name] = { error: err instanceof Error ? err.message : String(err) };
    }
  }

  await fs.writeFile(OUTPUT_FILE, JSON.stringify(result, null, 2));
  console.log(`Wrote ${OUTPUT_FILE}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});