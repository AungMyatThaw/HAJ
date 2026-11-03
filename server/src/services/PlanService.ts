import { readTable, writeTable } from "../utils/jsonDB.js";
import { MS_PER_DAY } from "../utils/planStatus.js";
import type { PlanRow } from "../types/Super.js";
import { notifyRenewalSuccess } from "./expirationNotifier.js";

// Table name == json file name. Keep it in ONE constant (casing bugs!).
export const PLAN_TABLE = "planList";

// Packages the super admin may assign. Loaded from packagePlans.json or default.
export const PACKAGE_LEVELS = [
  "Plan 1", "Plan 2", "Plan 3", "Plan 4",
  "plan1", "plan2", "plan3", "plan4"
];

export interface PackagePlan {
  id: number;
  packageLvl: string;
  days: number;
  description?: string;
}

export const PACKAGE_PLANS_TABLE = "packagePlans";

export async function getPackagePlans(): Promise<PackagePlan[]> {
  try {
    return await readTable<PackagePlan>(PACKAGE_PLANS_TABLE);
  } catch {
    return [
      { id: 1, packageLvl: "Plan 1", days: 30, description: "30 Days Package" },
      { id: 2, packageLvl: "Plan 2", days: 90, description: "90 Days Package" },
      { id: 3, packageLvl: "Plan 3", days: 180, description: "180 Days Package" },
      { id: 4, packageLvl: "Plan 4", days: 360, description: "360 Days Package" },
    ];
  }
}

export async function mapDaysToPackageLvl(days: number): Promise<string> {
  const plans = await getPackagePlans();
  const exact = plans.find((p) => p.days === days);
  if (exact) return exact.packageLvl;
  const sorted = [...plans].sort((a, b) => b.days - a.days);
  const matched = sorted.find((p) => days >= p.days);
  return matched ? matched.packageLvl : plans[0]?.packageLvl || "Plan 1";
}

export class ServiceError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function getPlans(): Promise<PlanRow[]> {
  try {
    const plans = await readTable<PlanRow>(PLAN_TABLE);
    return plans.map((p) => ({
      ...p,
      notifiedMilestone: p.notifiedMilestone !== undefined ? p.notifiedMilestone : null,
    }));
  } catch {
    return [];
  }
}

export async function getPlanForCompany(companyId: number): Promise<PlanRow | undefined> {
  const plans = await getPlans();
  return plans.find((p) => p.companyId === companyId);
}

export interface PlanChanges {
  isActive?: boolean;
  addDays?: number;
  packageLvl?: string;
}

// Applies any combination of: switch active/inactive, add days, change package.
// If the company has no plan row yet, one is created (needs addDays + packageLvl).
export async function updatePlan(companyId: number, changes: PlanChanges): Promise<PlanRow> {
  const { isActive, addDays, packageLvl } = changes;

  if (isActive !== undefined && typeof isActive !== "boolean") {
    throw new ServiceError(400, "isActive must be true or false.");
  }
  if (addDays !== undefined && (!Number.isInteger(addDays) || addDays < 1 || addDays > 3650)) {
    throw new ServiceError(400, "addDays must be a whole number between 1 and 3650.");
  }
  const packagePlans = await getPackagePlans();
  const allowedLevels = packagePlans.map((p) => p.packageLvl);
  if (packageLvl !== undefined && !allowedLevels.includes(packageLvl)) {
    throw new ServiceError(400, `packageLvl must be one of: ${allowedLevels.join(", ")}.`);
  }
  if (isActive === undefined && addDays === undefined && packageLvl === undefined) {
    throw new ServiceError(400, "Nothing to update.");
  }

  const plans = await getPlans();
  const now = Date.now();
  let plan = plans.find((p) => p.companyId === companyId);

  if (!plan) {
    // First plan for this company
    if (addDays === undefined || packageLvl === undefined) {
      throw new ServiceError(400, "This company has no plan yet. Provide both packageLvl and addDays to create one.");
    }
    plan = {
      id: plans.length > 0 ? Math.max(...plans.map((p) => p.id)) + 1 : 1,
      companyId,
      startDate: new Date(now).toISOString(),
      endDate: new Date(now + addDays * MS_PER_DAY).toISOString(),
      packageLvl,
      isActive: isActive ?? true,
      notifiedMilestone: null,
    };
    plans.push(plan);
  } else {
    if (isActive !== undefined) plan.isActive = isActive;
    if (packageLvl !== undefined) plan.packageLvl = packageLvl;
    if (addDays !== undefined) {
      const endMs = new Date(plan.endDate).getTime();
      if (endMs < now) {
        plan.startDate = new Date(now).toISOString();
        plan.endDate = new Date(now + addDays * MS_PER_DAY).toISOString();
      }
      else {
        plan.endDate = new Date(endMs + addDays * MS_PER_DAY).toISOString();
      }
      plan.notifiedMilestone = null; // Reset notification milestone for new period
    }
  }

  await writeTable<PlanRow>(PLAN_TABLE, plans);

  if (addDays !== undefined && addDays > 0) {
    await notifyRenewalSuccess(companyId, plan, addDays);
  }

  return plan;
}