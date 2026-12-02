// scripts/importJobGroups.ts
// One-time import: jobgroups.json -> jobGroups table. Safe to run twice.
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { pool } from "../infrastructure/db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const jsonPath = path.resolve(__dirname, "../models/data/jobgroups.json");

async function main() {
  const parsed = JSON.parse(await fs.readFile(jsonPath, "utf-8"));

  // Two formats existed: ["IT", "Sales"] (id = position + 1) or [{ id, name, ... }]
  const rows: { id: number; name: string }[] = parsed.map((g: any, i: number) =>
    typeof g === "string"
      ? { id: i + 1, name: g.trim() }
      : { id: Number(g.id), name: String(g.name).trim() }
  );

  // jobGroups.name is UNIQUE (case-insensitive), so keep the first row of each name.
  const seen = new Set<string>();
  const unique: { id: number; name: string }[] = [];
  for (const row of rows) {
    const key = row.name.toLowerCase();
    if (seen.has(key)) {
      console.warn(`Skipped duplicate name "${row.name}" (id ${row.id}). Anything pointing at id ${row.id} must use the first one.`);
      continue;
    }
    seen.add(key);
    unique.push(row);
  }

  await pool.query(
    "INSERT INTO jobGroups (id, name) VALUES ? ON DUPLICATE KEY UPDATE name = VALUES(name)",
    [unique.map((r) => [r.id, r.name])]
  );

  const [count] = await pool.query("SELECT COUNT(*) AS n FROM jobGroups");
  console.log(`Imported ${unique.length} job groups.`, count);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});