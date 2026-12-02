import { listLocations } from "./locationService.js";
import { InvalidInputError, NotFoundError } from "../domain/errors.js";
import type { DisplaySettings } from "../domain/company.js";
import { companyRepository } from "../domain/ports/companyRepository.js";
import {
  findLogoFromFolder,
  getCompanyRecord,
  listCompanies,
  type CompanyRecord,
} from "./companyService.js";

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

export type { DisplaySettings };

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

async function readCompanyDisplayRow(companyId: number): Promise<DisplaySettings> {
  return companyRepository.get().readDisplaySettings(companyId);
}

async function writeCompanyDisplayRow({
  companyId,
  settings,
}: {
  companyId: number;
  settings: DisplaySettings;
}): Promise<void> {
  await companyRepository.get().writeDisplaySettings({ companyId, settings });
}

// The logo lives in uploads/companies/<id>/logo/. The newest image in that folder wins;
// if there is none, the path stored on the company row is used.
async function findLogo(company: CompanyRecord): Promise<string | null> {
  const folderLogo = await findLogoFromFolder(company.id);
  if (folderLogo) return folderLogo;
  return company.logo ? company.logo : null;
}

// Keeps only addresses and images that still exist and belong to this company.
function cleanSettings({
  company,
  locations,
  raw,
}: {
  company: CompanyRecord;
  locations: LocationLite[];
  raw: DisplaySettings;
}): DisplaySettings {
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
  return cleanSettings({ company, locations, raw: displayRow });
}

// For the chief admin page: save the selection
export async function saveDisplaySettings({
  companyId,
  input,
}: {
  companyId: number;
  input: { locationIds?: unknown; images?: unknown };
}): Promise<DisplaySettings> {
  const { locationIds, images } = input;
  if (!Array.isArray(locationIds) || !Array.isArray(images)) {
    throw new InvalidInputError("locationIds and images must both be lists.");
  }

  const [company, locations] = await Promise.all([
    getCompanyRecord(companyId),
    listLocations() as Promise<LocationLite[]>,
  ]);
  if (!company) throw new NotFoundError("Company not found.");

  // Only this company's own addresses and images may be selected
  const ownIds = new Set(
    locations.filter((l) => Number(l.companyId) === companyId).map((l) => Number(l.id))
  );
  const wantedIds = Array.from(new Set(locationIds.map(Number)));
  if (wantedIds.some((id) => !Number.isInteger(id) || !ownIds.has(id))) {
    throw new InvalidInputError("One of the selected addresses does not belong to this company.");
  }

  const ownImages = new Set(company.images);
  const wantedImages = Array.from(new Set(images));
  if (wantedImages.some((img) => typeof img !== "string" || !ownImages.has(img))) {
    throw new InvalidInputError("One of the selected images does not belong to this company.");
  }

  const saved: DisplaySettings = {
    locationIds: wantedIds,
    images: wantedImages as string[],
  };
  await writeCompanyDisplayRow({ companyId, settings: saved });
  return cleanSettings({ company, locations, raw: saved });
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

  const settings = cleanSettings({ company, locations, raw: displayRow });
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
        displayAddress: l.displayAddress ?? l.address ?? "",
        postalCodes: l.postalCodes ?? "",
        country: l.country ?? "",
        latitude: Number(l.latitude ?? 0),
        longitude: Number(l.longitude ?? 0),
      })),
    images: settings.images,
  };
}
