import { readTable, writeTable } from "../utils/jsonDB.js";
import { MS_PER_DAY } from "../utils/planStatus.js";
import type { PlanRow } from "../types/Super.js";

// Table name == json file name. Keep it in ONE constant (casing bugs!).
export const PLAN_TABLE = "planList";

// Packages the super admin may assign. Edit to match your real plans.
export const PACKAGE_LEVELS = ["plan1", "plan2", "plan3"];

export class ServiceError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function getPlans(): Promise<PlanRow[]> {
  try {
    return await readTable<PlanRow>(PLAN_TABLE);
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
  if (packageLvl !== undefined && !PACKAGE_LEVELS.includes(packageLvl)) {
    throw new ServiceError(400, `packageLvl must be one of: ${PACKAGE_LEVELS.join(", ")}.`);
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
    }
  }

  await writeTable<PlanRow>(PLAN_TABLE, plans);
  return plan;
}