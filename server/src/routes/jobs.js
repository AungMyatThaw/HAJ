
// Fetch sample data from JSON files.

import jobposts from './jobposts.json';
import jobproperties from './jobproperties.json';
import jobsalaries from './jobsalaries.json';
import joblocations from './joblocations.json';
import companies from './companies.json';
import locations from './locations.json';

// jobproperties is a key/value table (jobPropertyKey -> body) per jobPostId.
// Collapse it into a single { title, description, requirement, ... } object per job.
function getPropertiesForJob(jobPostId) {
  return jobproperties
    .filter((p) => p.jobPostId === jobPostId)
    .reduce((acc, p) => {
      acc[p.jobPropertyKey] = p.body;
      return acc;
    }, {});
}

function getSalaryForJob(jobPostId) {
  return jobsalaries.find((s) => s.jobPostId === jobPostId) ?? null;
}

function getLocationForJob(jobPostId) {
  const link = joblocations.find((jl) => jl.jobPostId === jobPostId);
  if (!link) return null;
  return locations.find((loc) => loc.id === link.locationId) ?? null;
}

function getCompanyForJob(companyId) {
  return companies.find((c) => c.id === companyId) ?? null;
}

function formatSalary(salary) {
  if (!salary) return 'Salary not disclosed';
  const fmt = (n) => n.toLocaleString('en-US');
  return `${fmt(salary.salaryMin)} - ${fmt(salary.salaryMax)} MMK / ${salary.salaryType}`;
}

export function getJobs() {
  return jobposts.map((job) => {
    const props = getPropertiesForJob(job.id);
    const company = getCompanyForJob(job.companyId);
    const location = getLocationForJob(job.id);
    const salary = getSalaryForJob(job.id);

    return {
      id: job.id,
      title: props.title ?? 'Untitled Position',
      description: props.description ?? '',
      requirement: props.requirement ?? '',
      companyName: company?.name ?? 'Unknown company',
      location: location?.address ?? 'Location not specified',
      salaryLabel: formatSalary(salary),
      createdAt: job.createdAt,
    };
  });
}

export function getJobById(id) {
  return getJobs().find((job) => job.id === Number(id)) ?? null;
}