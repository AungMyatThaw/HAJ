import { readTable, writeTable } from "../utils/jsonDB.js";
import type { CompanyRow, LocationRow } from "../types/job.js";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface CompanyDetail extends CompanyRow {
  locations: LocationRow[];
}

// The logo lives in uploads/companies/<id>/logo/. If that folder has an image,
// that file is the company's logo, whatever companies.json says.
// The newest file wins. ?v=<time> stops the browser showing a stale cached logo.
async function findLogoFromFolder(companyId: number): Promise<string | null> {
  try {
    const dir = path.resolve(__dirname, "../../../data/uploads/companies", String(companyId), "logo");
    const names = await fs.readdir(dir);
    let best: { name: string; mtime: number } | null = null;

    for (const name of names) {
      if (!/\.(png|jpe?g|webp|gif|avif)$/i.test(name)) continue;
      const { mtimeMs } = await fs.stat(path.join(dir, name));
      if (!best || mtimeMs > best.mtime) best = { name, mtime: mtimeMs };
    }

    if (!best) return null;
    return `/uploads/companies/${companyId}/logo/${best.name}?v=${Math.round(best.mtime)}`;
  } catch {
    return null; // no logo folder yet
  }
}

export async function getCompanyById(id: string | number): Promise<CompanyDetail | null> {
  const companyId = typeof id === "string" ? parseInt(id, 10) : id;

  const [companies, locations] = await Promise.all([
    readTable<CompanyRow>("companies"),
    readTable<LocationRow>("locations"),
  ]);

  const company = companies.find((c) => Number(c.id) === companyId);
  if (!company) return null;

  const companyLocations = locations
    .filter((l) => Number(l.companyId) === companyId)
    .map((l) => ({
      ...l,
      displayAddress: l.displayAddress || l.address || "",
    }));

  const folderLogo = await findLogoFromFolder(companyId);

  return {
    ...company,
    logo: folderLogo ?? company.logo,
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

// Jobs store a plain copied displayAddress string (not a relational link to
// a location id — see earlier decision), so "in use" is a string comparison
// against jobs belonging to the same company, not a foreign-key lookup.
async function isLocationUsedByJob(companyId: number, displayAddress: string): Promise<boolean> {
  const jobs = await readTable<{ companyId: number; location?: string | null }>("jobposts");
  return jobs.some(
    (job) => Number(job.companyId) === companyId && job.location === displayAddress
  );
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
  const target = locations.find(
    (l) => Number(l.id) === locId && Number(l.companyId) === id
  );
  if (!target) return false;

  const companyLocationCount = locations.filter(
    (l) => Number(l.companyId) === id
  ).length;

  if (companyLocationCount <= 1) {
    throw new Error("Cannot delete the last remaining location for this company");
  }

  const inUse = await isLocationUsedByJob(id, target.displayAddress);
  if (inUse) {
    throw new Error("This location is used by an active job post and can't be deleted");
  }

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

  const inUse = await isImageUsedByJob(companyId, imagePath);
  if (inUse) {
    throw new Error("This image is used by an active job post and can't be deleted");
  }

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

async function isImageUsedByJob(companyId: number, imagePath: string): Promise<boolean> {
  const jobs = await readTable<{ companyId: number; images?: string[] }>("jobposts");
  return jobs.some(
    (job) => Number(job.companyId) === companyId && (job.images ?? []).includes(imagePath)
  );
}