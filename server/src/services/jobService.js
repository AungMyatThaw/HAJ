import { readTable } from "../utils/jsonDB.js";

export async function getJobs() {
  const [
    jobposts,
    companies,
    locations,
    joblocations,
    jobsalaries,
    jobproperties,
    jobemploymenttypes,
  ] = await Promise.all([
    readTable("jobposts"),
    readTable("companies"),
    readTable("locations"),
    readTable("joblocations"),
    readTable("jobsalaries"),
    readTable("jobproperties"),
    readTable("jobemploymenttypes"),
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
      salary_min: salary?.salaryMin ?? null,
      salary_max: salary?.salaryMax ?? null,
      type: employmentType?.name ?? null,
      created_at: jp.createdAt,
    };
  });
}

export async function getJobById(id) {
  const jobId = parseInt(id);

  const [
    jobposts,
    companies,
    locations,
    joblocations,
    jobsalaries,
    jobproperties,
    jobemploymenttypes,
  ] = await Promise.all([
    readTable("jobposts"),
    readTable("companies"),
    readTable("locations"),
    readTable("joblocations"),
    readTable("jobsalaries"),
    readTable("jobproperties"),
    readTable("jobemploymenttypes"),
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

  return {
    id: jp.id,
    company: company?.name ?? null,
    location: location?.address ?? null,
    salary_min: salary?.salaryMin ?? null,
    salary_max: salary?.salaryMax ?? null,
    salary_type: salary?.salaryType ?? null,
    type: employmentType?.name ?? null,
    created_at: jp.createdAt,
    title: titleRow?.body ?? "(Untitled)",
    description: descriptionRow?.body ?? "",
    properties: propertyRows.filter(
      (p) => p.jobPropertyKey !== "title" && p.jobPropertyKey !== "description"
    ),
  };
}