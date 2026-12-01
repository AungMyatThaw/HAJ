
//Import from SQL
import type { RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
// Minimum wage amounts (keep the same numbers as the client copy).
const MMK_MIN_DAILY_WAGE = 7800; // Myanmar kyat, per day
const YEN_MIN_HOURLY_WAGE = 1085; // Japanese yen, per hour
const WORK_DAYS_PER_MONTH = 30;

// Keep BASE_WAGE and getMinimumSalary identical to the client copy.
const BASE_WAGE: Record<
  string,
  { unit: "hourly" | "daily"; amount: number; daysPerMonth: number }
> = {
  MMK: { unit: "daily", amount: MMK_MIN_DAILY_WAGE, daysPerMonth: WORK_DAYS_PER_MONTH },
  YEN: { unit: "hourly", amount: YEN_MIN_HOURLY_WAGE, daysPerMonth: WORK_DAYS_PER_MONTH },
};

const HOURS_PER_DAY = 8;
const MONTHS_PER_YEAR = 12;

export function getMinimumSalary(currency: string, salaryType: string): number | null {
  const base = BASE_WAGE[currency?.trim().toUpperCase()];
  if (!base) return null;

  const hourly = base.unit === "hourly" ? base.amount : base.amount / HOURS_PER_DAY;
  const monthly = hourly * HOURS_PER_DAY * base.daysPerMonth;

  switch (salaryType?.trim().toLowerCase()) {
    case "hourly":
      return Math.round(hourly);
    case "monthly":
      return Math.round(monthly);
    case "yearly":
      return Math.round(monthly * MONTHS_PER_YEAR);
    default:
      return null;
  }
}

// Returns an error message when salaryMin is below the minimum, else null.
// Parameter order matches the call in createJob: (currency, type, min, max).
export function validateSalary(
  currency: string,
  salaryType: string,
  salaryMin?: number | null,
  _salaryMax?: number | null
): string | null {
  const minimum = getMinimumSalary(currency, salaryType);
  if (minimum === null) return null;

  if (salaryMin != null && salaryMin > 0 && salaryMin < minimum) {
    return `Minimum ${salaryType.trim().toLowerCase()} salary for ${currency.toUpperCase()} is ${minimum.toLocaleString("en-US")}.`;
  }
  return null;
}