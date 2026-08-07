import type { JobListItem } from "../types/job";

const API_BASE_URL = "http://localhost:5000/api";

export async function getJobs(): Promise<JobListItem[]> {
  const response = await fetch(`${API_BASE_URL}/jobs`);
  if (!response.ok) {
    throw new Error("Failed to fetch jobs.");
  }
  return await response.json();
}

export interface AdminJobOverviewItem {
  id: number;
  group: string;
  title: string;
  startDate: string;
  endDate: string;
  status: string;
  applicants: number;
}

export async function getJobOverview(): Promise<AdminJobOverviewItem[]> {
  const response = await fetch(`${API_BASE_URL}/jobs/overview`);
  if (!response.ok) {
    throw new Error("Failed to fetch job overview.");
  }
  return await response.json();
}
