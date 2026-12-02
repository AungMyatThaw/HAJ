// Reminder state and the renewal email, shared by PlanService and
// expirationNotifier. Kept in its own file so those two do not import
// each other (no circular import).
import { getRemainingDays } from "../domain/plan.js";
import type { PlanRow } from "../domain/plan.js";
import { mailer } from "../domain/ports/mailer.js";
import { getCompanyName as getCompanyNameFromDb } from "./companyService.js";
import { findChiefAdminForCompany } from "./adminService.js";

// plans has no notifiedMilestone column, so duplicate protection is kept in
// memory for the lifetime of the server process (cleared when a plan is renewed).
const notifiedMilestones = new Set<string>();

export function hasNotified(key: string): boolean {
  return notifiedMilestones.has(key);
}

export function markNotified(key: string): void {
  notifiedMilestones.add(key);
}

export function clearNotifiedMilestones(companyId: number): void {
  const prefix = `${companyId}:`;
  for (const key of notifiedMilestones) {
    if (key.startsWith(prefix)) notifiedMilestones.delete(key);
  }
}

/**
 * Finds company name by companyId.
 */
export async function getCompanyName(companyId: number): Promise<string> {
  return (await getCompanyNameFromDb(companyId)) ?? `Company #${companyId}`;
}

/**
 * Auto-sends package renewal confirmation email to chief admin.
 * Includes new expiration date and remaining days as a reminder.
 */
export async function notifyRenewalSuccess({
  companyId,
  plan,
  addDays,
}: {
  companyId: number;
  plan: PlanRow;
  addDays: number;
}): Promise<void> {
  try {
    const chief = await findChiefAdminForCompany(companyId);
    if (!chief || !chief.email) {
      console.warn(`⚠️ [Renewal Notifier] No chief admin email found for companyId=${companyId}`);
      return;
    }

    const companyName = await getCompanyName(companyId);
    const remainingDays = getRemainingDays(plan.endDate);

    await mailer.get().sendPackageRenewalSuccessEmail({
      toEmail: chief.email,
      adminName: chief.name,
      companyName,
      packageLvl: plan.packageLvl,
      addDays,
      startDate: plan.startDate,
      endDate: plan.endDate,
      remainingDays: Math.max(0, remainingDays),
    });
  } catch (error: any) {
    console.error(
      `❌ [Renewal Notifier] Failed to notify chief admin for companyId=${companyId}:`,
      error.message
    );
  }
}
