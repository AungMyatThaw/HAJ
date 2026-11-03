import { readTable, writeTable } from "../utils/jsonDB.js";
import type { CompanyRow } from "../types/job.js";

// The company row may carry a description that the shared CompanyRow type doesn't list
type CompanyWithDescription = CompanyRow & { description?: string };

export const MAX_DESCRIPTION_LENGTH = 10000;

// Saves the company description (formatted text). Returns false if the company doesn't exist.
export async function setCompanyDescription(
  id: string | number,
  description: string
): Promise<boolean> {
  const companyId = typeof id === "string" ? parseInt(id, 10) : id;
  const companies = await readTable<CompanyWithDescription>("companies");

  const company = companies.find((c) => Number(c.id) === companyId);
  if (!company) return false;

  company.description = description;
  await writeTable("companies", companies);
  return true;
}