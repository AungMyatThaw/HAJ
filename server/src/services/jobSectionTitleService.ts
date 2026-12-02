// SQL-backed job property section titles (previously client-only JSON).

import { jobRepository } from "../domain/ports/jobRepository.js";

export async function getJobSectionTitles(): Promise<string[]> {
  return jobRepository.get().listJobSectionTitleNames();
}
