import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { readTable, writeTable } from "../utils/jsonDB.js";
import { ServiceError } from "./planService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const COMPANY_TABLE = "companies";
const LOCATION_TABLE = "locations";

// Only the fields we need. Any other field on the row is kept as it is when we save.
interface CompanyFull {
  id: number;
  name: string;
  logo?: string;
  companyPhone?: string;
  description?: string;
  images?: string[];
  displayLocationIds?: number[];
  displayImages?: string[];
}

interface LocationLite {
  id: number;
  companyId: number;
  title?: string;
  displayAddress?: string;
  address?: string;
  postalCodes?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
}

export interface DisplaySettings {
  locationIds: number[];
  images: string[];
}

export interface PublicLocation {
  id: number;
  title: string;
  displayAddress: string;
  postalCodes: string;
  country: string;
  latitude: number;
  longitude: number;
}

export interface PublicCompany {
  id: number;
  name: string;
  logo: string | null;
  companyPhone: string | null;
  description: string;
  locations: PublicLocation[];
  images: string[];
}

export interface PublicCompanyListItem {
  id: number;
  name: string;
  logo: string | null;
}

// The logo lives in uploads/companies/<id>/logo/. The newest image in that folder wins;
// if there is none, the path stored on the company row is used.
async function findLogo(company: CompanyFull): Promise<string | null> {
  try {
    const dir = path.resolve(__dirname, "../../../data/uploads/companies", String(company.id), "logo");
    const names = await fs.readdir(dir);
    let best: { name: string; mtime: number } | null = null;

    for (const name of names) {
      if (!/\.(png|jpe?g|webp|gif|avif)$/i.test(name)) continue;
      const { mtimeMs } = await fs.stat(path.join(dir, name));
      if (!best || mtimeMs > best.mtime) best = { name, mtime: mtimeMs };
    }

    if (best) {
      return `/uploads/companies/${company.id}/logo/${best.name}?v=${Math.round(best.mtime)}`;
    }
  } catch {
    // no logo folder yet
  }
  return company.logo ? company.logo : null;
}

// Keeps only addresses and images that still exist and belong to this company.
// So if a photo or address is deleted later, it disappears from the public page by itself.
function cleanSettings(company: CompanyFull, locations: LocationLite[]): DisplaySettings {
  const ownIds = locations
    .filter((l) => Number(l.companyId) === Number(company.id))
    .map((l) => Number(l.id));
  const wantedIds = new Set((company.displayLocationIds ?? []).map(Number));
  const wantedImages = new Set(company.displayImages ?? []);

  return {
    locationIds: ownIds.filter((id) => wantedIds.has(id)),
    images: (company.images ?? []).filter((img) => wantedImages.has(img)),
  };
}

// For the chief admin page: what is selected right now
export async function getDisplaySettings(companyId: number): Promise<DisplaySettings | null> {
  const [companies, locations] = await Promise.all([
    readTable<CompanyFull>(COMPANY_TABLE),
    readTable<LocationLite>(LOCATION_TABLE),
  ]);
  const company = companies.find((c) => Number(c.id) === companyId);
  if (!company) return null;
  return cleanSettings(company, locations);
}

// For the chief admin page: save the selection
export async function saveDisplaySettings(
  companyId: number,
  input: { locationIds?: unknown; images?: unknown }
): Promise<DisplaySettings> {
  const { locationIds, images } = input;
  if (!Array.isArray(locationIds) || !Array.isArray(images)) {
    throw new ServiceError(400, "locationIds and images must both be lists.");
  }

  const [companies, locations] = await Promise.all([
    readTable<CompanyFull>(COMPANY_TABLE),
    readTable<LocationLite>(LOCATION_TABLE),
  ]);
  const company = companies.find((c) => Number(c.id) === companyId);
  if (!company) throw new ServiceError(404, "Company not found.");

  // Only this company's own addresses and images may be selected
  const ownIds = new Set(
    locations.filter((l) => Number(l.companyId) === companyId).map((l) => Number(l.id))
  );
  const wantedIds = Array.from(new Set(locationIds.map(Number)));
  if (wantedIds.some((id) => !Number.isInteger(id) || !ownIds.has(id))) {
    throw new ServiceError(400, "One of the selected addresses does not belong to this company.");
  }

  const ownImages = new Set(company.images ?? []);
  const wantedImages = Array.from(new Set(images));
  if (wantedImages.some((img) => typeof img !== "string" || !ownImages.has(img))) {
    throw new ServiceError(400, "One of the selected images does not belong to this company.");
  }

  company.displayLocationIds = wantedIds;
  company.displayImages = wantedImages as string[];
  await writeTable(COMPANY_TABLE, companies);

  return cleanSettings(company, locations);
}

// Public list: every company with its logo and name
export async function listPublicCompanies(): Promise<PublicCompanyListItem[]> {
  const companies = await readTable<CompanyFull>(COMPANY_TABLE);
  const items = await Promise.all(
    companies.map(async (c) => ({
      id: Number(c.id),
      name: c.name,
      logo: await findLogo(c),
    }))
  );
  return items.sort((a, b) => a.name.localeCompare(b.name));
}

// Public profile: only what the chief admin selected
export async function getPublicCompany(companyId: number): Promise<PublicCompany | null> {
  const [companies, locations] = await Promise.all([
    readTable<CompanyFull>(COMPANY_TABLE),
    readTable<LocationLite>(LOCATION_TABLE),
  ]);
  const company = companies.find((c) => Number(c.id) === companyId);
  if (!company) return null;

  const settings = cleanSettings(company, locations);
  const shown = new Set(settings.locationIds);

  return {
    id: Number(company.id),
    name: company.name,
    logo: await findLogo(company),
    companyPhone: company.companyPhone ?? null,
    description: company.description ?? "",
    locations: locations
      .filter((l) => shown.has(Number(l.id)))
      .map((l) => ({
        id: Number(l.id),
        title: l.title ?? "",
        displayAddress: l.displayAddress || l.address || "",
        postalCodes: l.postalCodes ?? "",
        country: l.country ?? "",
        latitude: Number(l.latitude ?? 0),
        longitude: Number(l.longitude ?? 0),
      })),
    images: settings.images,
  };
}