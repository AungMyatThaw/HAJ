import { jobRepository } from "../domain/ports/jobRepository.js";
import type { CountryRow } from "../domain/job.js";

// A country with MORE than this many job posts goes in the "common" list.
const COMMON_THRESHOLD = 10;

export async function getCountryOptions(): Promise<{
  common: CountryRow[];
  others: CountryRow[];
}> {
  // One query gives every country with its job count (zero included).
  const rows = await jobRepository.get().listCountryJobCounts();

  const common: CountryRow[] = [];
  const others: CountryRow[] = [];

  for (const r of rows) {
    const country: CountryRow = { code: r.code, name: r.name };
    if (Number(r.jobCount) > COMMON_THRESHOLD) {
      common.push(country);
    } else {
      others.push(country);
    }
  }

  return { common, others };
}
