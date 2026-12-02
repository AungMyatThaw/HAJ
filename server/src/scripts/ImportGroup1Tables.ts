// scripts/ImportGroup1Tables.ts
// One-time import for FK-bearing group 1 tables from models/data/*.json into MySQL.
// Run from the server folder:  npx tsx src/scripts/ImportGroup1Tables.ts
//
// Covered here (in dependency order):
//   admins, assignments, plans, locations
//
// Notes:
// - admins.assignedJobGroups (names) are normalized into assignments (adminId, jobGroupId).
// - JSON admin companyId 0 becomes NULL.
// - plans.packageLvl is INT (number of days); JSON "Plan 1" -> 30, etc.
// - plans dates are DATE; notifiedMilestone is not stored in SQL.
// - locations has ONE address column (VARCHAR(500) NOT NULL). The JSON
//   displayAddress/address values are merged into it, falling back to title.
// - JSON locations.country strings are resolved to countries.id; unknown or
//   empty values stay NULL (the old column was nullable).

import type { RowDataPacket } from "mysql2";
import { readTable } from "../infrastructure/jsonDB.js";
import { pool } from "../infrastructure/db.js";
import { hashPasswordIfPlain } from "../domain/password.js";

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

// Used when packageLvl cannot be read. Same as Plan 1.
const DEFAULT_PLAN_DAYS = 30;
// Plan numbers go from 1 to 4. A bigger number is already a day count.
const MAX_PLAN_NUMBER = 4;
// How many unknown job group references to print before "... and N more".
const MAX_LISTED_WARNINGS = 20;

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
    if (numeric <= MAX_PLAN_NUMBER) return PACKAGE_DAYS[`plan${numeric}`];
    return Math.trunc(numeric);
  }

  return DEFAULT_PLAN_DAYS;
}

// Read a JSON date. Numbers (or digit-only strings) are Unix milliseconds.
// Empty or invalid values give null.
function parseJsonDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date =
    typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value))
      ? new Date(Number(value))
      : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

// -> "YYYY-MM-DD" (SQL DATE)
function toSqlDate(value: unknown): string | null {
  const date = parseJsonDate(value);
  if (date === null) return null;
  return date.toISOString().slice(0, 10);
}

// -> "YYYY-MM-DD HH:MM:SS" (SQL DATETIME, UTC)
function toSqlDatetime(value: unknown): string | null {
  const date = parseJsonDate(value);
  if (date === null) return null;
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
    for (const m of missing.slice(0, MAX_LISTED_WARNINGS)) console.warn(`    - ${m}`);
    if (missing.length > MAX_LISTED_WARNINGS) console.warn(`    ... and ${missing.length - MAX_LISTED_WARNINGS} more`);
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

async function importPlans(): Promise<number> {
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
    `INSERT INTO plans (id, companyId, startDate, endDate, packageLvl, isActive) VALUES ?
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

// JSON country labels are free text (English, Burmese, Japanese and French).
// Map the localized spellings we know, then fall back to the ISO code / English
// name imported from countries.json. Anything unknown stays NULL.
const COUNTRY_CODE_ALIASES: Record<string, string> = {
  "မြန်မာ": "MM",
  myanmar: "MM",
  "日本": "JP",
  japan: "JP",
  france: "FR",
  "guinée": "GN",
  guinea: "GN",
};

interface CountryLookup {
  byCode: Map<string, number>;
  byName: Map<string, number>;
}

async function loadCountryLookup(): Promise<CountryLookup> {
  const [rows] = await pool.query<
    (RowDataPacket & { id: number; countryCode: string; name: string })[]
  >("SELECT id, countryCode, name FROM countries");
  const byCode = new Map<string, number>();
  const byName = new Map<string, number>();
  for (const row of rows) {
    byCode.set(String(row.countryCode).trim().toUpperCase(), Number(row.id));
    byName.set(String(row.name).trim().toLowerCase(), Number(row.id));
  }
  return { byCode, byName };
}

function resolveCountryId({
  raw,
  lookup,
}: {
  raw: string | null | undefined;
  lookup: CountryLookup;
}): number | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const key = text.toLowerCase();
  const code = COUNTRY_CODE_ALIASES[key] ?? text.toUpperCase();
  return lookup.byCode.get(code.toUpperCase()) ?? lookup.byName.get(key) ?? null;
}

async function importLocations(): Promise<number> {
  const [locations, lookup] = await Promise.all([
    readTable<LocationJson>("locations"),
    loadCountryLookup(),
  ]);
  const rows = locations.map((loc) => {
    // The single `address` column holds the admin-visible text. Older rows only
    // had `address`; a few only had a title, so keep the old fallback chain.
    const address =
      (loc.displayAddress && String(loc.displayAddress).trim()) ||
      (loc.address && String(loc.address).trim()) ||
      (loc.title && String(loc.title).trim()) ||
      "";
    return [
      Number(loc.id),
      Number(loc.companyId),
      resolveCountryId({ raw: loc.country, lookup }),
      toNullableString(loc.postalCodes),
      String(loc.title ?? ""),
      address,
      toNullableDecimal(loc.latitude),
      toNullableDecimal(loc.longitude),
      toSqlDatetime(loc.createdAt ?? new Date().toISOString()),
      toSqlDatetime(loc.updatedAt ?? new Date().toISOString()),
    ];
  });
  if (rows.length === 0) return 0;

  await pool.query(
    `INSERT INTO locations
       (id, companyId, countryId, postalCodes, title, address, latitude, longitude, createdAt, updatedAt)
     VALUES ?
     ON DUPLICATE KEY UPDATE
       companyId = VALUES(companyId),
       countryId = VALUES(countryId),
       postalCodes = VALUES(postalCodes),
       title = VALUES(title),
       address = VALUES(address),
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
  const plans = await importPlans();
  const locations = await importLocations();

  console.log("Group 1 tables imported:");
  console.log(`  admins       : ${admins}`);
  console.log(`  assignments  : ${assignments}`);
  console.log(`  plans        : ${plans}`);
  console.log(`  locations    : ${locations}`);

  await pool.end();
}

main().catch((error: unknown) => {
  console.error("Import failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
