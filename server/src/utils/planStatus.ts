import type { PlanRow, PlanStatus } from "../types/Super.js";

export const MS_PER_DAY = 86_400_000;

// Days left until endDate. Negative = already expired.
export function getRemainingDays(endDate: string): number {
  return Math.ceil((new Date(endDate).getTime() - Date.now()) / MS_PER_DAY);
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