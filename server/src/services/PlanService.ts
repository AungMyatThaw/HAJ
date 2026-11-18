import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import { MS_PER_DAY } from "../utils/planStatus.js";
import type { PlanRow } from "../types/Super.js";
import {
  clearNotifiedMilestones,
  notifyRenewalSuccess,
} from "./expirationNotifier.js";

// Kept for compatibility with existing imports; plans are stored in SQL.
export const PLAN_TABLE = "planList";

// planList.packageLvl is INT in SQL (number of days). Package labels are an
// in-code constant used only for the existing API/UI shape (no reference table).
const PACKAGE_PLAN_LIST: PackagePlan[] = [
  { id: 1, packageLvl: "Plan 1", days: 30, description: "30 Days Package" },
  { id: 2, packageLvl: "Plan 2", days: 90, description: "90 Days Package" },
  { id: 3, packageLvl: "Plan 3", days: 180, description: "180 Days Package" },
  { id: 4, packageLvl: "Plan 4", days: 360, description: "360 Days Package" },
];

export const PACKAGE_LEVELS = [
  "Plan 1", "Plan 2", "Plan 3", "Plan 4",
  "plan1", "plan2", "plan3", "plan4",
];

export interface PackagePlan {
  id: number;
  packageLvl: string;
  days: number;
  description?: string;
}

interface PlanDbRow extends RowDataPacket {
  id: number;
  companyId: number;
  startDate: string | Date;
  endDate: string | Date;
  packageLvl: number;
  isActive: boolean | number;
}

function normalizeLabel(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

/** Number-of-days stored in planList.packageLvl -> API label ("Plan 1", ...). */
export function packageLvlToLabel(days: number): string {
  const found = PACKAGE_PLAN_LIST.find((p) => p.days === days);
  if (found) return found.packageLvl;
  return days > 0 ? `${days} Days` : "Plan 1";
}

/** API label ("Plan 1", "plan1", 30, "30 Days") -> number-of-days for SQL. */
export function packageLvlToDays(value: string | number | null | undefined): number {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.trunc(value);
  }

  const text = String(value ?? "").trim();
  const normalized = normalizeLabel(text);

  const matched = PACKAGE_PLAN_LIST.find(
    (p) =>
      normalizeLabel(p.packageLvl) === normalized ||
      p.description?.toLowerCase().replace(/\s+/g, "") === normalized
  );
  if (matched) return matched.days;

  const numeric = Number(text);
  if (Number.isFinite(numeric) && numeric > 0) {
    // "1"/"2" means Plan 1/Plan 2; anything larger is already a day count.
    if (numeric <= PACKAGE_PLAN_LIST.length) {
      return PACKAGE_PLAN_LIST[numeric - 1].days;
    }
    return Math.trunc(numeric);
  }

  return PACKAGE_PLAN_LIST[0].days;
}

function toSqlDate(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return new Date(0).toISOString().slice(0, 10);
  }
  if (value instanceof Date) return value.toISOString().slice(0, 10);

  const text = String(value);
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime())
    ? new Date(0).toISOString().slice(0, 10)
    : parsed.toISOString().slice(0, 10);
}

function mapPlan(row: PlanDbRow): PlanRow {
  return {
    id: Number(row.id),
    companyId: Number(row.companyId),
    startDate: toSqlDate(row.startDate),
    endDate: toSqlDate(row.endDate),
    packageLvl: packageLvlToLabel(Number(row.packageLvl)),
    isActive: Boolean(row.isActive),
    notifiedMilestone: null,
  };
}

export async function getPackagePlans(): Promise<PackagePlan[]> {
  return PACKAGE_PLAN_LIST.map((p) => ({ ...p }));
}

export async function mapDaysToPackageLvl(days: number): Promise<string> {
  return packageLvlToLabel(days);
}

export class ServiceError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function getPlans(): Promise<PlanRow[]> {
  const [rows] = await pool.query<PlanDbRow[]>(
    "SELECT id, companyId, startDate, endDate, packageLvl, isActive FROM planList ORDER BY id"
  );
  return rows.map(mapPlan);
}

export async function getPlanForCompany(companyId: number): Promise<PlanRow | undefined> {
  const [rows] = await pool.query<PlanDbRow[]>(
    "SELECT id, companyId, startDate, endDate, packageLvl, isActive FROM planList WHERE companyId = ? LIMIT 1",
    [companyId]
  );
  return rows.length > 0 ? mapPlan(rows[0]) : undefined;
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

  const allowedLevels = PACKAGE_PLAN_LIST.map((p) => p.packageLvl);
  if (packageLvl !== undefined && !allowedLevels.includes(packageLvl)) {
    throw new ServiceError(400, `packageLvl must be one of: ${allowedLevels.join(", ")}.`);
  }
  if (isActive === undefined && addDays === undefined && packageLvl === undefined) {
    throw new ServiceError(400, "Nothing to update.");
  }

  const existing = await getPlanForCompany(companyId);
  const now = Date.now();

  if (!existing) {
    if (addDays === undefined || packageLvl === undefined) {
      throw new ServiceError(
        400,
        "This company has no plan yet. Provide both packageLvl and addDays to create one."
      );
    }
    const start = new Date(now).toISOString().slice(0, 10);
    const end = new Date(now + addDays * MS_PER_DAY).toISOString().slice(0, 10);

    await pool.query(
      `INSERT INTO planList (companyId, startDate, endDate, packageLvl, isActive)
       VALUES (?, ?, ?, ?, ?)`,
      [companyId, start, end, packageLvlToDays(packageLvl), isActive ?? true ? 1 : 0]
    );

    const created = await getPlanForCompany(companyId);
    if (!created) throw new Error("Failed to load the newly created plan.");
    if (addDays > 0) {
      clearNotifiedMilestones(companyId);
      await notifyRenewalSuccess(companyId, created, addDays);
    }
    return created;
  }

  const updates: string[] = [];
  const values: unknown[] = [];

  if (isActive !== undefined) {
    updates.push("isActive = ?");
    values.push(isActive ? 1 : 0);
  }
  if (packageLvl !== undefined) {
    updates.push("packageLvl = ?");
    values.push(packageLvlToDays(packageLvl));
  }
  if (addDays !== undefined) {
    const endMs = new Date(`${existing.endDate}T00:00:00.000Z`).getTime();
    const start = Number.isNaN(endMs) || endMs < now
      ? new Date(now).toISOString().slice(0, 10)
      : existing.startDate;
    const baseMs = Number.isNaN(endMs) || endMs < now ? now : endMs;
    const end = new Date(baseMs + addDays * MS_PER_DAY).toISOString().slice(0, 10);

    updates.push("startDate = ?", "endDate = ?");
    values.push(start, end);
    clearNotifiedMilestones(companyId);
  }

  if (updates.length > 0) {
    values.push(companyId);
    await pool.query(`UPDATE planList SET ${updates.join(", ")} WHERE companyId = ?`, values);
  }

  const updated = await getPlanForCompany(companyId);
  if (!updated) throw new Error("Failed to load the updated plan.");

  if (addDays !== undefined && addDays > 0) {
    await notifyRenewalSuccess(companyId, updated, addDays);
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
  await pool.query(
    `INSERT INTO planList (companyId, startDate, endDate, packageLvl, isActive)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       startDate = VALUES(startDate),
       endDate = VALUES(endDate),
       packageLvl = VALUES(packageLvl),
       isActive = VALUES(isActive)`,
    [
      input.companyId,
      toSqlDate(input.startDate),
      toSqlDate(input.endDate),
      packageLvlToDays(input.packageLvl),
      input.isActive ? 1 : 0,
    ]
  );
}
