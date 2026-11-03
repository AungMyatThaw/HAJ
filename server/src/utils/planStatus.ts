import type { PlanRow, PlanStatus } from "../types/Super.js";

export const MS_PER_DAY = 86_400_000;

function parseCalendarDate(val: string | null | undefined): number | null {
  if (!val) return null;
  const m = String(val).match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
  }
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

// Days left until endDate. Negative = already expired.
export function getRemainingDays(endDate: string): number {
  const endUTC = parseCalendarDate(endDate);
  if (endUTC === null) return 0;
  const now = new Date();
  const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((endUTC - todayUTC) / MS_PER_DAY);
}

// Status is derived from the stored fields, never stored itself.
export function getPlanStatus(plan: PlanRow | undefined): PlanStatus {
  if (!plan) return "No plan";
  if (!plan.isActive) return "Inactive"; // manually suspended
  return getRemainingDays(plan.endDate) < 0 ? "Expired" : "Active";
}

// Message shown to a chief admin / admin who is blocked at login.
export function getBlockedMessage(status: PlanStatus): string {
  switch (status) {
    case "Inactive":
      return "Your company's account has been deactivated. Please contact the system administrator.";
    case "Expired":
      return "Your company's plan has expired. Please renew your subscription.";
    default:
      return "Your company does not have an active plan. Please contact the system administrator.";
  }
}