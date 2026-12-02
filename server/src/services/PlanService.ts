import { MS_PER_DAY } from "../domain/plan.js";
import type { PlanRow } from "../domain/plan.js";
import { InvalidInputError } from "../domain/errors.js";
import {
  PACKAGE_PLAN_LIST,
  packageLvlToLabel,
  packageLvlToDays,
} from "../domain/packagePlans.js";
import type { PackagePlan } from "../domain/packagePlans.js";
import { planRepository } from "../domain/ports/planRepository.js";
import {
  clearNotifiedMilestones,
  notifyRenewalSuccess,
} from "./planNotifications.js";

// Package rules live in domain/packagePlans.ts; re-exported for existing imports.
export { PACKAGE_LEVELS, packageLvlToLabel, packageLvlToDays } from "../domain/packagePlans.js";
export type { PackagePlan };

// Kept for compatibility with existing imports; plans are stored in SQL.
export const PLAN_TABLE = "plans";

// Smallest and largest number of days the super admin can add at one time.
const MIN_ADD_DAYS = 1;
const MAX_ADD_DAYS = 3650; // about 10 years

// Length of "YYYY-MM-DD" at the start of an ISO date string.
const ISO_DATE_LENGTH = 10;

/** Date -> "YYYY-MM-DD" (UTC). */
function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

export async function getPackagePlans(): Promise<PackagePlan[]> {
  return PACKAGE_PLAN_LIST.map((p) => ({ ...p }));
}

export async function mapDaysToPackageLvl(days: number): Promise<string> {
  return packageLvlToLabel(days);
}

export async function getPlans(): Promise<PlanRow[]> {
  return planRepository.get().listAll();
}

export async function getPlanForCompany(companyId: number): Promise<PlanRow | undefined> {
  return planRepository.get().findByCompanyId(companyId);
}

export interface PlanChanges {
  isActive?: boolean;
  addDays?: number;
  packageLvl?: string;
}

// Applies any combination of: switch active/inactive, add days, change package.
// If the company has no plan row yet, one is created (needs addDays + packageLvl).
export async function updatePlan({
  companyId,
  changes,
}: {
  companyId: number;
  changes: PlanChanges;
}): Promise<PlanRow> {
  const { isActive, addDays, packageLvl } = changes;

  if (isActive !== undefined && typeof isActive !== "boolean") {
    throw new InvalidInputError("isActive must be true or false.");
  }
  if (addDays !== undefined && (!Number.isInteger(addDays) || addDays < MIN_ADD_DAYS || addDays > MAX_ADD_DAYS)) {
    throw new InvalidInputError(`addDays must be a whole number between ${MIN_ADD_DAYS} and ${MAX_ADD_DAYS}.`);
  }

  const allowedLevels = PACKAGE_PLAN_LIST.map((p) => p.packageLvl);
  if (packageLvl !== undefined && !allowedLevels.includes(packageLvl)) {
    throw new InvalidInputError(`packageLvl must be one of: ${allowedLevels.join(", ")}.`);
  }
  if (isActive === undefined && addDays === undefined && packageLvl === undefined) {
    throw new InvalidInputError("Nothing to update.");
  }

  const existing = await getPlanForCompany(companyId);
  const now = Date.now();

  if (!existing) {
    if (addDays === undefined || packageLvl === undefined) {
      throw new InvalidInputError("This company has no plan yet. Provide both packageLvl and addDays to create one.");
    }
    const start = toIsoDate(new Date(now));
    const end = toIsoDate(new Date(now + addDays * MS_PER_DAY));

    await planRepository.get().insert({
      companyId,
      startDate: start,
      endDate: end,
      packageDays: packageLvlToDays(packageLvl),
      isActive: isActive ?? true,
    });

    const created = await getPlanForCompany(companyId);
    if (!created) throw new Error("Failed to load the newly created plan.");
    if (addDays > 0) {
      clearNotifiedMilestones(companyId);
      await notifyRenewalSuccess({ companyId, plan: created, addDays });
    }
    return created;
  }

  // addDays is applied inside one SQL UPDATE from the current row (see
  // planRepository), so two requests at the same time both add their days.
  await planRepository.get().update({
    companyId,
    isActive,
    packageDays: packageLvl !== undefined ? packageLvlToDays(packageLvl) : undefined,
    addDays,
  });

  // Clear the reminder history only after the plan was really extended.
  if (addDays !== undefined) clearNotifiedMilestones(companyId);

  const updated = await getPlanForCompany(companyId);
  if (!updated) throw new Error("Failed to load the updated plan.");

  if (addDays !== undefined && addDays > 0) {
    await notifyRenewalSuccess({ companyId, plan: updated, addDays });
  }

  return updated;
}

/** Upsert helper for flows that know the full plan state (e.g. company creation). */
export async function upsertCompanyPlan(input: {
  companyId: number;
  startDate: string;
  endDate: string;
  packageLvl: string | number;
  isActive: boolean;
}): Promise<void> {
  await planRepository.get().upsert({
    companyId: input.companyId,
    startDate: input.startDate,
    endDate: input.endDate,
    packageDays: packageLvlToDays(input.packageLvl),
    isActive: input.isActive,
  });
}

// Plan length in days, used when the company's plan name matches no package plan.
const DEFAULT_PLAN_DAYS = 30;

export type CompanyPlanSummary =
  | { hasPlan: false }
  | {
      hasPlan: true;
      packageLvl: string;
      isActive: boolean;
      daysLeft: number;
      endDate: string;
      startDate: string;
      totalDays: number;
    };

// Active plan info for a company (public, read-only).
export async function getCompanyPlanSummary(companyId: number): Promise<CompanyPlanSummary> {
  const plan = await getPlanForCompany(companyId);
  if (!plan) {
    return { hasPlan: false };
  }
  const parseCalendarDate = (val: string | null | undefined) => {
    if (!val) return null;
    const m = String(val).match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) {
      return Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    }
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  };
  const now = new Date();
  const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const endUTC = parseCalendarDate(plan.endDate);
  // An expired plan has 0 days left (not a positive number).
  const daysLeft = endUTC !== null ? Math.max(0, Math.round((endUTC - todayUTC) / MS_PER_DAY)) : 0;

  const packagePlans = await getPackagePlans();
  const matchedPlan = packagePlans.find(
    (p) => p.packageLvl.toLowerCase().replace(/\s+/g, "") === (plan.packageLvl ?? "").toLowerCase().replace(/\s+/g, "")
  );
  const totalDays = matchedPlan ? matchedPlan.days : DEFAULT_PLAN_DAYS;

  return {
    hasPlan: true,
    packageLvl: plan.packageLvl,
    isActive: plan.isActive,
    daysLeft,
    endDate: plan.endDate,
    startDate: plan.startDate,
    totalDays,
  };
}
