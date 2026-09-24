const API_BASE_URL = "http://localhost:5000/api";

export interface LocationRow {
  id: number;
  companyId: number;
  title: string;
  address?: string;
  displayAddress?: string;
  postalCodes: string;
  country: string;
  latitude: number;
  longitude: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyDetail {
  id: number;
  name: string;
  prefix: string;
  logo?: string;
  companyPhone: string;
  images: string[];
  locations: LocationRow[];
}

export async function getCompanyById(companyId: number): Promise<CompanyDetail> {
  const response = await fetch(`${API_BASE_URL}/companies/${companyId}`);
  if (!response.ok) {
    throw new Error("Failed to load company profile.");
  }
  return await response.json();
}

export function isCompanyProfileComplete(company: CompanyDetail | null | undefined): boolean {
  if (!company) return false;
  const hasName = Boolean(company.name && company.name.trim());
  const hasPrefix = Boolean(company.prefix && company.prefix.trim());
  const hasPhone = Boolean(company.companyPhone && company.companyPhone.trim());
  const hasLocation =
    Array.isArray(company.locations) &&
    company.locations.length > 0 &&
    company.locations.some((l) => (l.displayAddress && l.displayAddress.trim()) || (l.address && l.address.trim()));
  return hasName && hasPrefix && hasPhone && hasLocation;
}