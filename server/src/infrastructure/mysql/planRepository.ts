// MySQL implementation of PlanRepository (plans table).

import type { RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import type { PlanRow } from "../../domain/plan.js";
import { packageLvlToLabel } from "../../domain/packagePlans.js";
import type {
  NewPlanRow,
  PlanChangeRow,
  PlanRepository,
  UpsertPlanRow,
} from "../../domain/ports/planRepository.js";

// Length of "YYYY-MM-DD" at the start of an ISO date string.
const ISO_DATE_LENGTH = 10;

// Columns we read from the plans table (same order in every SELECT).
const PLAN_SELECT = "SELECT id, companyId, startDate, endDate, packageLvl, isActive FROM plans";

interface PlanDbRow extends RowDataPacket {
  id: number;
  companyId: number;
  startDate: string | Date;
  endDate: string | Date;
  packageLvl: number;
  isActive: boolean | number;
}

/** Date -> "YYYY-MM-DD" (UTC). */
function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

function toSqlDate(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return toIsoDate(new Date(0));
  }
  if (value instanceof Date) return toIsoDate(value);

  const text = String(value);
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime())
    ? toIsoDate(new Date(0))
    : toIsoDate(parsed);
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

export const mysqlPlanRepository: PlanRepository = {
  async listAll(): Promise<PlanRow[]> {
    const [rows] = await pool.query<PlanDbRow[]>(
      `${PLAN_SELECT} ORDER BY id`
    );
    return rows.map(mapPlan);
  },

  async findByCompanyId(companyId: number): Promise<PlanRow | undefined> {
    const [rows] = await pool.query<PlanDbRow[]>(
      `${PLAN_SELECT} WHERE companyId = ? LIMIT 1`,
      [companyId]
    );
    return rows.length > 0 ? mapPlan(rows[0]) : undefined;
  },

  async insert(row: NewPlanRow): Promise<void> {
    await pool.query(
      `INSERT INTO plans (companyId, startDate, endDate, packageLvl, isActive)
       VALUES (?, ?, ?, ?, ?)`,
      [row.companyId, row.startDate, row.endDate, row.packageDays, row.isActive ? 1 : 0]
    );
  },

  async update({ companyId, isActive, packageDays, addDays }: PlanChangeRow): Promise<void> {
    const updates: string[] = [];
    const values: unknown[] = [];

    if (isActive !== undefined) {
      updates.push("isActive = ?");
      values.push(isActive ? 1 : 0);
    }
    if (packageDays !== undefined) {
      updates.push("packageLvl = ?");
      values.push(packageDays);
    }
    if (addDays !== undefined) {
      // The new dates are calculated inside the UPDATE from the CURRENT row.
      // So two requests at the same time both add their days (no lost update).
      // A plan that has ended (endDate today or earlier) restarts from today (UTC);
      // otherwise the days are added to the current endDate.
      // startDate must come first: it reads endDate before endDate is changed.
      updates.push(
        "startDate = IF(endDate IS NULL OR endDate <= UTC_DATE(), UTC_DATE(), startDate)",
        "endDate = DATE_ADD(IF(endDate IS NULL OR endDate <= UTC_DATE(), UTC_DATE(), endDate), INTERVAL ? DAY)"
      );
      values.push(addDays);
    }

    if (updates.length > 0) {
      values.push(companyId);
      await pool.query(`UPDATE plans SET ${updates.join(", ")} WHERE companyId = ?`, values);
    }
  },

  async upsert(row: UpsertPlanRow): Promise<void> {
    await pool.query(
      `INSERT INTO plans (companyId, startDate, endDate, packageLvl, isActive)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         startDate = VALUES(startDate),
         endDate = VALUES(endDate),
         packageLvl = VALUES(packageLvl),
         isActive = VALUES(isActive)`,
      [
        row.companyId,
        toSqlDate(row.startDate),
        toSqlDate(row.endDate),
        row.packageDays,
        row.isActive ? 1 : 0,
      ]
    );
  },
};
