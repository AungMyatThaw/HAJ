// Admin accounts and job-group assignments (stored through adminRepository).

import { adminRepository } from "../domain/ports/adminRepository.js";
import type { AdminRecord } from "../domain/ports/adminRepository.js";

export type { AdminRecord };

// Name returned when the chief admin has no name and no username.
const DEFAULT_CHIEF_ADMIN_NAME = "Chief Admin";

export async function listAdmins(companyId?: number): Promise<AdminRecord[]> {
  return adminRepository.get().list(companyId);
}

export async function getAdminById(id: number): Promise<AdminRecord | null> {
  return adminRepository.get().findById(id);
}

export async function findAdminByUsernameOrEmail(value: string): Promise<AdminRecord | null> {
  const needle = value.trim().toLowerCase();
  return adminRepository.get().findByUsernameOrEmail(needle);
}

export async function adminUsernameTaken(usernameOrName: string): Promise<boolean> {
  const needle = usernameOrName.trim().toLowerCase();
  return adminRepository.get().usernameOrNameExists(needle);
}

export async function adminEmailTaken(email: string): Promise<boolean> {
  const needle = email.trim().toLowerCase();
  return adminRepository.get().emailExists(needle);
}

export interface CreateAdminInput {
  companyId: number | null;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role: "admin" | "chief";
  /** Accepted for API compatibility; the SQL admins table has no package column. */
  packageLevel?: number | null;
  assignedJobGroups?: string[];
}

export async function createAdmin(input: CreateAdminInput): Promise<AdminRecord> {
  const repo = adminRepository.get();
  const id = await repo.insert({
    companyId: input.companyId,
    name: input.name,
    username: input.username,
    email: input.email,
    passwordHash: input.passwordHash,
    role: input.role,
  });

  await repo.replaceAssignments({ adminId: id, groupNames: input.assignedJobGroups ?? [] });
  const created = await getAdminById(id);
  if (!created) throw new Error("Failed to load the newly created admin.");
  return created;
}

export async function updateAdminCompanyId({
  adminId,
  companyId,
}: {
  adminId: number;
  companyId: number | null;
}): Promise<void> {
  await adminRepository.get().updateCompanyId({ adminId, companyId });
}

export async function updateAdminPassword({
  adminId,
  passwordHash,
}: {
  adminId: number;
  passwordHash: string;
}): Promise<void> {
  await adminRepository.get().updatePassword({ adminId, passwordHash });
}

export async function updateAdminAssignedGroups({
  adminId,
  groupNames,
}: {
  adminId: number;
  groupNames: string[];
}): Promise<AdminRecord | null> {
  const repo = adminRepository.get();
  if (!(await repo.exists(adminId))) return null;
  await repo.replaceAssignments({ adminId, groupNames });
  return getAdminById(adminId);
}

export async function deleteAdminById(adminId: number): Promise<boolean> {
  return adminRepository.get().deleteById(adminId);
}

export async function listChiefAdminEmailsByCompany(companyId: number): Promise<string[]> {
  const emails = await adminRepository.get().listChiefEmailsByCompany(companyId);
  return emails.filter(Boolean);
}

export async function findChiefAdminForCompany(
  companyId: number
): Promise<{ email: string; name: string } | null> {
  const row = await adminRepository.get().findFirstContactForCompany(companyId);
  if (!row || !row.email) return null;
  return {
    email: row.email,
    name: row.name || row.username || DEFAULT_CHIEF_ADMIN_NAME,
  };
}
