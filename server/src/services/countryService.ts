import { readTable } from "../utils/jsonDB.js";
import type { CountryRow, JobPostRow } from "../types/job.js";

const COMMON_THRESHOLD = 10;

export async function getCountryOptions(): Promise<{
  common: CountryRow[];
  others: CountryRow[];
}> {
  const [countries, jobs] = await Promise.all([
    readTable<CountryRow>("countries"),
    readTable<JobPostRow>("jobposts"),
  ]);

  const counts = new Map<string, number>();
  for (const j of jobs) {
    if (j.countryCode) {
      counts.set(j.countryCode, (counts.get(j.countryCode) ?? 0) + 1);
    }
  }

  const common = countries.filter((c) => (counts.get(c.code) ?? 0) > COMMON_THRESHOLD);
  const commonCodes = new Set(common.map((c) => c.code));
  const others = countries.filter((c) => !commonCodes.has(c.code));

  return { common, others };
}