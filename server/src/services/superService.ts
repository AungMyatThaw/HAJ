import { getRemainingDays, getPlanStatus, MS_PER_DAY } from "../domain/plan.js";
import { getPlanForCompany, getPackagePlans } from "./PlanService.js";
import { ConflictError, NotFoundError } from "../domain/errors.js";
import { listActiveRegisterSessions } from "./registerSessionService.js";
import { getCompanyRecord } from "./companyService.js";
import { listAdmins } from "./adminService.js";
import { superRepository } from "../domain/ports/superRepository.js";
import { companyCleanupFiles } from "../domain/ports/companyCleanupFiles.js";
import type { CompanyPlanRow, PlanStatus } from "../domain/plan.js";

// Must match DELETE_AFTER_EXPIRED_DAYS in the React dashboard
const DELETE_AFTER_EXPIRED_DAYS = 365;

// Package length (days) shown for pending admins / invites when we do not know it.
const DEFAULT_PACKAGE_DAYS = 30;

// Fallback package label when no package plan matches.
const DEFAULT_PACKAGE_LABEL = "Plan 1";

// Pending rows have no real company, so they get fake negative ids:
// pending admins use -1, -2, ...; pending invites start at -1000.
const PENDING_INVITE_ID_OFFSET = 1000;

export async function listCompanyPlans(): Promise<CompanyPlanRow[]> {
  const [companies, admins, plans, sessions] = await Promise.all([
    superRepository.get().listCompanyNames(),
    listAdmins(),
    (async () => (await import("./PlanService.js")).getPlans())(),
    listActiveRegisterSessions().catch(
      () => [] as Awaited<ReturnType<typeof listActiveRegisterSessions>>
    ),
  ]);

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
  return superRepository.get().companyExists(companyId);
}

export async function getCompanyPlanRow(companyId: number): Promise<CompanyPlanRow | undefined> {
  const rows = await listCompanyPlans();
  return rows.find((r) => r.companyId === companyId);
}

// Permanently delete a company and everything that belongs to it.
// Throws NotFoundError if the company does not exist,
// ConflictError if its plan has not been expired long enough.
export async function deleteCompany(companyId: number): Promise<void> {
  const company = await getCompanyRecord(companyId);
  if (!company) {
    throw new NotFoundError("Company not found.");
  }

  const plan = await getPlanForCompany(companyId);
  if (!plan) {
    throw new ConflictError("This company has no plan, so it cannot be deleted.");
  }
  const daysExpired = Math.floor((Date.now() - new Date(plan.endDate).getTime()) / MS_PER_DAY);
  if (daysExpired < DELETE_AFTER_EXPIRED_DAYS) {
    throw new ConflictError(`The plan must be expired for at least ${DELETE_AFTER_EXPIRED_DAYS} days before deleting this company.`);
  }

  // Collect file paths BEFORE the SQL cascade removes the rows.
  const refs = await superRepository.get().findCompanyFileRefs(companyId);

  const jobIds = refs.jobIds;

  const files: string[] = [];
  const addFile = (value: unknown) => {
    if (typeof value === "string" && value) files.push(value);
  };
  addFile(company.logo);
  company.images.forEach(addFile);
  refs.jobImageUrls.forEach(addFile);
  refs.cvPaths.forEach(addFile);

  // Deleting the company cascades admins, assignments, plans, locations,
  // companyImages, skillCategories -> skillKeys, all job child tables and
  // applications.
  await superRepository.get().deleteCompany(companyId);

  const fileStore = companyCleanupFiles.get();
  await Promise.all(files.map((file) => fileStore.removeStoredFile(file)));
  await fileStore.removeCompanyUploadFolder(companyId);
  for (const jobId of jobIds) {
    await fileStore.removeJobUploadFolder(jobId);
  }
}
