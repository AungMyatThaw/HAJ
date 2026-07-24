export interface JobPostRow {
  id: number;
  companyId: number;
  createdAt: string;
}

export interface CompanyRow {
  id: number;
  name: string;
}

export interface LocationRow {
  id: number;
  address: string;
}

export interface JobLocationRow {
  jobPostId: number;
  locationId: number;
}

export interface JobSalaryRow {
  jobPostId: number;
  salaryMin: number;
  salaryMax: number;
  salaryType: string;
}

export interface JobPropertyRow {
  id: number;
  jobPostId: number;
  jobPropertyKey: string;
  body: string;
}

export interface JobEmploymentTypeRow {
  jobPostId: number;
  name: string;
}

export interface JobListItem {
  id: number;
  title: string | null;
  description: string | null;
  company: string | null;
  location: string | null;
  salary_min: number | null;
  salary_max: number | null;
  type: string | null;
  created_at: string;
}

export interface JobDetail extends Omit<JobListItem, "title"> {
  title: string;
  salary_type: string | null;
  properties: JobPropertyRow[];
}
