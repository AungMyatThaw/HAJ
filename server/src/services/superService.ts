import { readTable } from "../utils/jsonDB.js";
import { getRemainingDays, getPlanStatus } from "../utils/planStatus.js";
import { getPlans } from "./PlanService.js";
import type { CompanyPlanRow, PlanStatus } from "../types/Super.js";

const COMPANY_TABLE = "companies";
const ADMIN_TABLE = "admins";

// Only the fields we need from the existing tables
interface CompanyLite {
  id: number;
  name: string;
}
interface AdminLite {
  companyId: number | null;
  email: string;
  username: string;
  name?: string;
  role?: string;
  packageLevel?: number;
}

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

  // Chief admins who have registered account but have not yet created a company (companyId === 0 or null)
  const pendingAdmins = admins
    .filter((a) => (a.role === "chief" || a.role === "admin") && (!a.companyId || a.companyId === 0))
    .map((a, idx) => {
      const days = (a as any).packageLevel ? Number((a as any).packageLevel) : 30;
      const pkg = days >= 90 ? "plan3" : days >= 60 ? "plan2" : "plan1";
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
      const pkg = days >= 90 ? "plan3" : days >= 60 ? "plan2" : "plan1";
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