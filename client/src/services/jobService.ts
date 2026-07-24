import type { JobListItem } from "../types/job";

const API_BASE_URL = "http://localhost:5000/api";

export async function getJobs(): Promise<JobListItem[]> {
  const response = await fetch(`${API_BASE_URL}/jobs`);
  if (!response.ok) {
    throw new Error("Failed to fetch jobs.");
  }
  return await response.json();
}
