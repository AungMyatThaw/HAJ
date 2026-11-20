// utils/importCountries.ts
// One-time import: countries.json -> countries table.
// Run from the server folder:  npx tsx src/utils/importCountries.ts

console.log("user:", process.env.DB_USER, "| password length:", process.env.DB_PASSWORD?.length);


import { readTable } from "./jsonDB.js";
import { pool } from "./db.js";
import type { CountryRow } from "../types/job.js";

async function main(): Promise<void> {
  const countries = await readTable<CountryRow>("countries");

  // "VALUES ?" with an array of arrays inserts every row in one query.
  const values = countries.map((c) => [c.code, c.name]);

  // ON DUPLICATE KEY UPDATE makes the script safe to run twice
  // (countryCode is UNIQUE, so an existing code just gets its name refreshed).
  const [result] = await pool.query(
    "INSERT INTO countries (countryCode, name) VALUES ? ON DUPLICATE KEY UPDATE name = VALUES(name)",
    [values]
  );

  console.log(`Imported ${countries.length} countries.`, result);
  await pool.end(); // close the pool so the script can exit
}

main().catch((err: unknown) => {
  console.error("Import failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});