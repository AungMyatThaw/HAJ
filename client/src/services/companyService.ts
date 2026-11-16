import defaultPackagePlans from "../data/packagePlans.json";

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
  return Boolean(company.id && Number(company.id) > 0 && company.name && company.name.trim());
}

export interface PackagePlan {
  id: number;
  packageLvl: string;
  days: number;
  description?: string;
}

export interface PlanInfo {
  hasPlan: boolean;
  packageLvl?: string;
  isActive?: boolean;
  daysLeft?: number;
  endDate?: string;
  startDate?: string;
  totalDays?: number;
}

export async function getCompanyPlan(companyId: number): Promise<PlanInfo> {
  const response = await fetch(`${API_BASE_URL}/companies/${companyId}/plan?_t=${Date.now()}`, {
    cache: "no-store",
    headers: {
      "Cache-Control": "no-cache",
      "Pragma": "no-cache",
    },
  });
  if (!response.ok) return { hasPlan: false };
  return await response.json();
}

export async function getPackagePlans(): Promise<PackagePlan[]> {
  try {
    const response = await fetch(`${API_BASE_URL}/package-plans`);
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data) && data.length > 0) return data;
    }
  } catch {
    // Fall back to local json
  }
  return defaultPackagePlans as PackagePlan[];
}