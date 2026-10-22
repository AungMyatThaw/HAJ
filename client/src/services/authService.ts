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
  role?: "chief" | "admin" | string;
  assignedJobGroups?: string[];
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
  systemAdminEmail?: string;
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

export async function getAdmins(companyId?: number): Promise<AdminUser[]> {
  const url = companyId !== undefined ? `${API_BASE_URL}/admins?companyId=${companyId}` : `${API_BASE_URL}/admins`;
  const response = await fetch(url);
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

export async function requestAdminRegistration(email: string): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/request-registration`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to submit registration request.");
  }
  return data;
}

export async function checkRegistrationStatus(
  email: string
): Promise<{ success?: boolean; status: "pending" | "approved" | "rejected" }> {
  const response = await fetch(
    `${API_BASE_URL}/registration-status?email=${encodeURIComponent(email)}`
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to check registration status.");
  }
  return data;
}

export async function sendRegisterOtp(email: string): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/send-register-otp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to send verification code.");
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

export async function verifyOtp(email: string, otp: string): Promise<AuthResponse & { remainingAttempts?: number; sessionInvalidated?: boolean }> {
  const response = await fetch(`${API_BASE_URL}/verify-otp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, otp }),
  });

  const data = await response.json();
  if (!response.ok) {
    const error: any = new Error(data.message || "Invalid OTP code.");
    error.sessionInvalidated = data.sessionInvalidated;
    error.remainingAttempts = data.remainingAttempts;
    throw error;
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

// ─── Registration Session (server-side persistence for cross-browser support) ──

export interface RegisterSessionData {
  sid?: string;
  step: 1 | 2;
  email: string;
  packageLevel?: number;
  otpVerified: boolean;
  otpSuccessMsg?: string | null;
}

export async function saveRegisterSessionApi(
  data: RegisterSessionData
): Promise<{ success: boolean; sid: string }> {
  const response = await fetch(`${API_BASE_URL}/register-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || "Failed to save registration session.");
  }
  return result;
}

export async function getRegisterSessionApi(
  sid: string
): Promise<RegisterSessionData & { sid: string }> {
  const response = await fetch(`${API_BASE_URL}/register-session/${encodeURIComponent(sid)}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Session not found or expired.");
  }
  return data;
}

export async function deleteRegisterSessionApi(sid: string): Promise<void> {
  await fetch(`${API_BASE_URL}/register-session/${encodeURIComponent(sid)}`, {
    method: "DELETE",
  });
}

export async function getRegisterSessionByEmailApi(
  email: string
): Promise<RegisterSessionData & { sid: string }> {
  const response = await fetch(
    `${API_BASE_URL}/register-session-by-email?email=${encodeURIComponent(email)}`
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "No session found for this email.");
  }
  return data;
}

// ─── Job Groups & Admin User Management API ─────────────────────────────────

export async function getJobGroups(companyId?: number): Promise<string[]> {
  const url = companyId !== undefined ? `${API_BASE_URL}/job-groups?companyId=${companyId}` : `${API_BASE_URL}/job-groups`;
  const response = await fetch(url);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to fetch job groups.");
  }
  return await response.json();
}

export async function createAdminUser(payload: {
  username: string;
  password: string;
  assignedJobGroups?: string[];
  email?: string;
  name?: string;
  companyId?: number;
}): Promise<{ message: string; admin: AdminUser }> {
  const response = await fetch(`${API_BASE_URL}/admin-management/admins`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to create admin user.");
  }
  return data;
}

export async function updateAdminJobGroups(
  adminId: number,
  assignedJobGroups: string[]
): Promise<{ message: string; admin: AdminUser }> {
  const response = await fetch(`${API_BASE_URL}/admin-management/admins/${adminId}/job-groups`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ assignedJobGroups }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to update assigned job groups.");
  }
  return data;
}

export async function resetAdminPassword(
  adminId: number,
  newPassword: string
): Promise<{ success: boolean; message: string }> {
  const response = await fetch(`${API_BASE_URL}/admin-management/admins/${adminId}/password`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ newPassword }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to reset admin password.");
  }
  return data;
}

export async function deleteAdminUser(
  adminId: number
): Promise<{ success: boolean; message: string }> {
  const response = await fetch(`${API_BASE_URL}/admin-management/admins/${adminId}`, {
    method: "DELETE",
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to delete admin user.");
  }
  return data;
}

// ─── Chief Admin Client Lists ─────────────────────────────────────────────
export interface ChiefAdminClient {
  companyId: number | null;
  adminEmail: string;
  status: "active" | "pending" | "expired";
  packageStartDate: string | null;
  packageEndDate: string | null;
  packageLevel: number;
}

const SYSTEM_ADMIN_KEY = "jkt_system_admin";

export function getSystemAdmin(): { username: string; role: string; name?: string } | null {
  try {
    const raw = localStorage.getItem(SYSTEM_ADMIN_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSystemAdmin(admin: { username: string; role: string; name?: string }): void {
  localStorage.setItem(SYSTEM_ADMIN_KEY, JSON.stringify(admin));
}

export function clearSystemAdmin(): void {
  localStorage.removeItem(SYSTEM_ADMIN_KEY);
}

export async function loginSystemAdmin(
  username: string,
  password: string
): Promise<{ success: boolean; message: string; systemAdmin: { username: string; role: string; name?: string } }> {
  const response = await fetch(`${API_BASE_URL}/system-admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Invalid system admin credentials.");
  }
  return data;
}

export async function createChiefRegistration(
  email: string,
  packageLevel: number,
  isResend?: boolean
): Promise<{ success: boolean; message: string; sid: string; email: string; packageLevel: number }> {
  const response = await fetch(`${API_BASE_URL}/system-admin/create-chief-registration`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, packageLevel, isResend }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to initiate chief admin registration.");
  }
  return data;
}

export async function getChiefAdminClients(): Promise<ChiefAdminClient[]> {
  const response = await fetch(`${API_BASE_URL}/chief-admin-clients`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch chief admin clients.");
  }
  return data;
}
