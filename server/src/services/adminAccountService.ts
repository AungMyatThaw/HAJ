// Use cases for the admin-management screen (normal admins of a company).
import { hashPassword } from "../domain/password.js";
import { InvalidInputError, NotFoundError } from "../domain/errors.js";
import {
  adminUsernameTaken,
  createAdmin,
  deleteAdminById,
  getAdminById,
  listAdmins,
  updateAdminAssignedGroups,
  updateAdminPassword,
} from "./adminService.js";
import type { SafeAdmin } from "./authService.js";

// Password length rule for reset on the admin-management screen.
const MIN_ADMIN_RESET_PASSWORD_LENGTH = 4;

// Company id used when createAdminAccount gets no companyId.
const DEFAULT_ADMIN_COMPANY_ID = 1;

// Email domain used when createAdminAccount gets no email.
const DEFAULT_ADMIN_EMAIL_DOMAIN = "company.com";

// Old built-in chief admin username. This account can never be deleted.
const PROTECTED_CHIEF_USERNAME = "chiefadmin";

// All admins (or the admins of one company), without passwordHash.
export async function listAdminAccounts(companyId?: number): Promise<SafeAdmin[]> {
  const admins = await listAdmins(companyId);
  return admins.map(({ passwordHash, ...rest }) => rest);
}

// Values come straight from the request body, so they are not checked yet.
export interface CreateAdminAccountRequest {
  username: string;
  password: string;
  assignedJobGroups: any;
  email: any;
  name: any;
  companyId: any;
}

// Create a normal admin account.
export async function createAdminAccount({
  username,
  password,
  assignedJobGroups,
  email,
  name,
  companyId,
}: CreateAdminAccountRequest): Promise<SafeAdmin> {
  const trimmedUsername = username.trim();
  if (await adminUsernameTaken(trimmedUsername)) {
    throw new InvalidInputError("Username is already taken.");
  }

  const newAdmin = await createAdmin({
    companyId: companyId ? parseInt(String(companyId), 10) : DEFAULT_ADMIN_COMPANY_ID,
    name: name || trimmedUsername,
    username: trimmedUsername,
    email: email || `${trimmedUsername.toLowerCase()}@${DEFAULT_ADMIN_EMAIL_DOMAIN}`,
    passwordHash: hashPassword(password),
    role: "admin",
    assignedJobGroups: Array.isArray(assignedJobGroups) ? assignedJobGroups : [],
  });

  const { passwordHash, ...safeAdmin } = newAdmin;
  return safeAdmin;
}

// Replace the job groups of an admin.
export async function setAdminJobGroups({
  adminId,
  groupNames,
}: {
  adminId: number;
  groupNames: string[];
}): Promise<SafeAdmin> {
  const updated = await updateAdminAssignedGroups({ adminId, groupNames });
  if (!updated) {
    throw new NotFoundError("Admin not found.");
  }

  const { passwordHash, ...safeAdmin } = updated;
  return safeAdmin;
}

// Set a new password for an admin. Returns the admin's username.
export async function resetAdminAccountPassword({
  adminId,
  newPassword,
}: {
  adminId: number;
  newPassword: any;
}): Promise<string> {
  if (!newPassword || String(newPassword).length < MIN_ADMIN_RESET_PASSWORD_LENGTH) {
    throw new InvalidInputError("Password must be at least 4 characters.");
  }

  const admin = await getAdminById(adminId);
  if (!admin) {
    throw new NotFoundError("Admin not found.");
  }

  await updateAdminPassword({ adminId, passwordHash: hashPassword(String(newPassword)) });
  return admin.username;
}

// Delete a normal admin. A chief admin, or an admin that still has
// job groups, can not be deleted. Returns the deleted admin's username.
export async function deleteAdminAccount(adminId: number): Promise<string> {
  const targetAdmin = await getAdminById(adminId);
  if (!targetAdmin) {
    throw new NotFoundError("Admin not found.");
  }

  if (targetAdmin.role === "chief" || targetAdmin.username?.toLowerCase() === PROTECTED_CHIEF_USERNAME) {
    throw new InvalidInputError("Cannot delete Chief Admin account.");
  }

  if (targetAdmin.assignedJobGroups && targetAdmin.assignedJobGroups.length > 0) {
    throw new InvalidInputError(
      "Cannot delete admin account with assigned job groups. Please unassign all job groups first."
    );
  }

  await deleteAdminById(adminId);
  return targetAdmin.username;
}
