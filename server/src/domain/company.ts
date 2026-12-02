// Company types shared by the company services and their ports.
import type { CompanyRow } from "./job.js";

export interface CompanyRecord extends CompanyRow {
  description: string;
}

export interface CreateCompanyInput {
  name: string;
  prefix: string;
  companyPhone: string;
  logo?: string | null;
  description?: string | null;
}

export interface UpdateCompanyCoreInput {
  name?: string | null;
  prefix?: string | null;
  companyPhone?: string | null;
  logo?: string | null;
  description?: string | null;
}

// Which locations and images the chief admin chose to show publicly.
export interface DisplaySettings {
  locationIds: number[];
  images: string[];
}
