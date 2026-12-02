import { definePort } from "../port.js";

export interface CompanyNameRow {
  id: number;
  name: string;
}

// File paths (as stored in SQL) of one company's jobs and applications.
export interface CompanyFileRefs {
  jobIds: number[];
  jobImageUrls: string[];
  cvPaths: (string | null)[];
}

// SQL used by the super admin dashboard and company deletion.
export interface SuperRepository {
  listCompanyNames(): Promise<CompanyNameRow[]>;
  companyExists(companyId: number): Promise<boolean>;
  findCompanyFileRefs(companyId: number): Promise<CompanyFileRefs>;
  /** Deletes the company row; SQL cascades remove its child rows. */
  deleteCompany(companyId: number): Promise<void>;
}

export const superRepository = definePort<SuperRepository>("SuperRepository");
