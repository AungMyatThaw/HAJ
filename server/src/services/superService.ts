import { readTable } from "../utils/jsonDB.js";
import { getRemainingDays, getPlanStatus } from "../utils/planStatus.js";
import { getPlans } from "./planService.js";
import type { CompanyPlanRow } from "../types/super.js";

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
  role?: string;
}

// One row per company: company + its chief admin's email + its plan.
export async function listCompanyPlans(): Promise<CompanyPlanRow[]> {
  const [companies, admins, plans] = await Promise.all([
    readTable<CompanyLite>(COMPANY_TABLE),
    readTable<AdminLite>(ADMIN_TABLE),
    getPlans(),
  ]);

  return companies.map((company) => {
    const companyAdmins = admins.filter((a) => a.companyId === company.id);
    // Chief admin = role "chief"; fall back to the company's first admin
    const chief = companyAdmins.find((a) => a.role === "chief") ?? companyAdmins[0];
    const plan = plans.find((p) => p.companyId === company.id);

    return {
      companyId: company.id,
      companyName: company.name,
      chiefAdminEmail: chief?.email ?? null,
      packageLvl: plan?.packageLvl ?? null,
      startDate: plan?.startDate ?? null,
      endDate: plan?.endDate ?? null,
      remainingDays: plan ? getRemainingDays(plan.endDate) : null,
      status: getPlanStatus(plan),
      isActive: plan?.isActive ?? false,
    };
  });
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