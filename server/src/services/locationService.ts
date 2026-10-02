import { readTable, writeTable } from "../utils/jsonDB.js";
import type { LocationRow, JobPostRow } from "../types/job.js";

export async function updateLocationAddress(
  companyId: number,
  locationId: number,
  displayAddress: string
): Promise<LocationRow | null> {
  const [locations, jobposts] = await Promise.all([
    readTable<LocationRow>("locations"),
    readTable<JobPostRow>("jobposts"),
  ]);

  // Must belong to this company
  const loc = locations.find(
    (l) => Number(l.id) === locationId && Number(l.companyId) === companyId
  );
  if (!loc) return null;

  const oldAddress = loc.displayAddress;
  loc.displayAddress = displayAddress;
  loc.updatedAt = new Date().toISOString();

  // Jobs store a copy of the branch address, keep them in sync
  for (const jp of jobposts) {
    if (Number(jp.companyId) === companyId && jp.location === oldAddress) {
      jp.location = displayAddress;
    }
  }

  await Promise.all([
    writeTable("locations", locations),
    writeTable("jobposts", jobposts),
  ]);

  return loc;
}