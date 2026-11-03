// Server-side types for the Super Admin dashboard.
// (The client needs a copy of CompanyPlanRow / PlanStatus - keep them in sync.)

// One row per company in planList.json.
// Only these fields are stored. Status and remaining days are DERIVED
// (see utils/planStatus.ts), so they can never go out of sync.
export interface PlanRow {
  id: number;
  companyId: number;
  startDate: string; // ISO string
  endDate: string; // ISO string
  packageLvl: string;
  isActive: boolean; // manual switch (super admin suspends a company)
  notifiedMilestone?: 20 | 10 | 0 | null; // Tracks last sent expiration milestone (20, 10, or 0 days left)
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