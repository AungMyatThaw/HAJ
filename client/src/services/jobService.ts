import type { JobListItem } from "../types/job";

const API_BASE_URL = "http://localhost:5000/api";

export async function getJobs(companyId?: number, assignedGroups?: string[]): Promise<JobListItem[]> {
  const params = new URLSearchParams();
  if (companyId !== undefined) params.append("companyId", String(companyId));
  if (assignedGroups && assignedGroups.length > 0) params.append("assignedGroups", assignedGroups.join(","));
  const queryStr = params.toString() ? `?${params.toString()}` : "";
  const response = await fetch(`${API_BASE_URL}/jobs${queryStr}`);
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
  isActive: boolean;
  applicants: number;
}

export async function getJobOverview(companyId?: number, assignedGroups?: string[]): Promise<AdminJobOverviewItem[]> {
  const params = new URLSearchParams();
  if (companyId !== undefined) params.append("companyId", String(companyId));
  if (assignedGroups && assignedGroups.length > 0) params.append("assignedGroups", assignedGroups.join(","));
  const queryStr = params.toString() ? `?${params.toString()}` : "";
  const response = await fetch(`${API_BASE_URL}/jobs/overview${queryStr}`);
  if (!response.ok) {
    throw new Error("Failed to fetch job overview.");
  }
  return await response.json();
}

export async function updateJobStatus(
  jobId: number,
  isActive: boolean,
  startDate?: string,
  endDate?: string
): Promise<{ jobPostId: number; isActive: boolean; startDate?: string; endDate?: string }> {
  const response = await fetch(`${API_BASE_URL}/jobs/${jobId}/status`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ isActive, startDate, endDate }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || "Failed to update job status.");
  }
  return await response.json();
}

export async function deleteJobPost(
  jobId: number
): Promise<{ success: boolean; deletedJobId: number; deletedApplicantsCount: number }> {
  const response = await fetch(`${API_BASE_URL}/jobs/${jobId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || "Failed to delete job post.");
  }
  return await response.json();
}
