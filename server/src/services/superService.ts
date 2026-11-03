import { unlink, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readTable, writeTable } from "../utils/jsonDB.js";
import { getRemainingDays, getPlanStatus, MS_PER_DAY } from "../utils/planStatus.js";
import { getPlans, getPlanForCompany, PLAN_TABLE, ServiceError, getPackagePlans } from "./PlanService.js";
import type { CompanyPlanRow, PlanStatus } from "../types/Super.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Table names = the json file names in models/data (watch the casing, e.g. jobStatus)
const COMPANY_TABLE = "companies";
const ADMIN_TABLE = "admins";
const LOCATION_TABLE = "locations";
const SKILL_CATEGORY_TABLE = "skillcategories";
const SKILL_KEY_TABLE = "skillkeys";
const SKILL_SET_TABLE = "skillsets";
const JOB_POST_TABLE = "jobposts";
const JOB_LOCATION_TABLE = "joblocations";
const JOB_SALARY_TABLE = "jobsalaries";
const JOB_PROPERTY_TABLE = "jobproperties";
const JOB_EMPLOYMENT_TYPE_TABLE = "jobemploymenttypes";
const JOB_STATUS_TABLE = "jobStatus";
const APPLICATION_TABLE = "applications";

// From your applications.json: the job link is "jobId" (stored as a string like "5")
// and the CV file path is "cvPath".
const APPLICATION_JOB_FIELD = "jobId";
const APPLICATION_FILE_FIELDS = ["cvPath"];

// Folders (this file sits in server/src/services, like jobService)
// Stored paths like "/uploads/..." live under DATA_ROOT,
// and old logos like "/images/..." live under CLIENT_PUBLIC_ROOT.
const DATA_ROOT = path.resolve(__dirname, "../../../data");
const CLIENT_PUBLIC_ROOT = path.resolve(__dirname, "../../../client/public");
const FILE_ROOTS = [DATA_ROOT, CLIENT_PUBLIC_ROOT];

// Whole-folder wipes happen only inside these two folders
const COMPANIES_UPLOAD_DIR = path.join(DATA_ROOT, "uploads", "companies");
const JOBS_UPLOAD_DIR = path.join(DATA_ROOT, "uploads", "jobs");

// Must match DELETE_AFTER_EXPIRED_DAYS in the React dashboard
const DELETE_AFTER_EXPIRED_DAYS = 365;

// Only the fields we need from the existing tables
interface CompanyLite {
  id: number;
  name: string;
  logo?: string;
  images?: string[];
}
interface AdminLite {
  companyId: number | null;
  email: string;
  username: string;
  name?: string;
  role?: string;
  packageLevel?: number;
}
interface JobPostLite {
  id: number;
  companyId: number;
  images?: string[];
}
interface SkillCategoryLite {
  id: number;
  companyId: number;
}
type Row = Record<string, unknown>;

export async function listCompanyPlans(): Promise<CompanyPlanRow[]> {
  const [companies, admins, plans, sessions] = await Promise.all([
    readTable<CompanyLite>(COMPANY_TABLE),
    readTable<AdminLite>(ADMIN_TABLE),
    getPlans(),
    readTable<any>("registerSessions").catch(() => []),
  ]);

  const companyRows = companies.map((company) => {
    const companyAdmins = admins.filter((a) => a.companyId === company.id);
    // Chief admin = role "chief"; fall back to the company's first admin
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
    return matched ? matched.packageLvl : packagePlans[0]?.packageLvl || "Plan 1";
  };

  // Chief admins who have registered account but have not yet created a company (companyId === 0 or null)
  const pendingAdmins = admins
    .filter((a) => (a.role === "chief" || a.role === "admin") && (!a.companyId || a.companyId === 0))
    .map((a, idx) => {
      const days = (a as any).packageLevel ? Number((a as any).packageLevel) : 30;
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

  // Chief admins who were invited via super admin modal but have not registered account yet
  const registeredEmails = new Set([
    ...admins.map((a) => (a.email || "").toLowerCase()),
    ...companyRows.map((c) => (c.chiefAdminEmail || "").toLowerCase()),
    ...pendingAdmins.map((p) => (p.chiefAdminEmail || "").toLowerCase()),
  ]);

  const pendingInvites = sessions
    .filter((s: any) => s.email && !registeredEmails.has(String(s.email).toLowerCase()))
    .map((s: any, idx: number) => {
      const days = s.packageLevel ? Number(s.packageLevel) : 30;
      const pkg = getPkgForDays(days);
      return {
        companyId: -(1000 + idx),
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
  const companies = await readTable<CompanyLite>(COMPANY_TABLE);
  return companies.some((c) => c.id === companyId);
}

// Re-read a single dashboard row after an update
export async function getCompanyPlanRow(companyId: number): Promise<CompanyPlanRow | undefined> {
  const rows = await listCompanyPlans();
  return rows.find((r) => r.companyId === companyId);
}

// Like getPlans(): a table whose JSON file does not exist counts as empty
async function readTableOrEmpty<T>(name: string): Promise<T[]> {
  try {
    return await readTable<T>(name);
  } catch {
    return [];
  }
}

// Delete one stored file ("/uploads/a.png", "/images/a.png"). Missing files are ignored.
// External URLs are not our files, so they are skipped. Anything that would resolve
// outside a known folder is skipped too.
async function removeFile(stored: string): Promise<void> {
  if (/^https?:\/\//i.test(stored)) return;

  // Stored values can end with ?v=... or ?t=..., which is not part of the file name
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

// Wipe the folder <base>/<id> and everything inside it.
// Only a plain positive whole-number id is accepted, and the path must stay inside `base`.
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

// One cascade rule: remove the rows of `table` whose `field` value is in `ids`
interface Rule {
  table: string;
  field: string;
  ids: Set<number>;
}

// Permanently delete a company and everything that belongs to it.
// Throws ServiceError(404) if the company does not exist,
// ServiceError(409) if its plan has not been expired long enough.
export async function deleteCompany(companyId: number): Promise<void> {
  const companies = await readTable<CompanyLite>(COMPANY_TABLE);
  const company = companies.find((c) => c.id === companyId);
  if (!company) {
    throw new ServiceError(404, "Company not found.");
  }

  // The 365-day rule is enforced here, not only in the React page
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

  // Step 1: read everything we may need to change (nothing is written yet)
  const [jobPosts, categories, applications] = await Promise.all([
    readTableOrEmpty<JobPostLite>(JOB_POST_TABLE),
    readTableOrEmpty<SkillCategoryLite>(SKILL_CATEGORY_TABLE),
    readTableOrEmpty<Row>(APPLICATION_TABLE),
  ]);

  const companyJobs = jobPosts.filter((j) => Number(j.companyId) === companyId);
  const companyCategories = categories.filter((c) => Number(c.companyId) === companyId);

  const companyIds = new Set([companyId]);
  const jobIds = new Set(companyJobs.map((j) => Number(j.id)));
  const categoryIds = new Set(companyCategories.map((c) => Number(c.id)));

  // Step 2: the cascade, in write order (children first)
  const rules: Rule[] = [
    { table: SKILL_SET_TABLE, field: "jobPostId", ids: jobIds },
    { table: APPLICATION_TABLE, field: APPLICATION_JOB_FIELD, ids: jobIds },
    { table: JOB_LOCATION_TABLE, field: "jobPostId", ids: jobIds },
    { table: JOB_SALARY_TABLE, field: "jobPostId", ids: jobIds },
    { table: JOB_PROPERTY_TABLE, field: "jobPostId", ids: jobIds },
    { table: JOB_EMPLOYMENT_TYPE_TABLE, field: "jobPostId", ids: jobIds },
    { table: JOB_STATUS_TABLE, field: "jobPostId", ids: jobIds },
    { table: JOB_POST_TABLE, field: "companyId", ids: companyIds },
    { table: SKILL_KEY_TABLE, field: "skillCategoryId", ids: categoryIds },
    { table: SKILL_CATEGORY_TABLE, field: "companyId", ids: companyIds },
    { table: LOCATION_TABLE, field: "companyId", ids: companyIds },
    { table: ADMIN_TABLE, field: "companyId", ids: companyIds },
  ];

  // Read each table once and check the linking field really exists.
  // A wrong field name stops the delete here, before anything is removed.
  const tableData = new Map<string, Row[]>();
  for (const rule of rules) {
    const rows = tableData.get(rule.table) ?? (await readTableOrEmpty<Row>(rule.table));
    tableData.set(rule.table, rows);
    if (rows.length > 0 && !rows.some((r) => rule.field in r)) {
      const found = Object.keys(rows[0]).join(", ");
      throw new ServiceError(
        500,
        `Delete stopped, nothing was removed: table "${rule.table}" has no "${rule.field}" field. Fields found: ${found}.`
      );
    }
  }

  // Step 3: collect the files stored OUTSIDE the company folder
  // (old logos in client/public/images, old CVs in uploads/cvs, job images).
  // Everything inside uploads/companies/<id>/ is wiped as a whole folder in step 5.
  const files: string[] = [];
  const addFile = (value: unknown) => {
    if (typeof value === "string" && value) files.push(value);
  };
  addFile(company.logo);
  (company.images ?? []).forEach(addFile);
  for (const job of companyJobs) (job.images ?? []).forEach(addFile);
  for (const app of applications) {
    if (jobIds.has(Number(app[APPLICATION_JOB_FIELD]))) {
      APPLICATION_FILE_FIELDS.forEach((f) => addFile(app[f]));
    }
  }

  // Step 4: write the tables, children first. Write only tables that changed.
  // Number() makes "5" (string) and 5 (number) match.
  for (const rule of rules) {
    const rows = tableData.get(rule.table) ?? [];
    const kept = rows.filter((r) => !rule.ids.has(Number(r[rule.field])));
    if (kept.length !== rows.length) {
      await writeTable(rule.table, kept);
    }
  }

  // The company row goes next to last, the plan row LAST. If the server stops before
  // the company is removed, the company still has its plan, so delete can be run again.
  await writeTable(
    COMPANY_TABLE,
    companies.filter((c) => c.id !== companyId)
  );
  const plans = await getPlans();
  await writeTable(
    PLAN_TABLE,
    plans.filter((p) => p.companyId !== companyId)
  );

  // Step 5: delete files only after the data is gone (files can't be rolled back).
  // 1) files listed in the database (old locations)
  await Promise.all(files.map(removeFile));
  // 2) the whole company folder: logo/, cvs/, images and anything else inside
  await removeNumberedFolder(COMPANIES_UPLOAD_DIR, companyId);
  // 3) the job-owned image folders: uploads/jobs/<jobId>
  for (const jobId of jobIds) {
    await removeNumberedFolder(JOBS_UPLOAD_DIR, jobId);
  }
}