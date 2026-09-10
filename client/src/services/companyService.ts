const API_BASE_URL = "http://localhost:5000/api";

export interface LocationRow {
  id: number;
  companyId: number;
  title: string;
  address: string;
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
  logo: string;
  companyPhone?: string;
  phoneNumber?: string;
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

export function isCompanyProfileComplete(company: CompanyDetail): boolean {
  return Array.isArray(company.locations) && company.locations.length > 0;
}