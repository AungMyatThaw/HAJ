export type PlanStatus = "Active" | "Inactive" | "Expired" | "No plan";

export interface CompanyPlanRow {
  companyId: number;
  companyName: string;
  chiefAdminEmail: string | null;
  packageLvl: string | null;
  startDate: string | null;
  endDate: string | null;
  remainingDays: number | null;
  status: PlanStatus;
  isActive: boolean;
}