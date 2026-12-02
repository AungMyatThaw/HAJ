import { definePort } from "../port.js";

export interface AdminRecord {
  id: number;
  companyId: number | null;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role: string;
  packageLevel?: number;
  assignedJobGroups: string[];
}

export interface SuperAdminUser {
  id: number;
  userName: string;
  email: string;
  passwordHash: string;
  role?: string;
}

export interface NewAdminRow {
  companyId: number | null;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role: "admin" | "chief";
}

// Raw contact row of the first (chief first) admin of a company.
export interface AdminContactRow {
  email: string;
  name: string;
  username: string;
}

// Stores admins, their job-group assignments and super admins.
// Text arguments ("needle") are already trimmed and lower-cased by the service.
export interface AdminRepository {
  list(companyId?: number): Promise<AdminRecord[]>;
  findById(id: number): Promise<AdminRecord | null>;
  findByUsernameOrEmail(needle: string): Promise<AdminRecord | null>;
  usernameOrNameExists(needle: string): Promise<boolean>;
  emailExists(needle: string): Promise<boolean>;
  exists(id: number): Promise<boolean>;
  /** Returns the new admin id. */
  insert(row: NewAdminRow): Promise<number>;
  /** Delete old assignments, then add the named job groups (unknown names are skipped). */
  replaceAssignments(input: { adminId: number; groupNames: string[] }): Promise<void>;
  updateCompanyId(input: { adminId: number; companyId: number | null }): Promise<void>;
  updatePassword(input: { adminId: number; passwordHash: string }): Promise<void>;
  /** True when a row was deleted. */
  deleteById(adminId: number): Promise<boolean>;
  listChiefEmailsByCompany(companyId: number): Promise<string[]>;
  findFirstContactForCompany(companyId: number): Promise<AdminContactRow | null>;

  listSuperAdmins(): Promise<SuperAdminUser[]>;
  updateSuperAdminPasswordHash(input: { id: number; passwordHash: string }): Promise<void>;
}

export const adminRepository = definePort<AdminRepository>("AdminRepository");
