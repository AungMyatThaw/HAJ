import { readTable, writeTable } from "../utils/jsonDB.js";
import type {
  JobPostRow,
  CompanyRow,
  LocationRow,
  JobLocationRow,
  JobSalaryRow,
  JobPropertyRow,
  JobEmploymentTypeRow,
  JobStatusRow,
  JobListItem,
  JobDetail,
} from "../types/job.js";

export async function updateJob(
  id: string | number,
  data: Partial<JobDetail>
): Promise<JobDetail | null> {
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

  const nextPropertyId = () =>
    jobproperties.length > 0
      ? Math.max(...jobproperties.map((p) => p.id)) + 1
      : 1;

  function upsertProperty(key: string, body: string) {
    const existing = jobproperties.find(
      (p) => p.jobPostId === jobId && p.jobPropertyKey.toLowerCase() === key
    );
    if (existing) {
      existing.body = body;
    } else {
      jobproperties.push({
        id: nextPropertyId(),
        jobPostId: jobId,
        jobPropertyKey: key,
        body,
      });
    }
  }

  // 1. Title & description live in jobproperties too
  if (data.title !== undefined) upsertProperty("title", data.title);
  if (data.description !== undefined)
    upsertProperty("description", data.description ?? "");

  // 2. Other sections (Requirements, Responsibilities, etc.)
  if (data.properties) {
    const kept = jobproperties.filter(
      (p) =>
        p.jobPostId !== jobId ||
        p.jobPropertyKey === "title" ||
        p.jobPropertyKey === "description"
    );
    const incoming = data.properties.map((p) => ({
      ...p,
      id: p.id < 0 ? nextPropertyId() : p.id, // real id for new rows
      jobPostId: jobId,
    }));
    jobproperties.length = 0;
    jobproperties.push(...kept, ...incoming);
  }

  // 3. Salary
  if (
    data.salaryMin !== undefined ||
    data.salaryMax !== undefined ||
    data.salaryType !== undefined
  ) {
    const salaryRow = jobsalaries.find((s) => s.jobPostId === jobId);
    if (salaryRow) {
      if (data.salaryMin !== undefined) salaryRow.salaryMin = data.salaryMin ?? salaryRow.salaryMin;
      if (data.salaryMax !== undefined) salaryRow.salaryMax = data.salaryMax ?? salaryRow.salaryMax;
      if (data.salaryType !== undefined) salaryRow.salaryType = data.salaryType ?? salaryRow.salaryType;
    } else {
      jobsalaries.push({
        jobPostId: jobId,
        salaryMin: data.salaryMin ?? 0,
        salaryMax: data.salaryMax ?? 0,
        salaryType: data.salaryType ?? "",
      });
    }
  }

  // 4. Employment type
  if (data.type !== undefined) {
    const typeRow = jobemploymenttypes.find((et) => et.jobPostId === jobId);
    if (typeRow) {
      typeRow.name = data.type ?? typeRow.name;
    } else {
      jobemploymenttypes.push({ jobPostId: jobId, name: data.type ?? "" });
    }
  }

  // 5. Location (see caveat above)
  if (data.location !== undefined) {
    const jobLoc = joblocations.find((jl) => jl.jobPostId === jobId);
    if (jobLoc) {
      const locRow = locations.find((l) => l.id === jobLoc.locationId);
      if (locRow) locRow.address = data.location ?? locRow.address;
    }
  }

  // 6. Company name / logo / phone
  if (data.company !== undefined || data.logo !== undefined || data.companyPhone !== undefined) {
    const companyRow = companies.find((c) => c.id === jp.companyId);
    if (companyRow) {
      if (data.company !== undefined && data.company !== null) companyRow.name = data.company;
      if (data.logo !== undefined) companyRow.logo = data.logo ?? companyRow.logo;
      if (data.companyPhone !== undefined) {
        companyRow.companyPhone = data.companyPhone ?? companyRow.companyPhone;
        companyRow.phoneNumber = data.companyPhone ?? companyRow.phoneNumber;
      }
    }
  }

  await Promise.all([
    writeTable("jobproperties", jobproperties),
    writeTable("jobsalaries", jobsalaries),
    writeTable("jobemploymenttypes", jobemploymenttypes),
    writeTable("locations", locations),
    writeTable("companies", companies),
  ]);

  return getJobById(jobId, true);
}

function isDateExpired(endDateStr?: string): boolean {
  if (!endDateStr) return false;
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  const todayStr = `${year}-${month}-${day}`;
  return endDateStr < todayStr;
}

export async function getJobs(
  includeInactive = false,
  companyId?: number
): Promise<JobListItem[]> {
  let jobStatuses: JobStatusRow[] = [];
  try {
    jobStatuses = await readTable<JobStatusRow>("jobStatus");
  } catch (err) {
    jobStatuses = [];
  }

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

  // Filter out inactive or expired jobs for client view unless includeInactive is true, and filter by companyId if provided
  const activeJobPosts = jobposts.filter((jp) => {
    if (companyId !== undefined && jp.companyId !== companyId) return false;
    if (includeInactive) return true;
    const statusEntry = jobStatuses.find((s) => s.jobPostId === jp.id);
    const manualActive = statusEntry ? statusEntry.isActive : true;
    const expired = isDateExpired(jp.endDate);
    return manualActive && !expired;
  });

  return activeJobPosts.map((jp) => {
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
      logo: company?.logo ?? null,
      companyPhone: company?.phoneNumber || company?.companyPhone || null,
      location: location?.address ?? null,
      salaryMin: salary?.salaryMin ?? null,
      salaryMax: salary?.salaryMax ?? null,
      type: employmentType?.name ?? null,
      createdAt: jp.createdAt,
    };
  });
}

export async function getJobById(
  id: string | number,
  includeInactive = false
): Promise<JobDetail | null> {
  const jobId = typeof id === "string" ? parseInt(id, 10) : id;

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

  let jobStatuses: JobStatusRow[] = [];
  try {
    jobStatuses = await readTable<JobStatusRow>("jobStatus");
  } catch (err) {
    jobStatuses = [];
  }

  const statusEntry = jobStatuses.find((s) => s.jobPostId === jobId);
  const manualActive = statusEntry ? statusEntry.isActive : true;
  const expired = isDateExpired(jp.endDate);

  if (!includeInactive && (!manualActive || expired)) {
    // If inactive or expired, return null for client view
    return null;
  }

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

  const titleRow = propertyRows.find(
    (p) => p.jobPropertyKey.toLowerCase() === "title"
  );
  const descriptionRow = propertyRows.find(
    (p) => p.jobPropertyKey.toLowerCase() === 'description'
  );

  return {
    id: jp.id,
    company: company?.name ?? null,
    logo: company?.logo ?? null,
    companyPhone: company?.phoneNumber || company?.companyPhone || null,
    location: location?.address ?? null,
    salaryMin: salary?.salaryMin ?? null,
    salaryMax: salary?.salaryMax ?? null,
    salaryType: salary?.salaryType ?? null,
    type: employmentType?.name ?? null,
    createdAt: jp.createdAt,
    title: titleRow?.body ?? "(Untitled)",
    description: descriptionRow?.body ?? "",
    properties: propertyRows.filter(
      (p) => p.jobPropertyKey.toLowerCase() !== "title" && p.jobPropertyKey.toLowerCase() !== "description"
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
  isActive: boolean;
  applicants: number;
}

export async function getAdminJobOverview(companyId?: number): Promise<AdminJobOverviewItem[]> {
  const [jobposts, jobproperties] = await Promise.all([
    readTable<JobPostRow>("jobposts"),
    readTable<JobPropertyRow>("jobproperties"),
  ]);

  const targetPosts = companyId !== undefined
    ? jobposts.filter((jp) => jp.companyId === companyId)
    : jobposts;

  let jobStatuses: JobStatusRow[] = [];
  try {
    jobStatuses = await readTable<JobStatusRow>("jobStatus");
  } catch (err) {
    jobStatuses = [];
  }

  let applications: any[] = [];
  try {
    applications = await readTable<any>("applications");
  } catch (err) {
    applications = [];
  }

  return targetPosts.map((jp) => {
    const titleRow = jobproperties.find(
      (p) => p.jobPostId === jp.id && p.jobPropertyKey.toLowerCase() === "title"
    );
    const title = titleRow?.body || `Job Post #${jp.id}`;

    const startDate = jp.startDate || jp.createdAt.split("T")[0];
    const endDate = jp.endDate || "2026-12-31";

    const statusEntry = jobStatuses.find((s) => s.jobPostId === jp.id);
    const manualActive = statusEntry ? statusEntry.isActive : true;
    const isExpired = isDateExpired(endDate);

    const isActive = manualActive && !isExpired;
    const status = !manualActive ? "Inactive" : isExpired ? "Inactive" : "Active";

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
      isActive,
      applicants: applicantCount,
    };
  });
}

export async function updateJobStatus(
  id: string | number,
  isActive: boolean,
  startDate?: string,
  endDate?: string
): Promise<{ jobPostId: number; isActive: boolean; startDate?: string; endDate?: string }> {
  const jobId = typeof id === "string" ? parseInt(id, 10) : id;

  let jobStatuses: JobStatusRow[] = [];
  try {
    jobStatuses = await readTable<JobStatusRow>("jobStatus");
  } catch (err) {
    jobStatuses = [];
  }

  const existingIndex = jobStatuses.findIndex((s) => s.jobPostId === jobId);
  if (existingIndex !== -1) {
    jobStatuses[existingIndex].isActive = isActive;
  } else {
    jobStatuses.push({ jobPostId: jobId, isActive });
  }

  await writeTable("jobStatus", jobStatuses);

  let finalStartDate = startDate;
  let finalEndDate = endDate;

  if (startDate || endDate) {
    const jobposts = await readTable<JobPostRow>("jobposts");
    const jp = jobposts.find((j) => j.id === jobId);
    if (jp) {
      if (startDate) jp.startDate = startDate;
      if (endDate) jp.endDate = endDate;
      finalStartDate = jp.startDate;
      finalEndDate = jp.endDate;
      await writeTable("jobposts", jobposts);
    }
  }

  return { jobPostId: jobId, isActive, startDate: finalStartDate, endDate: finalEndDate };
}