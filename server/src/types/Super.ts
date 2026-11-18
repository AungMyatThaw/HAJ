// Server-side types for the Super Admin dashboard.
// (The client needs a copy of CompanyPlanRow / PlanStatus - keep them in sync.)

// One row per company in SQL planList. SQL stores packageLvl as INT (days);
// the service maps it to the API label ("Plan 1", ...). Status and remaining
// days are DERIVED (see utils/planStatus.ts), so they can never go out of sync.
export interface PlanRow {
  id: number;
  companyId: number;
  startDate: string; // YYYY-MM-DD (DATE column)
  endDate: string; // YYYY-MM-DD (DATE column)
  packageLvl: string;
  isActive: boolean; // manual switch (super admin suspends a company)
  notifiedMilestone?: 20 | 10 | 0 | null; // not stored in SQL; used only by the notifier
}

export type PlanStatus = "Active" | "Inactive" | "Expired" | "No plan" | "Pending";

// Shape returned to the super dashboard (a join of company + chief admin + plan).
export interface CompanyPlanRow {
  companyId: number;
  companyName: string;
  chiefAdminEmail: string | null;
  adminName?: string | null;
  adminStatus?: "pending" | "created" | null;
  packageLvl: string | null;
  startDate: string | null;
  endDate: string | null;
  remainingDays: number | null;
  status: PlanStatus;
  isActive: boolean;
}