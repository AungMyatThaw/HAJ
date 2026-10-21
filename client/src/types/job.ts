export interface JobPostRow {
  id: number;
  images: string[];
  companyId: number;
  countryCode?: string | null; // ISO code like "JP" — null/missing for old jobs
  jobGroup?: string;
  startDate?: string;
  endDate?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CountryRow {
  code: string; // ISO 3166-1 alpha-2, e.g. "JP"
  name: string; // English name, e.g. "Japan"
}

export interface CompanyRow {
  id: number;
  name: string;
  prefix: string;
  logo: string;
  companyPhone?: string;
  phoneNumber?: string;
}

export interface LocationRow {
  id: number;
  companyId: number;
  title: string;
  displayAddress: string;   // required — what the admin typed, always shown to users
  address?: string;         // optional — geocoded result, used only for the map link
  postalCodes: string;
  country: string;
  latitude: number;
  longitude: number;
  createdAt: string;
  updatedAt: string;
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
  currency?: string | null;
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
  logo?: string | null;
  companyPhone?: string | null;
  companyURL?: string | null;
  location: string | null;
  countryCode?: string | null;
  countryName?: string | null;
  jobGroup: string | null;
  skillCategories: string[];
  skills?: string[];
  salaryMin: number | null;
  salaryMax: number | null;
  salaryType: string | null;
  currency?: string | null;
  type: string | null;
  createdAt: string;
  startDate?: string | null;
  endDate?: string | null;
}

// Updated to type intersection for unambiguous property resolution
export type JobDetail = Omit<JobListItem, "title"> & {
  title: string;
  images: string[];
  salaryType: string | null;
  requirements?: string | null;
  properties: JobPropertyRow[];
  startDate?: string | null;
  endDate?: string | null;
  skillsByCategory?: { category: string; required: string[]; preferred: string[] }[];
  skillSets?: { skillCategoryId: number; skillKeyId: number; importanceLevel: string }[];
  // logo?: string | null;
  // companyPhone?: string | null;
  // createdAt: string;
};

export interface SkillcategoryRow {
  id: number;
  companyId: number;
  name: string;
}

export interface SkillKeyRow {
  id: number;
  skillCategoryId: number;
  name: string;
}

export interface SkillSetRow {
  id: number;
  jobPostId: number;
  skillKeyId: number;
  importanceLevel: string;
}