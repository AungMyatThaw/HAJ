import { definePort } from "../port.js";
import type { PlanRow } from "../plan.js";

export interface NewPlanRow {
  companyId: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  packageDays: number;
  isActive: boolean;
}

export interface UpsertPlanRow {
  companyId: number;
  startDate: string; // any date text; stored as YYYY-MM-DD
  endDate: string;
  packageDays: number;
  isActive: boolean;
}

// Only the given fields change. addDays is added INSIDE the UPDATE from the
// current row, so two requests at the same time both add their days.
export interface PlanChangeRow {
  companyId: number;
  isActive?: boolean;
  packageDays?: number;
  addDays?: number;
}

// Stores one plan row per company.
export interface PlanRepository {
  listAll(): Promise<PlanRow[]>;
  findByCompanyId(companyId: number): Promise<PlanRow | undefined>;
  insert(row: NewPlanRow): Promise<void>;
  update(changes: PlanChangeRow): Promise<void>;
  upsert(row: UpsertPlanRow): Promise<void>;
}

export const planRepository = definePort<PlanRepository>("PlanRepository");
