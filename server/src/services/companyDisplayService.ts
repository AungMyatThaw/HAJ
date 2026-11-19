import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import type { RowDataPacket } from "mysql2";
import { pool } from "../utils/db.js";
import { listLocations } from "./locationService.js";
import { ServiceError } from "./PlanService.js";
import {
  getCompanyRecord,
  listCompanies,
  type CompanyRecord,
} from "./companyService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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

// The only JSON columns in the schema. mysql2 parses JSON columns into JS
// values automatically, but handle raw strings too so this also works with
// drivers/types that return the stored text as-is.
interface CompanyDisplayDbRow extends RowDataPacket {
  displayLocationIds: unknown;
  displayImages: unknown;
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

function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function readCompanyDisplayRow(companyId: number): Promise<DisplaySettings> {
  const [rows] = await pool.query<CompanyDisplayDbRow[]>(
    "SELECT displayLocationIds, displayImages FROM companies WHERE id = ? LIMIT 1",
    [companyId]
  );
  const row = rows[0];
  if (!row) return { locationIds: [], images: [] };

  return {
    locationIds: parseJsonArray(row.displayLocationIds).map(Number).filter(Number.isInteger),
    images: parseJsonArray(row.displayImages).map(String),
  };
}

async function writeCompanyDisplayRow(
  companyId: number,
  settings: DisplaySettings
): Promise<void> {
  // Pass strings explicitly so mysql2 does not expand the arrays as value lists.
  await pool.query(
    "UPDATE companies SET displayLocationIds = ?, displayImages = ? WHERE id = ?",
    [JSON.stringify(settings.locationIds), JSON.stringify(settings.images), companyId]
  );
}

// The logo lives in uploads/companies/<id>/logo/. The newest image in that folder wins;
// if there is none, the path stored on the company row is used.
async function findLogo(company: CompanyRecord): Promise<string | null> {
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
function cleanSettings(
  company: CompanyRecord,
  locations: LocationLite[],
  raw: DisplaySettings
): DisplaySettings {
  const ownIds = locations
    .filter((l) => Number(l.companyId) === Number(company.id))
    .map((l) => Number(l.id));
  const wantedIds = new Set(raw.locationIds.map(Number));
  const wantedImages = new Set(raw.images);

  return {
    locationIds: ownIds.filter((id) => wantedIds.has(id)),
    images: company.images.filter((img) => wantedImages.has(img)),
  };
}

// For the chief admin page: what is selected right now
export async function getDisplaySettings(companyId: number): Promise<DisplaySettings | null> {
  const [company, locations, displayRow] = await Promise.all([
    getCompanyRecord(companyId),
    listLocations() as Promise<LocationLite[]>,
    readCompanyDisplayRow(companyId),
  ]);
  if (!company) return null;
  return cleanSettings(company, locations, displayRow);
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

  const [company, locations] = await Promise.all([
    getCompanyRecord(companyId),
    listLocations() as Promise<LocationLite[]>,
  ]);
  if (!company) throw new ServiceError(404, "Company not found.");

  // Only this company's own addresses and images may be selected
  const ownIds = new Set(
    locations.filter((l) => Number(l.companyId) === companyId).map((l) => Number(l.id))
  );
  const wantedIds = Array.from(new Set(locationIds.map(Number)));
  if (wantedIds.some((id) => !Number.isInteger(id) || !ownIds.has(id))) {
    throw new ServiceError(400, "One of the selected addresses does not belong to this company.");
  }

  const ownImages = new Set(company.images);
  const wantedImages = Array.from(new Set(images));
  if (wantedImages.some((img) => typeof img !== "string" || !ownImages.has(img))) {
    throw new ServiceError(400, "One of the selected images does not belong to this company.");
  }

  const saved: DisplaySettings = {
    locationIds: wantedIds,
    images: wantedImages as string[],
  };
  await writeCompanyDisplayRow(companyId, saved);
  return cleanSettings(company, locations, saved);
}

// Public list: every company with its logo and name
export async function listPublicCompanies(): Promise<PublicCompanyListItem[]> {
  const companies = await listCompanies();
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
  const [company, locations, displayRow] = await Promise.all([
    getCompanyRecord(companyId),
    listLocations() as Promise<LocationLite[]>,
    readCompanyDisplayRow(companyId),
  ]);
  if (!company) return null;

  const settings = cleanSettings(company, locations, displayRow);
  const shown = new Set(settings.locationIds);

  return {
    id: Number(company.id),
    name: company.name,
    logo: await findLogo(company),
    companyPhone: company.companyPhone ?? null,
    description: company.description,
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
