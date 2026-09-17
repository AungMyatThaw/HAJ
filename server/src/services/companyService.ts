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
  const companyId = typeof id === "string" ? parseInt(id, 10) : id;

  const [companies, locations] = await Promise.all([
    readTable<CompanyRow>("companies"),
    readTable<LocationRow>("locations"),
  ]);

  const company = companies.find((c) => Number(c.id) === companyId);
  if (!company) return null;

  const companyLocations = locations.filter((l) => Number(l.companyId) === companyId);

  return {
    ...company,
    locations: companyLocations,
  };
}

export interface AddLocationInput {
  title: string;
  displayAddress: string;
  address?: string;
  postalCodes?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
}

export async function addCompanyLocation(
  companyId: string | number,
  data: AddLocationInput
): Promise<LocationRow | null> {
  const id =
    typeof companyId === "string"
      ? parseInt(companyId, 10)
      : companyId;

  const companies = await readTable<CompanyRow>("companies");

  const company = companies.find((c) => Number(c.id) === id);

  if (!company) return null;

  const locations = await readTable<LocationRow>("locations");

  const nextId =
    locations.length > 0
      ? Math.max(...locations.map((location) => Number(location.id))) + 1
      : 1;

  const now = new Date().toISOString();

  const newLocation: LocationRow = {
    id: nextId,
    companyId: id,
    title: data.title,
    displayAddress: data.displayAddress,
    address: data.address,
    postalCodes: data.postalCodes ?? "",
    country: data.country ?? "",
    latitude: data.latitude ?? 0,
    longitude: data.longitude ?? 0,
    createdAt: now,
    updatedAt: now,
  };

  locations.push(newLocation);

  await writeTable("locations", locations);

  return newLocation;
}

export async function deleteCompanyLocation(
  companyId: string | number,
  locationId: string | number
): Promise<boolean> {
  const id = typeof companyId === "string" ? parseInt(companyId, 10) : companyId;
  const locId = typeof locationId === "string" ? parseInt(locationId, 10) : locationId;

  const companies = await readTable<CompanyRow>("companies");
  const company = companies.find((c) => Number(c.id) === id);
  if (!company) return false;

  const locations = await readTable<LocationRow>("locations");
  const exists = locations.some(
    (l) => Number(l.id) === locId && Number(l.companyId) === id
  );
  if (!exists) return false;

  const remaining = locations.filter(
    (l) => !(Number(l.id) === locId && Number(l.companyId) === id)
  );
  await writeTable("locations", remaining);
  return true;
}

export async function addCompanyImages(
  id: string | number,
  filePaths: string[]
): Promise<CompanyRow | null> {
  const companyId = typeof id === "string" ? parseInt(id, 10) : id;
  const companies = await readTable<CompanyRow>("companies");

  const company = companies.find((c) => Number(c.id) === companyId);
  if (!company) return null;

  company.images = [...(company.images ?? []), ...filePaths];
  await writeTable("companies", companies);
  return company;
}

export async function deleteCompanyImage(
  id: string | number,
  imagePath: string
): Promise<CompanyRow | null> {
  const companyId = typeof id === "string" ? parseInt(id, 10) : id;
  const companies = await readTable<CompanyRow>("companies");

  const company = companies.find((c) => Number(c.id) === companyId);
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

export interface UpdateCompanyInput {
  name?: string;
  companyPhone?: string;
  logo?: string;
}

export async function updateCompanyFull(
  id: string | number,
  data: UpdateCompanyInput
): Promise<CompanyDetail | null> {
  const companyId = typeof id === "string" ? parseInt(id, 10) : id;

  const companies = await readTable<CompanyRow>("companies");
  const companyIndex = companies.findIndex((c) => Number(c.id) === companyId);
  if (companyIndex === -1) return null;

  const existingCompany = companies[companyIndex];
  companies[companyIndex] = {
    ...existingCompany,
    name: data.name ?? existingCompany.name,
    companyPhone: data.companyPhone ?? existingCompany.companyPhone,
    logo: data.logo ?? existingCompany.logo,
  };
  await writeTable("companies", companies);

  return getCompanyById(companyId);
}