// scripts/ImportGroup1Tables.ts
// One-time import for FK-bearing group 1 tables from models/data/*.json into MySQL.
// Run from the server folder:  npx tsx src/scripts/ImportGroup1Tables.ts
//
// Covered here (in dependency order):
//   admins, assignments, planList, locations
//
// Notes:
// - admins.assignedJobGroups (names) are normalized into assignments (adminId, jobGroupId).
// - JSON admin companyId 0 becomes NULL.
// - planList.packageLvl is INT (number of days); JSON "Plan 1" -> 30, etc.
// - planList dates are DATE; notifiedMilestone is not stored in SQL.
// - locations.displayAddress falls back to address/title when missing.

import type { RowDataPacket } from "mysql2";
import { readTable } from "../utils/jsonDB.js";
import { pool } from "../utils/db.js";
import { hashPasswordIfPlain } from "../utils/passwordHash.js";

interface AdminJson {
  id: number;
  companyId?: number | null;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role?: string;
  assignedJobGroups?: string[];
}

interface PlanJson {
  id: number;
  companyId: number;
  startDate: string;
  endDate: string;
  packageLvl: string | number;
  isActive?: boolean;
}

interface LocationJson {
  id: number;
  companyId: number;
  title?: string;
  displayAddress?: string;
  address?: string;
  postalCodes?: string;
  country?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  createdAt?: string | number | null;
  updatedAt?: string | number | null;
}

const PACKAGE_DAYS: Record<string, number> = {
  "plan1": 30,
  "plan 1": 30,
  "plan2": 90,
  "plan 2": 90,
  "plan3": 180,
  "plan 3": 180,
  "plan4": 360,
  "plan 4": 360,
};

function planPackageLvlToDays(value: string | number): number {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.trunc(value);
  }

  const text = String(value ?? "").trim();
  const mapped = PACKAGE_DAYS[text.toLowerCase()];
  if (mapped) return mapped;

  const numeric = Number(text);
  if (Number.isFinite(numeric) && numeric > 0) {
    // "1"/"2" means Plan 1/Plan 2; anything larger is already a day count.
    if (numeric <= 4) return PACKAGE_DAYS[`plan${numeric}`];
    return Math.trunc(numeric);
  }

  return 30;
}

function toSqlDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const date =
    typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value))
      ? new Date(Number(value))
      : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

function toSqlDatetime(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const date =
    typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value))
      ? new Date(Number(value))
      : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 19).replace("T", " ");
}

function toBool(value: unknown): 0 | 1 {
  return value === true || value === 1 || value === "1" ? 1 : 0;
}

function toNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value);
  return text === "" ? null : text;
}

function toNullableDecimal(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

async function importAdmins(): Promise<number> {
  const admins = await readTable<AdminJson>("admins");
  const rows = admins.map((a) => {
    const companyId = a.companyId === undefined || a.companyId === null ? null : Number(a.companyId);
    return [
      Number(a.id),
      companyId && companyId > 0 ? companyId : null,
      String(a.name ?? ""),
      String(a.username ?? ""),
      String(a.email ?? ""),
      hashPasswordIfPlain(String(a.passwordHash ?? "")),
      a.role === "chief" ? "chief" : "admin",
    ];
  });
  if (rows.length === 0) return 0;

  await pool.query(
    `INSERT INTO admins (id, companyId, name, username, email, passwordHash, role) VALUES ?
     ON DUPLICATE KEY UPDATE
       companyId = VALUES(companyId),
       name = VALUES(name),
       username = VALUES(username),
       email = VALUES(email),
       passwordHash = VALUES(passwordHash),
       role = VALUES(role)`,
    [rows]
  );
  return rows.length;
}

async function importAssignments(): Promise<number> {
  const admins = await readTable<AdminJson>("admins");
  const [groupRows] = await pool.query<(RowDataPacket & { id: number; name: string })[]>(
    "SELECT id, name FROM jobGroups"
  );
  const groupIdByName = new Map<string, number>();
  for (const g of groupRows) {
    groupIdByName.set(String(g.name).trim().toLowerCase(), Number(g.id));
  }

  const pairs: [number, number][] = [];
  const seen = new Set<string>();
  const missing: string[] = [];

  for (const admin of admins) {
    const groups = Array.isArray(admin.assignedJobGroups) ? admin.assignedJobGroups : [];
    for (const name of groups) {
      const keyName = String(name).trim().toLowerCase();
      const jobGroupId = groupIdByName.get(keyName);
      if (!jobGroupId) {
        missing.push(`admin ${admin.id} -> "${name}"`);
        continue;
      }
      const key = `${admin.id}:${jobGroupId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push([Number(admin.id), jobGroupId]);
    }
  }

  if (missing.length > 0) {
    console.warn(`  assignments: skipped ${missing.length} unknown job group reference(s):`);
    for (const m of missing.slice(0, 20)) console.warn(`    - ${m}`);
    if (missing.length > 20) console.warn(`    ... and ${missing.length - 20} more`);
  }

  const adminIds = admins.map((a) => Number(a.id));
  if (adminIds.length > 0) {
    const placeholders = adminIds.map(() => "?").join(", ");
    await pool.query(`DELETE FROM assignments WHERE adminId IN (${placeholders})`, adminIds);
  }

  if (pairs.length > 0) {
    await pool.query("INSERT INTO assignments (adminId, jobGroupId) VALUES ?", [pairs]);
  }

  return pairs.length;
}

async function importPlanList(): Promise<number> {
  const plans = await readTable<PlanJson>("planList");
  const rows = plans.map((p) => [
    Number(p.id),
    Number(p.companyId),
    toSqlDate(p.startDate),
    toSqlDate(p.endDate),
    planPackageLvlToDays(p.packageLvl),
    toBool(p.isActive ?? true),
  ]);
  if (rows.length === 0) return 0;

  await pool.query(
    `INSERT INTO planList (id, companyId, startDate, endDate, packageLvl, isActive) VALUES ?
     ON DUPLICATE KEY UPDATE
       companyId = VALUES(companyId),
       startDate = VALUES(startDate),
       endDate = VALUES(endDate),
       packageLvl = VALUES(packageLvl),
       isActive = VALUES(isActive)`,
    [rows]
  );
  return rows.length;
}

async function importLocations(): Promise<number> {
  const locations = await readTable<LocationJson>("locations");
  const rows = locations.map((loc) => {
    const displayAddress =
      (loc.displayAddress && String(loc.displayAddress).trim()) ||
      (loc.address && String(loc.address).trim()) ||
      (loc.title && String(loc.title).trim()) ||
      "";
    const address = toNullableString(loc.address);
    return [
      Number(loc.id),
      Number(loc.companyId),
      String(loc.title ?? ""),
      displayAddress,
      address,
      toNullableString(loc.postalCodes),
      toNullableString(loc.country),
      toNullableDecimal(loc.latitude),
      toNullableDecimal(loc.longitude),
      toSqlDatetime(loc.createdAt),
      toSqlDatetime(loc.updatedAt),
    ];
  });
  if (rows.length === 0) return 0;

  await pool.query(
    `INSERT INTO locations
       (id, companyId, title, displayAddress, address, postalCodes, country, latitude, longitude, createdAt, updatedAt)
     VALUES ?
     ON DUPLICATE KEY UPDATE
       companyId = VALUES(companyId),
       title = VALUES(title),
       displayAddress = VALUES(displayAddress),
       address = VALUES(address),
       postalCodes = VALUES(postalCodes),
       country = VALUES(country),
       latitude = VALUES(latitude),
       longitude = VALUES(longitude),
       createdAt = COALESCE(VALUES(createdAt), createdAt),
       updatedAt = COALESCE(VALUES(updatedAt), updatedAt)`,
    [rows]
  );
  return rows.length;
}

async function main(): Promise<void> {
  const admins = await importAdmins();
  const assignments = await importAssignments();
  const plans = await importPlanList();
  const locations = await importLocations();

  console.log("Group 1 tables imported:");
  console.log(`  admins       : ${admins}`);
  console.log(`  assignments  : ${assignments}`);
  console.log(`  planList     : ${plans}`);
  console.log(`  locations    : ${locations}`);

  await pool.end();
}

main().catch((error: unknown) => {
  console.error("Import failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
