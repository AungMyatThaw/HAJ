import type { PlanRow } from "../types/Super.js";
export interface JobPostRow {
  id: number;
  companyId: number;
  jobGroupId?: number;
  jobGroup?: string;          // joined group name, API compatibility
  location?: string | null;
  countryCode?: string | null;
  startDate?: string;
  endDate?: string;
  createdAt: string;
  updatedAt?: string;
  images?: string[];          // legacy shape; images now live in jobImages
}

export interface CountryRow {
  code: string; // ISO 3166-1 alpha-2, e.g. "JP"
  name: string; // English name, e.g. "Japan"
}


export interface CompanyRow {
  id: number;
  name: string;
  prefix: string;
  logo?: string;
  companyPhone?: string;
  images: string[];
}

export interface LocationRow {
  id: number;
  companyId: number;
  title: string;
  displayAddress: string;   // required — what the admin typed, always shown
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
  currency?: string;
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
  name?: string;
  companyPhone?: string | null;
  countryCode?: string | null;
  companyURL?: string | null;
  location: string | null;

  countryName?: string | null;
  jobGroup: string | null;
  skillCategories: string[];
  skills: string[];
  salaryMin: number | null;
  salaryMax: number | null;
  salaryType?: string | null;
  currency?: string | null;
  type: string | null;
  createdAt: string;
  startDate?: string;
  endDate?: string;
}

export interface JobDetail extends Omit<JobListItem, "title"> {
  title: string;
  salaryType: string | null;
  currency?: string | null;
  images: string[];
  skillsByCategory?: { category: string; required: string[]; preferred: string[] }[];
  skillSets?: { skillCategoryId: number; skillKeyId: number; importanceLevel: string }[];
  properties: JobPropertyRow[];
  requirements?: string | null;
  startDate?: string;
  endDate?: string;
  locationId?: number | null;
  countryCode?: string | null;
  // logo?: string | null;          
  // companyPhone?: string | null;
  // createdAt: string;
}

export interface SkillCategoryRow {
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

