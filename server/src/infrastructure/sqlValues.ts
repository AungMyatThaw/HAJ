// Shared conversions between JSON-friendly values and MySQL column values.

// Length of "YYYY-MM-DDTHH:MM:SS" at the start of an ISO date string.
const ISO_DATETIME_LENGTH = 19;

/** MySQL DATETIME (from mysql2 with dateStrings: true) -> Unix milliseconds. */
export function toEpochMs(value: unknown): number {
  if (value === null || value === undefined || value === "") return 0;
  if (value instanceof Date) return value.getTime();

  if (typeof value === "number") return value;

  const text = String(value);
  if (/^\d+$/.test(text)) return Number(text);

  // Imported DATETIME strings are UTC, e.g. "2026-08-20 12:34:56".
  const utcMatch = text.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/);
  const parsed = Date.parse(utcMatch ? `${utcMatch[1]}T${utcMatch[2]}Z` : text);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** Unix milliseconds -> MySQL DATETIME string (UTC), matching the importer. */
export function toSqlDatetime(value: unknown): string | null {
  const ms = toEpochMs(value);
  if (!ms) return null;
  return new Date(ms).toISOString().slice(0, ISO_DATETIME_LENGTH).replace("T", " ");
}

/** mysql2 usually parses JSON columns already; accept a JSON string as a fallback. */
export function parseJsonArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value !== "string" || value.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}
