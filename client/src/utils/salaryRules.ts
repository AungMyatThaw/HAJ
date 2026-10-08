// Base minimum wage per currency. Every salary type is derived from this one
// number. Keys must match the Currency dropdown values ("MMK", "YEN").
// Currencies not listed here are simply not checked.
const BASE_WAGE: Record<
  string,
  { unit: "hourly" | "daily"; amount: number; daysPerMonth: number }
> = {
  MMK: { unit: "daily", amount: 7800, daysPerMonth: 30 },
  YEN: { unit: "hourly", amount: 1085, daysPerMonth: 30 },
};

const HOURS_PER_DAY = 8;

// Minimum allowed amount for this currency and salary type, or null when
// there is nothing to check (unknown currency, or "Negotiable").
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
      return Math.round(monthly * 12);
    default:
      return null;
  }
}