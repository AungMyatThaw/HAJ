// Company branch locations (stored through the location repository).

import type { LocationRow } from "../domain/job.js";
import { locationRepository } from "../domain/ports/locationRepository.js";

// Incoming country text may use a localized alias. Keys are lower-cased so the
// lookup is case-insensitive (notably "Guinée"/"guinée").
const COUNTRY_ALIASES: Record<string, string> = {
  "မြန်မာ": "Myanmar",
  "日本": "Japan",
  "guinée": "Guinea",
};

// ISO alpha-2 country codes have this many letters.
const COUNTRY_CODE_LENGTH = 2;

/**
 * Resolve incoming country text (localized alias, English name or ISO alpha-2
 * code) to a countries.id. Unknown or empty values are stored as NULL.
 */
export async function resolveCountryIdByName(
  country: string | null | undefined
): Promise<number | null> {
  const raw = typeof country === "string" ? country.trim() : "";
  if (!raw) return null;

  const name = COUNTRY_ALIASES[raw.toLowerCase()] ?? raw;
  const code = name.length === COUNTRY_CODE_LENGTH ? name.toUpperCase() : "";

  return locationRepository.get().findCountryId({ name, code });
}

export async function listLocations(): Promise<LocationRow[]> {
  return locationRepository.get().listAll();
}

export async function listLocationsByCompanyId(companyId: number): Promise<LocationRow[]> {
  return locationRepository.get().listByCompanyId(companyId);
}

export async function getLocationById(id: number): Promise<LocationRow | null> {
  return locationRepository.get().findById(id);
}

export interface CreateLocationInput {
  companyId: number;
  title: string;
  displayAddress: string;
  address?: string;
  postalCodes?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
}

export async function createLocation(input: CreateLocationInput): Promise<LocationRow> {
  const incomingDisplayAddress =
    typeof input.displayAddress === "string" ? input.displayAddress.trim() : "";
  // Accept either API name; displayAddress wins when both are supplied.
  const addressText =
    incomingDisplayAddress ||
    (typeof input.address === "string" ? input.address.trim() : "");
  const countryId = await resolveCountryIdByName(input.country);

  const newId = await locationRepository.get().insert({
    companyId: input.companyId,
    title: input.title ?? "",
    address: addressText,
    postalCodes: input.postalCodes ?? null,
    countryId,
    latitude: input.latitude ?? 0,
    longitude: input.longitude ?? 0,
  });
  const created = await getLocationById(newId);
  if (!created) throw new Error("Failed to load the newly created location.");
  return created;
}

export async function deleteLocationById({
  companyId,
  locationId,
}: {
  companyId: number;
  locationId: number;
}): Promise<boolean> {
  return locationRepository.get().deleteCompanyLocation({ companyId, locationId });
}

export async function updateLocationAddress({
  companyId,
  locationId,
  displayAddress,
}: {
  companyId: number;
  locationId: number;
  displayAddress: string;
}): Promise<LocationRow | null> {
  const repo = locationRepository.get();
  const current = await repo.findCompanyLocation({ companyId, locationId });
  if (!current) return null;

  const oldAddress = current.displayAddress;

  await repo.updateAddress({ companyId, locationId, address: displayAddress });

  // Jobs store a copy of the branch address; keep them in sync.
  await repo.updateJobAddresses({ companyId, oldAddress, newAddress: displayAddress });

  return getLocationById(locationId);
}
