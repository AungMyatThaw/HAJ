import { readTable } from "../utils/jsonDB.js";
import type {
  JobPostRow,
  CompanyRow,
  LocationRow,
  JobLocationRow,
  JobSalaryRow,
  JobPropertyRow,
  JobEmploymentTypeRow,
  JobListItem,
  JobDetail,
} from "../types/job.js";

export async function getJobs(): Promise<JobListItem[]> {
  const [
    jobposts,
    companies,
    locations,
    joblocations,
    jobsalaries,
    jobproperties,
    jobemploymenttypes,
  ] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<CompanyRow>("companies"),
    readTable<LocationRow>("locations"),
    readTable<JobLocationRow>("joblocations"),
    readTable<JobSalaryRow>("jobsalaries"),
    readTable<JobPropertyRow>("jobproperties"),
    readTable<JobEmploymentTypeRow>("jobemploymenttypes"),
  ]);

  return jobposts.map((jp) => {
    const company = companies.find((c) => c.id === jp.companyId);
    const jobLoc = joblocations.find((jl) => jl.jobPostId === jp.id);
    const location = jobLoc
      ? locations.find((l) => l.id === jobLoc.locationId)
      : null;
    const salary = jobsalaries.find((js) => js.jobPostId === jp.id);
    const titleRow = jobproperties.find(
      (p) => p.jobPostId === jp.id && p.jobPropertyKey === "title"
    );
    const descRow = jobproperties.find(
      (p) => p.jobPostId === jp.id && p.jobPropertyKey === "description"
    );
    const employmentType = jobemploymenttypes.find(
      (et) => et.jobPostId === jp.id
    );

    return {
      id: jp.id,
      title: titleRow?.body ?? null,
      description: descRow?.body ?? null,
      company: company?.name ?? null,
      location: location?.address ?? null,
      salaryMin: salary?.salaryMin ?? null,
      salaryMax: salary?.salaryMax ?? null,
      type: employmentType?.name ?? null,
      createdAt: jp.createdAt,
    };
  });
}

export async function getJobById(id: string | number): Promise<JobDetail | null> {
  const jobId = typeof id === "string" ? parseInt(id) : id;

  const [
    jobposts,
    companies,
    locations,
    joblocations,
    jobsalaries,
    jobproperties,
    jobemploymenttypes,
  ] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<CompanyRow>("companies"),
    readTable<LocationRow>("locations"),
    readTable<JobLocationRow>("joblocations"),
    readTable<JobSalaryRow>("jobsalaries"),
    readTable<JobPropertyRow>("jobproperties"),
    readTable<JobEmploymentTypeRow>("jobemploymenttypes"),
  ]);

  const jp = jobposts.find((j) => j.id === jobId);
  if (!jp) return null;

  const company = companies.find((c) => c.id === jp.companyId);
  const jobLoc = joblocations.find((jl) => jl.jobPostId === jp.id);
  const location = jobLoc
    ? locations.find((l) => l.id === jobLoc.locationId)
    : null;
  const salary = jobsalaries.find((js) => js.jobPostId === jp.id);
  const employmentType = jobemploymenttypes.find(
    (et) => et.jobPostId === jp.id
  );

  const propertyRows = jobproperties
    .filter((p) => p.jobPostId === jobId)
    .sort((a, b) => a.id - b.id);

  const titleRow = propertyRows.find((p) => p.jobPropertyKey === "title");
  const descriptionRow = propertyRows.find(
    (p) => p.jobPropertyKey === "description"
  );
// Added logo and companyPhone to the returned object
  return {
    id: jp.id,
    company: company?.name ?? null,
    logo: company?.logo ?? null,
    companyPhone: company?.companyPhone ?? null,
    location: location?.address ?? null,
    salaryMin: salary?.salaryMin ?? null,
    salaryMax: salary?.salaryMax ?? null,
    salaryType: salary?.salaryType ?? null,
    type: employmentType?.name ?? null,
    createdAt: jp.createdAt,
    title: titleRow?.body ?? "(Untitled)",
    description: descriptionRow?.body ?? "",
    properties: propertyRows.filter(
      (p) => p.jobPropertyKey !== "title" && p.jobPropertyKey !== "description"
    ),
  };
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

export async function getAdminJobOverview(): Promise<AdminJobOverviewItem[]> {
  const [jobposts, jobproperties] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<JobPropertyRow>("jobproperties"),
  ]);

  let applications: any[] = [];
  try {
    applications = await readTable<any>("applications");
  } catch (err) {
    applications = [];
  }

  const now = new Date();

  return jobposts.map((jp) => {
    const titleRow = jobproperties.find(
      (p) => p.jobPostId === jp.id && p.jobPropertyKey.toLowerCase() === "title"
    );
    const title = titleRow?.body || `Job Post #${jp.id}`;

    const startDate = jp.startDate || jp.createdAt.split("T")[0];
    const endDate = jp.endDate || "2026-12-31";

    const end = new Date(endDate);
    const status = now <= end ? "Active" : "Closed";

    const applicantCount = applications.filter(
      (app) => String(app.jobId) === String(jp.id)
    ).length;

    return {
      id: jp.id,
      group: jp.jobGroup || "Engineering",
      title,
      startDate,
      endDate,
      status,
      applicants: applicantCount,
    };
  });
}