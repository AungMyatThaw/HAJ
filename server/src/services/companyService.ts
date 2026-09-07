import { readTable, writeTable } from "../utils/jsonDB.js";
import type { CompanyRow, LocationRow } from "../types/job.js";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface CompanyDetail extends CompanyRow {
  locations: LocationRow[];
}

export async function getCompanyById(id: string | number): Promise<CompanyDetail | null> {
  const companyId = typeof id === "string" ? parseInt(id) : id;

  const [companies, locations] = await Promise.all([
    readTable<CompanyRow>("companies"),
    readTable<LocationRow>("locations"),
  ]);

  const company = companies.find((c) => c.id === companyId);
  if (!company) return null;

  const companyLocations = locations.filter((l) => l.companyId === companyId);

  return {
    ...company,
    locations: companyLocations,
  };
}

export async function addCompanyImages(
  id: string | number,
  filePaths: string[]
): Promise<CompanyRow | null> {
  const companyId = typeof id === "string" ? parseInt(id) : id;
  const companies = await readTable<CompanyRow>("companies");

  const company = companies.find((c) => c.id === companyId);
  if (!company) return null;

  company.images = [...(company.images ?? []), ...filePaths];
  await writeTable("companies", companies);
  return company;
}

export async function deleteCompanyImage(
  id: string | number,
  imagePath: string
): Promise<CompanyRow | null> {
  const companyId = typeof id === "string" ? parseInt(id) : id;
  const companies = await readTable<CompanyRow>("companies");

  const company = companies.find((c) => c.id === companyId);
  if (!company) return null;

  company.images = (company.images ?? []).filter((img) => img !== imagePath);
  await writeTable("companies", companies);

  const filePath = path.resolve(
    __dirname,
    "../../../data/uploads",
    imagePath.replace(/^\/uploads\//, "")
  );

  try {
    await fs.unlink(filePath);
  } catch (err) {
    console.log("Could not delete file:", filePath, err);
  }

  return company;
}