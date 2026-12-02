import { definePort } from "../port.js";
import type { LocationRow } from "../job.js";

export interface NewLocationData {
  companyId: number;
  title: string;
  address: string;
  postalCodes: string | null;
  countryId: number | null;
  latitude: number;
  longitude: number;
}

// Stores company branch locations.
// The real one is infrastructure/mysql/locationRepository.ts.
export interface LocationRepository {
  // Finds a country by English name or by ISO code. Null when not found.
  findCountryId(input: { name: string; code: string }): Promise<number | null>;
  listAll(): Promise<LocationRow[]>;
  listByCompanyId(companyId: number): Promise<LocationRow[]>;
  findById(id: number): Promise<LocationRow | null>;
  findCompanyLocation(input: { companyId: number; locationId: number }): Promise<LocationRow | null>;
  // Returns the new location id.
  insert(data: NewLocationData): Promise<number>;
  // Returns true when a row was deleted.
  deleteCompanyLocation(input: { companyId: number; locationId: number }): Promise<boolean>;
  updateAddress(input: { companyId: number; locationId: number; address: string }): Promise<void>;
  // Jobs keep a copy of the address text. Changes the copies from oldAddress to newAddress.
  updateJobAddresses(input: { companyId: number; oldAddress: string; newAddress: string }): Promise<void>;
}

export const locationRepository = definePort<LocationRepository>("LocationRepository");
