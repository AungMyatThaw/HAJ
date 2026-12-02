import { definePort } from "../port.js";
import type {
  CompanyRecord,
  CreateCompanyInput,
  DisplaySettings,
  UpdateCompanyCoreInput,
} from "../company.js";

// Stores companies, their gallery images and display settings.
// The real one is infrastructure/mysql/companyRepository.ts.
export interface CompanyRepository {
  // All companies with their gallery URLs, in id order.
  listCompanies(): Promise<CompanyRecord[]>;
  findById(id: number): Promise<CompanyRecord | null>;
  exists(id: number): Promise<boolean>;
  findName(id: number): Promise<string | null>;
  // Returns the new company id.
  insert(input: CreateCompanyInput): Promise<number>;
  deleteById(id: number): Promise<void>;
  // Updates only the fields that are not undefined. Call it with at least one field.
  // Returns true when a row was changed.
  updateColumns(input: { id: number; data: UpdateCompanyCoreInput }): Promise<boolean>;
  // True when one of this company's jobs uses this address text.
  isLocationUsedByJob(input: { companyId: number; displayAddress: string }): Promise<boolean>;
  // True when one of this company's jobs uses this image.
  isImageUsedByJob(input: { companyId: number; imagePath: string }): Promise<boolean>;
  countImages(companyId: number): Promise<number>;
  insertImages(input: { companyId: number; urls: string[] }): Promise<void>;
  // Returns true when a row was deleted.
  deleteImage(input: { companyId: number; url: string }): Promise<boolean>;
  // Empty lists when the company does not exist.
  readDisplaySettings(companyId: number): Promise<DisplaySettings>;
  writeDisplaySettings(input: { companyId: number; settings: DisplaySettings }): Promise<void>;
  // The company that owns this job, or null when the job does not exist.
  findCompanyIdOfJob(jobId: number): Promise<number | null>;
}

export const companyRepository = definePort<CompanyRepository>("CompanyRepository");
