// services/jobGroupService.ts
import { jobRepository } from "../domain/ports/jobRepository.js";
import type { JobGroup } from "../domain/ports/jobRepository.js";

export type { JobGroup };

// All job groups, in id order (the same order the old jobgroups.json had).
export async function getAllJobGroups(): Promise<JobGroup[]> {
  return jobRepository.get().listJobGroups();
}

// Names only. GET /job-groups returns this shape today, so the React side stays unchanged.
export async function getJobGroupNames(): Promise<string[]> {
  const groups = await getAllJobGroups();
  return groups.map((g) => g.name);
}
