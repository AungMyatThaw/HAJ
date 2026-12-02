// scripts/ImportSkillTables.ts
// One-time import for skillCategories and skillKeys from models/data/*.json.
// Run from the server folder:  npx tsx src/scripts/ImportSkillTables.ts
//
// Note: job skills live in the jobSkills table and are imported by ImportJobTables.ts.

import { readTable } from "../infrastructure/jsonDB.js";
import { pool } from "../infrastructure/db.js";

interface SkillCategoryJson {
  id: number;
  companyId: number;
  name: string;
}

interface SkillKeyJson {
  id: number;
  skillCategoryId: number;
  name: string;
}

async function importSkillCategories(): Promise<number> {
  const categories = await readTable<SkillCategoryJson>("skillcategories");
  const rows = categories.map((c) => [
    Number(c.id),
    Number(c.companyId),
    String(c.name ?? ""),
  ]);
  if (rows.length === 0) return 0;

  await pool.query(
    `INSERT INTO skillCategories (id, companyId, name) VALUES ?
     ON DUPLICATE KEY UPDATE
       companyId = VALUES(companyId),
       name = VALUES(name)`,
    [rows]
  );
  return rows.length;
}

async function importSkillKeys(): Promise<number> {
  const keys = await readTable<SkillKeyJson>("skillkeys");
  const rows = keys.map((k) => [
    Number(k.id),
    Number(k.skillCategoryId),
    String(k.name ?? ""),
  ]);
  if (rows.length === 0) return 0;

  await pool.query(
    `INSERT INTO skillKeys (id, skillCategoryId, name) VALUES ?
     ON DUPLICATE KEY UPDATE
       skillCategoryId = VALUES(skillCategoryId),
       name = VALUES(name)`,
    [rows]
  );
  return rows.length;
}

async function main(): Promise<void> {
  const categories = await importSkillCategories();
  const keys = await importSkillKeys();

  console.log("Skill tables imported:");
  console.log(`  skillCategories : ${categories}`);
  console.log(`  skillKeys       : ${keys}`);

  await pool.end();
}

main().catch((error: unknown) => {
  console.error("Import failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
