export type PlanStatus = "Active" | "Inactive" | "Expired" | "No plan" | "Pending";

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