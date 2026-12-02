// Package plan rules (domain: no database, no HTTP).
// plans.packageLvl is INT in SQL (number of days). Package labels are an
// in-code constant used only for the existing API/UI shape (no reference table).

export interface PackagePlan {
  id: number;
  packageLvl: string;
  days: number;
  description?: string;
}

export const PACKAGE_PLAN_LIST: PackagePlan[] = [
  { id: 1, packageLvl: "Plan 1", days: 30, description: "30 Days Package" },
  { id: 2, packageLvl: "Plan 2", days: 90, description: "90 Days Package" },
  { id: 3, packageLvl: "Plan 3", days: 180, description: "180 Days Package" },
  { id: 4, packageLvl: "Plan 4", days: 360, description: "360 Days Package" },
];

export const PACKAGE_LEVELS = [
  "Plan 1", "Plan 2", "Plan 3", "Plan 4",
  "plan1", "plan2", "plan3", "plan4",
];

function normalizeLabel(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

/** Number-of-days stored in plans.packageLvl -> API label ("Plan 1", ...). */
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
