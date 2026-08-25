export interface JobPostRow {
  id: number;
  companyId: number;
  jobGroup?: string;
  startDate?: string;
  endDate?: string;
  createdAt: string;
}

export interface CompanyRow {
  id: number;
  name: string;
  logo: string;
  companyPhone?: string;
  phoneNumber?: string;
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

export interface JobStatusRow {
  jobPostId: number;
  isActive: boolean;
}

export interface JobListItem {
  id: number;
  title: string | null;
  description: string | null;
  company: string | null;
  logo?: string | null;          
  companyPhone?: string | null;  
  companyURL?: string | null;    
  location: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  type: string | null;
  createdAt: string;
}

export interface JobDetail extends Omit<JobListItem, "title"> {
  title: string;
  salaryType: string | null;
  properties: JobPropertyRow[];
  logo?: string | null;          
  companyPhone?: string | null;  
  createdAt: string;
}

