import type { Request } from "express";
import type { JobPostRow, JobPropertyRow } from "../types/job.js";
import { readTable, writeTable } from "../utils/jsonDB.js";

export interface ApplicationData {
  id: number;
  jobId: string;
  name: string;
  email: string;
  phone: string;
  gender: string;
  age: string;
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
function getCvPathFromFile(file?: Express.Multer.File): string {
  return file ? `/uploads/cvs/${file.filename}` : "";
}

export async function createApplicant(req: Request) {
  const { jobId, name, email, phone, gender, age } = req.body;

  if (!name || !email || !phone || !gender || !age) {
    throw new Error("All applicant fields are required.");
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(String(email).trim())) {
    throw new Error("Invalid email address format.");
  }

  if (!req.file) {
    throw new Error("CV upload is required.");
  }

  const applications = await readTable<ApplicationData>("applications");
  const newId = applications.length > 0 ? Math.max(...applications.map((a) => a.id)) + 1 : 1;

  const newApplication: ApplicationData = {
    id: newId,
    jobId: jobId || "",
    name,
    email,
    phone,
    gender,
    age,
    cvPath: getCvPathFromFile(req.file),
    appliedAt: new Date().toISOString(),
  };

  applications.push(newApplication);
  await writeTable("applications", applications);

  return newApplication;
}
