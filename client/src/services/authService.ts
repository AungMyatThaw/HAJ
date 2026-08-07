const API_BASE_URL = "http://localhost:5000/api";

export interface Company {
  id: number;
  name: string;
  phoneNumber?: string;
  logo?: string;
}

export interface AdminUser {
  id: number;
  companyId: number;
  name: string;
  username: string;
  email: string;
}

export interface RegistrationData {
  companyType: string;
  companyId?: number | null;
  companyName?: string | null;
  phoneNumber?: string | null;
  username: string;
  email: string;
  password?: string;
  confirmPassword?: string;
}

export interface AuthResponse {
  success?: boolean;
  message?: string;
  admin?: AdminUser;
  email?: string;
  username?: string;
}

export async function getCompanies(): Promise<Company[]> {
  const response = await fetch(`${API_BASE_URL}/companies`);
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.message || "Failed to fetch companies.");
  }
  return await response.json();
}

export async function updateCompanyInfo(
  companyId: number,
  data: { name?: string; phoneNumber?: string; logoUrl?: string },
  logoFile: File | null = null
): Promise<Company> {
  const formData = new FormData();
  if (data.name) formData.append("name", data.name);
  if (data.phoneNumber !== undefined) formData.append("phoneNumber", data.phoneNumber);
  if (data.logoUrl !== undefined) formData.append("logoUrl", data.logoUrl);
  if (logoFile) formData.append("companyLogo", logoFile);

  const response = await fetch(`${API_BASE_URL}/companies/${companyId}`, {
    method: "PUT",
    body: formData,
  });

  const resData = await response.json();
  if (!response.ok) {
    throw new Error(resData.message || "Failed to update company information.");
  }
  return resData;
}

export async function getAdmins(): Promise<AdminUser[]> {
  const response = await fetch(`${API_BASE_URL}/admins`);
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.message || "Failed to fetch admins.");
  }
  return await response.json();
}

export async function registerAdmin(
  registrationData: RegistrationData,
  logoFile: File | null = null
): Promise<AuthResponse> {
  const formData = new FormData();

  Object.entries(registrationData).forEach(([key, value]) => {
    if (value !== null && value !== undefined) {
      formData.append(key, String(value));
    }
  });

  if (logoFile) {
    formData.append("companyLogo", logoFile);
  }

  const response = await fetch(`${API_BASE_URL}/admins`, {
    method: "POST",
    body: formData,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to register admin.");
  }
  return data;
}

export async function loginAdmin(
  username: string,
  password: string
): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username, password }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Invalid username or password.");
  }
  return data;
}

export async function forgotPassword(email: string): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/forgot-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Email address not found.");
  }
  return data;
}

export async function resetPassword(
  email: string,
  password: string
): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/reset-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to reset password.");
  }
  return data;
}
