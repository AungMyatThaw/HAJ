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

export interface JobProperty {
  id: number;
  jobPostId: number;
  jobPropertyKey: string;
  body: string;
}

export interface JobDetail extends Omit<JobListItem, "title"> {
  title: string;
  salary_type: string | null;
  properties: JobProperty[];
}
