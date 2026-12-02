// scripts/ImportStandaloneTables.ts
// One-time import: standalone (non-FK) tables from models/data/*.json into MySQL.
// Run from the server folder:  npx tsx src/scripts/ImportStandaloneTables.ts
//
// Covered here:
//   jobSectionTitles, companies, companyImages, otps, registerSessions, superAdmins
// Tables with foreign keys (admins, assignments, plans, locations, jobs, ...)
// will be imported in a later pass once their parent tables are populated.

import { readTable } from "../infrastructure/jsonDB.js";
import { pool } from "../infrastructure/db.js";
import { hashPasswordIfPlain } from "../domain/password.js";
import type { CompanyRow } from "../domain/job.js";

interface OtpJson {
  email: string;
  otp: string;
  attempts?: number;
  used?: boolean;
  createdAt?: number | string;
}

interface RegisterSessionJson {
  sid: string;
  step?: number;
  email: string;
  packageLevel?: number; // JSON name; the SQL column is packageLvl
  otpVerified?: boolean;
  createdAt?: number | string;
}

interface SuperAdminJson {
  id: number;
  userName: string;
  email: string;
  passwordHash: string;
  role: string;
}

type SqlScalar = string | number | null;

// OTPs and register sessions expire this long after createdAt.
const EXPIRY_DAYS = 2;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The JSON files store timestamps as Unix milliseconds. SQL wants DATETIME. */
function toDatetime(value: unknown): SqlScalar {
  if (value === null || value === undefined || value === "") return null;

  const date =
    typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value))
      ? new Date(Number(value))
      : new Date(String(value));

  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 19).replace("T", " ");
}

/** expiresAt is computed in code as createdAt + EXPIRY_DAYS. */
function toExpiry(value: unknown): SqlScalar {
  const created = toDatetime(value);
  if (created === null) return null;
  const date = new Date(`${String(created).replace(" ", "T")}Z`);
  return new Date(date.getTime() + EXPIRY_DAYS * MS_PER_DAY)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
}

function toBool(value: unknown): 0 | 1 {
  return value === true || value === 1 || value === "1" ? 1 : 0;
}

function toNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text === "" ? null : text;
}

async function importJobSectionTitles(): Promise<number> {
  const titles = await readTable<string>("jobSectionTitles");
  const rows = titles.map((title, index) => [index + 1, String(title).trim()]);

  if (rows.length === 0) return 0;

  // Explicit ids keep the original JSON order and make the import re-runnable.
  await pool.query(
    `INSERT INTO jobSectionTitles (id, name) VALUES ?
     ON DUPLICATE KEY UPDATE name = VALUES(name)`,
    [rows]
  );

  return rows.length;
}

async function importCompanies(): Promise<{ companies: number; images: number }> {
  const companies = await readTable<CompanyRow & { description?: string }>("companies");

  const companyRows = companies.map((company) => [
    Number(company.id),
    String(company.name),
    toNullableString(company.prefix),
    toNullableString(company.logo),
    toNullableString(company.companyPhone),
    toNullableString((company as { description?: string }).description),
  ]);

  if (companyRows.length > 0) {
    await pool.query(
      `INSERT INTO companies (id, name, prefix, logo, companyPhone, description) VALUES ?
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         prefix = VALUES(prefix),
         logo = VALUES(logo),
         companyPhone = VALUES(companyPhone),
         description = VALUES(description)`,
      [companyRows]
    );
  }

  // Public display selections are the only JSON columns. Only write them when
  // the JSON row actually has them, so re-imports never erase settings that
  // were saved later through the admin UI.
  for (const company of companies) {
    const raw = company as CompanyRow & {
      displayLocationIds?: number[];
      displayImages?: string[];
    };
    if (raw.displayLocationIds === undefined && raw.displayImages === undefined) continue;
    await pool.query(
      "UPDATE companies SET displayLocationIds = ?, displayImages = ? WHERE id = ?",
      [
        raw.displayLocationIds === undefined ? null : JSON.stringify(raw.displayLocationIds),
        raw.displayImages === undefined ? null : JSON.stringify(raw.displayImages),
        Number(raw.id),
      ]
    );
  }

  // Images are an array inside each company JSON row, but a separate SQL table.
  // Clear the old rows for these companies first so re-running never duplicates them.
  const imageRows: [number, string][] = [];
  for (const company of companies) {
    for (const url of company.images ?? []) {
      if (url) imageRows.push([Number(company.id), String(url)]);
    }
  }

  if (companies.length > 0) {
    const placeholders = companies.map(() => "?").join(", ");
    await pool.query(
      `DELETE FROM companyImages WHERE companyId IN (${placeholders})`,
      companies.map((company) => Number(company.id))
    );
  }

  if (imageRows.length > 0) {
    await pool.query(
      "INSERT INTO companyImages (companyId, url) VALUES ?",
      [imageRows]
    );
  }

  return { companies: companyRows.length, images: imageRows.length };
}

async function importOtps(): Promise<number> {
  const otps = await readTable<OtpJson>("otps");
  const rows = otps.map((otp, index) => [
    index + 1,
    String(otp.otp),
    String(otp.email),
    Number(otp.attempts ?? 0),
    toBool(otp.used),
    toDatetime(otp.createdAt),
    toExpiry(otp.createdAt),
  ]);

  if (rows.length === 0) return 0;

  await pool.query(
    `INSERT INTO otps (id, otp, email, attempts, used, createdAt, expiresAt) VALUES ?
     ON DUPLICATE KEY UPDATE
       otp = VALUES(otp),
       email = VALUES(email),
       attempts = VALUES(attempts),
       used = VALUES(used),
       createdAt = VALUES(createdAt),
       expiresAt = VALUES(expiresAt)`,
    [rows]
  );

  return rows.length;
}

async function importRegisterSessions(): Promise<number> {
  const sessions = await readTable<RegisterSessionJson>("registerSessions");
  const rows = sessions.map((session, index) => [
    index + 1,
    String(session.sid),
    Number(session.step ?? 1),
    String(session.email),
    session.packageLevel === undefined ? null : Number(session.packageLevel),
    toBool(session.otpVerified),
    toDatetime(session.createdAt),
    toExpiry(session.createdAt),
  ]);

  if (rows.length === 0) return 0;

  await pool.query(
    `INSERT INTO registerSessions
       (id, sid, step, email, packageLvl, otpVerified, createdAt, expiresAt)
     VALUES ?
     ON DUPLICATE KEY UPDATE
       step = VALUES(step),
       email = VALUES(email),
       packageLvl = VALUES(packageLvl),
       otpVerified = VALUES(otpVerified),
       createdAt = VALUES(createdAt),
       expiresAt = VALUES(expiresAt)`,
    [rows]
  );

  return rows.length;
}

async function importSuperAdmins(): Promise<number> {
  const admins = await readTable<SuperAdminJson>("superAdmins");
  const rows = admins.map((admin) => [
    Number(admin.id),
    String(admin.userName),
    String(admin.email),
    hashPasswordIfPlain(String(admin.passwordHash)),
    String(admin.role),
  ]);

  if (rows.length === 0) return 0;

  await pool.query(
    `INSERT INTO superAdmins (id, userName, email, passwordHash, role) VALUES ?
     ON DUPLICATE KEY UPDATE
       userName = VALUES(userName),
       email = VALUES(email),
       passwordHash = VALUES(passwordHash),
       role = VALUES(role)`,
    [rows]
  );

  return rows.length;
}

async function main(): Promise<void> {
  const titles = await importJobSectionTitles();
  const { companies, images } = await importCompanies();
  const otps = await importOtps();
  const sessions = await importRegisterSessions();
  const superAdmins = await importSuperAdmins();

  console.log("Standalone tables imported:");
  console.log(`  jobSectionTitles : ${titles}`);
  console.log(`  companies        : ${companies}`);
  console.log(`  companyImages    : ${images}`);
  console.log(`  otps             : ${otps}`);
  console.log(`  registerSessions : ${sessions}`);
  console.log(`  superAdmins      : ${superAdmins}`);

  await pool.end();
}

main().catch((error: unknown) => {
  console.error("Import failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
