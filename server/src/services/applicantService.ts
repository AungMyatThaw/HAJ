import type { Request } from "express";
import { readTable } from "../utils/jsonDB.js";
import type { JobPostRow, JobPropertyRow } from "../types/job.js";

export interface ApplicantRequestBody {
  applicant_name: string;
  applicant_email: string;
  applicant_phno: string;
}

export interface ApplicationItem {
  id: number;
  jobId: string;
  name: string;
  email: string;
  phone: string;
  gender?: string;
  age?: string;
  cvPath: string;
  appliedAt: string;
}

export async function createApplicant(req: Request<unknown, unknown, ApplicantRequestBody>) {
  const { applicant_name, applicant_email, applicant_phno } = req.body;
  return {
    applicant_name,
    applicant_email,
    applicant_phno,
  };
}

export async function getApplicantsByJobId(jobId: string): Promise<{ jobTitle: string; applicants: ApplicationItem[] }> {
  const [jobposts, jobproperties] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<JobPropertyRow>("jobproperties"),
  ]);

  const jp = jobposts.find((j) => String(j.id) === String(jobId));
  const titleRow = jobproperties.find(
    (p) => String(p.jobPostId) === String(jobId) && p.jobPropertyKey.toLowerCase() === "title"
  );
  const jobTitle = titleRow?.body || (jp ? `Job Post #${jp.id}` : `Job Post #${jobId}`);

  let applications: ApplicationItem[] = [];
  try {
    applications = await readTable<ApplicationItem>("applications");
  } catch (err) {
    applications = [];
  }

  const filtered = applications.filter((app) => String(app.jobId) === String(jobId));

  return {
    jobTitle,
    applicants: filtered,
  };
}
