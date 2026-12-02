import { unlink, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../utils/db.js";
import { getRemainingDays, getPlanStatus, MS_PER_DAY } from "../utils/planStatus.js";
import { getPlanForCompany, ServiceError, getPackagePlans } from "./PlanService.js";
import { listActiveRegisterSessions } from "./registerSessionService.js";
import { getCompanyRecord } from "./companyService.js";
import { listAdmins } from "./adminService.js";
import type { CompanyPlanRow, PlanStatus } from "../types/Super.js";
import type { RowDataPacket } from "mysql2";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DATA_ROOT = path.resolve(__dirname, "../../../data");
const CLIENT_PUBLIC_ROOT = path.resolve(__dirname, "../../../client/public");
const FILE_ROOTS = [DATA_ROOT, CLIENT_PUBLIC_ROOT];

const COMPANIES_UPLOAD_DIR = path.join(DATA_ROOT, "uploads", "companies");
const JOBS_UPLOAD_DIR = path.join(DATA_ROOT, "uploads", "jobs");

// Must match DELETE_AFTER_EXPIRED_DAYS in the React dashboard
const DELETE_AFTER_EXPIRED_DAYS = 365;

// Package length (days) shown for pending admins / invites when we do not know it.
const DEFAULT_PACKAGE_DAYS = 30;

// Fallback package label when no package plan matches.
const DEFAULT_PACKAGE_LABEL = "Plan 1";

// Pending rows have no real company, so they get fake negative ids:
// pending admins use -1, -2, ...; pending invites start at -1000.
const PENDING_INVITE_ID_OFFSET = 1000;

interface CompanyLite {
  id: number;
  name: string;
}

export async function listCompanyPlans(): Promise<CompanyPlanRow[]> {
  const [companyRowsDb, admins, plans, sessions] = await Promise.all([
    pool.query<(RowDataPacket & { id: number; name: string })[]>(
      "SELECT id, name FROM companies ORDER BY id"
    ),
    listAdmins(),
    (async () => (await import("./PlanService.js")).getPlans())(),
    listActiveRegisterSessions().catch(
      () => [] as Awaited<ReturnType<typeof listActiveRegisterSessions>>
    ),
  ]);
  const companies: CompanyLite[] = companyRowsDb[0].map((row: { id: number; name: string }) => ({
    id: Number(row.id),
    name: row.name,
  }));

  const companyRows = companies.map((company) => {
    const companyAdmins = admins.filter((a) => a.companyId === company.id);
    const chief = companyAdmins.find((a) => a.role === "chief") ?? companyAdmins[0];
    const plan = plans.find((p) => p.companyId === company.id);

    return {
      companyId: company.id,
      companyName: company.name,
      chiefAdminEmail: chief?.email ?? null,
      adminName: chief?.name || chief?.username || null,
      adminStatus: "created" as const,
      packageLvl: plan?.packageLvl ?? null,
      startDate: plan?.startDate ?? null,
      endDate: plan?.endDate ?? null,
      remainingDays: plan ? getRemainingDays(plan.endDate) : null,
      status: getPlanStatus(plan),
      isActive: plan?.isActive ?? false,
    };
  });

  const packagePlans = await getPackagePlans();
  const getPkgForDays = (days: number): string => {
    const exact = packagePlans.find((p) => p.days === days);
    if (exact) return exact.packageLvl;
    const sorted = [...packagePlans].sort((a, b) => b.days - a.days);
    const matched = sorted.find((p) => days >= p.days);
    return matched ? matched.packageLvl : packagePlans[0]?.packageLvl || DEFAULT_PACKAGE_LABEL;
  };

  // Chief admins registered but not yet linked to a company (companyId is NULL)
  const pendingAdmins = admins
    .filter(
      (a) =>
        (a.role === "chief" || a.role === "admin") && (a.companyId === null || a.companyId === 0)
    )
    .map((a, idx) => {
      // The SQL admins table has no package column. The package chosen at
      // invitation is kept in the chief's register session until the company
      // is created; use the default only when no session is found.
      const session = sessions.find(
        (s: { email?: string; packageLevel?: number }) => (s.email || "").toLowerCase() === (a.email || "").toLowerCase() && s.packageLevel
      );
      const days = session?.packageLevel ? Number(session.packageLevel) : DEFAULT_PACKAGE_DAYS;
      const pkg = getPkgForDays(days);
      return {
        companyId: -(idx + 1),
        companyName: "Company Name: pending\nAdmin Name: created",
        chiefAdminEmail: a.email,
        adminName: a.name || a.username || null,
        adminStatus: "created" as const,
        packageLvl: pkg,
        startDate: null,
        endDate: null,
        remainingDays: days,
        status: "Pending" as PlanStatus,
        isActive: false,
      };
    });

  const registeredEmails = new Set([
    ...admins.map((a) => (a.email || "").toLowerCase()),
    ...companyRows.map((c) => (c.chiefAdminEmail || "").toLowerCase()),
    ...pendingAdmins.map((p) => (p.chiefAdminEmail || "").toLowerCase()),
  ]);

  const pendingInvites = sessions
    .filter((s: any) => s.email && !registeredEmails.has(String(s.email).toLowerCase()))
    .map((s: any, idx: number) => {
      const days = s.packageLevel ? Number(s.packageLevel) : DEFAULT_PACKAGE_DAYS;
      const pkg = getPkgForDays(days);
      return {
        companyId: -(PENDING_INVITE_ID_OFFSET + idx),
        companyName: "Company Name: pending\nAdmin Name: pending",
        chiefAdminEmail: s.email,
        adminName: null,
        adminStatus: "pending" as const,
        packageLvl: pkg,
        startDate: null,
        endDate: null,
        remainingDays: days,
        status: "Pending" as PlanStatus,
        isActive: false,
      };
    });

  return [...pendingAdmins, ...pendingInvites, ...companyRows];
}

export async function companyExists(companyId: number): Promise<boolean> {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT 1 FROM companies WHERE id = ? LIMIT 1",
    [companyId]
  );
  return rows.length > 0;
}

export async function getCompanyPlanRow(companyId: number): Promise<CompanyPlanRow | undefined> {
  const rows = await listCompanyPlans();
  return rows.find((r) => r.companyId === companyId);
}

async function removeFile(stored: string): Promise<void> {
  if (/^https?:\/\//i.test(stored)) return;

  let p = stored.split("?")[0];
  try {
    p = decodeURIComponent(p);
  } catch {
    // keep p as is
  }
  const relative = p.replace(/^[/\\]+/, "");

  for (const root of FILE_ROOTS) {
    const resolved = path.resolve(root, relative);
    if (!resolved.startsWith(root + path.sep)) {
      console.log("Skipped file outside the project folder:", stored);
      continue;
    }
    try {
      await unlink(resolved);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        console.log("Could not delete file:", stored, err);
      }
    }
  }
}

async function removeNumberedFolder(base: string, id: number): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) return;
  const target = path.join(base, String(id));
  if (!target.startsWith(base + path.sep)) return;
  try {
    await rm(target, { recursive: true, force: true });
  } catch (err) {
    console.log("Could not delete folder:", target, err);
  }
}

// Permanently delete a company and everything that belongs to it.
// Throws ServiceError(404) if the company does not exist,
// ServiceError(409) if its plan has not been expired long enough.
export async function deleteCompany(companyId: number): Promise<void> {
  const company = await getCompanyRecord(companyId);
  if (!company) {
    throw new ServiceError(404, "Company not found.");
  }

  const plan = await getPlanForCompany(companyId);
  if (!plan) {
    throw new ServiceError(409, "This company has no plan, so it cannot be deleted.");
  }
  const daysExpired = Math.floor((Date.now() - new Date(plan.endDate).getTime()) / MS_PER_DAY);
  if (daysExpired < DELETE_AFTER_EXPIRED_DAYS) {
    throw new ServiceError(
      409,
      `The plan must be expired for at least ${DELETE_AFTER_EXPIRED_DAYS} days before deleting this company.`
    );
  }

  // Collect file paths BEFORE the SQL cascade removes the rows.
  const [jobRows, imageRows, cvRows] = await Promise.all([
    pool.query<RowDataPacket[]>("SELECT id FROM jobPosts WHERE companyId = ?", [companyId]),
    pool.query<(RowDataPacket & { url: string })[]>(
      `SELECT ji.url FROM jobImages ji
       JOIN jobPosts jp ON jp.id = ji.jobPostId
       WHERE jp.companyId = ?`,
      [companyId]
    ),
    pool.query<(RowDataPacket & { cvPath: string | null })[]>(
      `SELECT a.cvPath FROM applications a
       JOIN jobPosts jp ON jp.id = a.jobPostId
       WHERE jp.companyId = ?`,
      [companyId]
    ),
  ]);

  const jobIds = jobRows[0].map((r) => Number(r.id));

  const files: string[] = [];
  const addFile = (value: unknown) => {
    if (typeof value === "string" && value) files.push(value);
  };
  addFile(company.logo);
  company.images.forEach(addFile);
  imageRows[0].forEach((r) => addFile(r.url));
  cvRows[0].forEach((r) => addFile(r.cvPath));

  // Deleting the company cascades admins, assignments, plans, locations,
  // companyImages, skillCategories -> skillKeys, all job child tables and
  // applications.
  await pool.query("DELETE FROM companies WHERE id = ?", [companyId]);

  await Promise.all(files.map(removeFile));
  await removeNumberedFolder(COMPANIES_UPLOAD_DIR, companyId);
  for (const jobId of jobIds) {
    await removeNumberedFolder(JOBS_UPLOAD_DIR, jobId);
  }
}
