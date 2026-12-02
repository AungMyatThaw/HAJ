// Super admin accounts (used by /system-admin/login).

import { adminRepository } from "../domain/ports/adminRepository.js";
import type { SuperAdminUser } from "../domain/ports/adminRepository.js";

export type { SuperAdminUser };

export async function listSuperAdmins(): Promise<SuperAdminUser[]> {
  return adminRepository.get().listSuperAdmins();
}

export async function updateSuperAdminPasswordHash({
  id,
  passwordHash,
}: {
  id: number;
  passwordHash: string;
}): Promise<void> {
  await adminRepository.get().updateSuperAdminPasswordHash({ id, passwordHash });
}
