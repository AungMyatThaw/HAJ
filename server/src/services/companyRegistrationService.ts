// Use cases for a new company: chief admin invitation, chief admin
// registration, company create / update, and the chief admin client list.
import { mailer } from "../domain/ports/mailer.js";
import { logoStorage, type UploadedLogoFile } from "../domain/ports/logoStorage.js";
import { hashPassword } from "../domain/password.js";
import { DEFAULT_PACKAGE_DAYS, EMAIL_REGEX, MIN_PASSWORD_LENGTH } from "../domain/auth.js";
import { ForbiddenError, InvalidInputError, NotFoundError } from "../domain/errors.js";
import { mapDaysToPackageLvl, upsertCompanyPlan } from "./PlanService.js";
import { listCompanyPlans } from "./superService.js";
import {
  createCompanyRecord,
  getCompanyRecord,
  listCompanies,
  removeNewCompanyRecord,
  updateCompanyCore,
  type CompanyRecord,
} from "./companyService.js";
import { createLocation } from "./locationService.js";
import {
  adminEmailTaken,
  adminUsernameTaken,
  createAdmin,
  getAdminById,
  updateAdminCompanyId,
} from "./adminService.js";
import { deleteOtpsByEmail, hasUsedOtp, replaceOtpsForEmail } from "./otpService.js";
import {
  findRegisterSessionByEmail,
  findVerifiedRegisterSession,
  keepRegisterSessionsUntilCompanyCreated,
  listActiveRegisterSessions,
  removeRegisterSession,
  removeRegisterSessionsByEmail,
  startChiefRegisterSession,
} from "./registerSessionService.js";
import { generateOtp, type SafeAdmin } from "./authService.js";

// Package name shown when a company plan has no packageLvl.
const DEFAULT_PACKAGE_LVL = "plan1";

// Milliseconds in one day (24h x 60m x 60s x 1000ms).
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Company prefix length rules (characters).
const COMPANY_PREFIX_MIN_LENGTH = 2;
const COMPANY_PREFIX_MAX_LENGTH = 5;

// Gmail username length rules (the part before "@").
const GMAIL_USERNAME_MIN_LENGTH = 6;
const GMAIL_USERNAME_MAX_LENGTH = 30;

// Public URL of a company logo file.
function getLogoPathFromFile({
  file,
  companyId,
}: {
  file?: UploadedLogoFile;
  companyId?: string;
} = {}): string | undefined {
  return file && companyId
    ? `/uploads/companies/${companyId}/logo/${file.filename}`
    : undefined;
}

// On POST /companies there is no company id yet, so multer saves the logo in
// companies/unknown/logo/. Move it into the new company's own logo folder and
// return its public URL.
async function moveNewLogoToCompanyFolder({
  file,
  companyId,
}: {
  file: UploadedLogoFile;
  companyId: number;
}): Promise<string> {
  await logoStorage.get().moveNewLogoToCompanyFolder({ file, companyId });
  return getLogoPathFromFile({ file, companyId: String(companyId) }) as string;
}

// Create the first plan of a new company. The package (days) chosen at
// invitation time is kept in the chief's register session (see registerChiefAdmin).
async function activateFirstPlan({
  companyId,
  chiefEmail,
}: {
  companyId: number;
  chiefEmail: string | null | undefined;
}): Promise<void> {
  const adminEmail = (chiefEmail || "").trim().toLowerCase();
  if (!adminEmail) return;

  const session = await findRegisterSessionByEmail(adminEmail);
  const days = session?.packageLevel ? Number(session.packageLevel) : DEFAULT_PACKAGE_DAYS;
  const packageLvl = await mapDaysToPackageLvl(days);
  const now = new Date();
  const endDate = new Date(now.getTime() + days * MS_PER_DAY);

  await upsertCompanyPlan({
    companyId,
    startDate: now.toISOString(),
    endDate: endDate.toISOString(),
    packageLvl,
    isActive: true,
  });
  console.log(
    `✅ [plans] Activated company plan for companyId=${companyId} (${adminEmail}): ${packageLvl}, ${days} days`
  );
}

// Values come straight from the request body, so they are not checked yet.
export interface CreateCompanyRequest {
  name: any;
  prefix: any;
  companyPhone: any;
  locations: any;
  adminId: any;
  logoFile?: UploadedLogoFile;
}

// Create a company with its logo, locations, chief admin link and first plan.
// If a step after the company insert fails, the new company is removed again.
export async function createCompanyWithSetup({
  name,
  prefix,
  companyPhone,
  locations: reqLocations,
  adminId,
  logoFile,
}: CreateCompanyRequest): Promise<CompanyRecord> {
  if (!name || !String(name).trim()) {
    throw new InvalidInputError("Company name is required.");
  }
  if (!companyPhone || !String(companyPhone).trim()) {
    throw new InvalidInputError("Company phone number is required.");
  }

  const trimmedPrefix = String(prefix || "").trim();
  if (!trimmedPrefix) {
    throw new InvalidInputError("Company prefix is required.");
  }
  if (
    trimmedPrefix.length < COMPANY_PREFIX_MIN_LENGTH ||
    trimmedPrefix.length > COMPANY_PREFIX_MAX_LENGTH
  ) {
    throw new InvalidInputError("Company prefix must be 2-5 characters.");
  }

  const trimmedName = String(name).trim();
  const companies = await listCompanies();

  if (companies.some((c) => c.name && c.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
    throw new InvalidInputError("Company name already exists.");
  }
  if (
    companies.some(
      (c) => c.prefix && String(c.prefix).trim().toLowerCase() === trimmedPrefix.toLowerCase()
    )
  ) {
    throw new InvalidInputError("Company prefix already exists.");
  }

  // adminId comes from the request body, so check it before anything is saved:
  // only a chief admin that has no company yet can be linked. Otherwise anyone
  // could move another company's admin into a new company.
  const admin = adminId ? await getAdminById(parseInt(String(adminId), 10)) : null;
  if (admin && (admin.role !== "chief" || admin.companyId)) {
    throw new ForbiddenError("This admin can not be linked to a new company.");
  }

  // Read the locations BEFORE anything is saved, so bad input can not leave
  // a half-created company behind.
  let parsedLocations: any[] = [];
  if (reqLocations) {
    try {
      parsedLocations = typeof reqLocations === "string" ? JSON.parse(reqLocations) : reqLocations;
    } catch {
      throw new InvalidInputError("Company locations are not valid JSON.");
    }
    if (!Array.isArray(parsedLocations)) parsedLocations = [];
  }

  const newCompany = await createCompanyRecord({
    name: trimmedName,
    prefix: trimmedPrefix,
    companyPhone: String(companyPhone).trim(),
  });
  const newId = newCompany.id;

  // If any later step fails, remove what was created, so the user can simply
  // try again (otherwise the retry fails with "Company name already exists").
  try {
    if (logoFile) {
      const logo = await moveNewLogoToCompanyFolder({ file: logoFile, companyId: newId });
      await updateCompanyCore({ id: newId, data: { logo } });
    }

    for (let i = 0; i < parsedLocations.length; i++) {
      const loc = parsedLocations[i];
      await createLocation({
        companyId: newId,
        title: loc.title || `Branch ${i + 1}`,
        displayAddress: String(loc.displayAddress || loc.address || loc.title || `Branch ${i + 1}`),
        address: loc.address || undefined,
        postalCodes: loc.postalCodes || undefined,
        country: loc.country || undefined,
        latitude: Number(loc.latitude) || 0,
        longitude: Number(loc.longitude) || 0,
      });
    }

    if (admin) {
      await updateAdminCompanyId({ adminId: admin.id, companyId: newId });
      await activateFirstPlan({ companyId: newId, chiefEmail: admin.email });
    }
  } catch (stepErr) {
    console.error("createCompany failed, removing the new company:", stepErr);
    try {
      // Unlink the admin first: deleting the company would CASCADE-delete it.
      if (admin) await updateAdminCompanyId({ adminId: admin.id, companyId: null });
      await removeNewCompanyRecord(newId);
    } catch (cleanupErr) {
      console.error(`Failed to remove half-created company id=${newId}:`, cleanupErr);
    }
    throw stepErr;
  }

  // Consume the invitation only after everything succeeded, so the invitation
  // link can not be reused now that the company/plan exist.
  const adminEmail = (admin?.email || "").trim().toLowerCase();
  if (adminEmail) await removeRegisterSessionsByEmail(adminEmail);

  return (await getCompanyRecord(newId)) ?? newCompany;
}

// Values come straight from the request body, so they are not checked yet.
export interface UpdateCompanyRequest {
  id: string;
  name: any;
  companyPhone: any;
  logoUrl: any;
  logoFile?: UploadedLogoFile;
}

// Update name, phone and logo of a company. Returns the saved company.
export async function updateCompanyBasics({
  id,
  name,
  companyPhone,
  logoUrl,
  logoFile,
}: UpdateCompanyRequest): Promise<CompanyRecord | null> {
  const companyId = parseInt(id, 10);

  const existing = await getCompanyRecord(companyId);
  if (!existing) {
    throw new NotFoundError("Company not found.");
  }

  let logo: string | null | undefined = existing.logo ?? null;
  if (logoFile) {
    // multer saved the file in companies/<id>/logo/, so pass the id.
    logo = getLogoPathFromFile({ file: logoFile, companyId: String(companyId) }) ?? existing.logo ?? null;
  } else if (logoUrl !== undefined && logoUrl !== "") {
    logo = String(logoUrl);
  }

  await updateCompanyCore({
    id: companyId,
    data: {
      name: name ? String(name) : existing.name,
      companyPhone:
        companyPhone !== undefined ? String(companyPhone) : existing.companyPhone ?? null,
      logo: logo === undefined ? undefined : logo,
    },
  });

  return getCompanyRecord(companyId);
}

// Values come straight from the request body, so they are not checked yet.
export interface RegisterChiefAdminRequest {
  username: any;
  email: any;
  password: any;
  confirmPassword: any;
}

// Register a chief admin. The email must have passed OTP verification.
export async function registerChiefAdmin({
  username,
  email,
  password,
  confirmPassword,
}: RegisterChiefAdminRequest): Promise<SafeAdmin> {
  if (!username || !email || !password || !confirmPassword) {
    throw new InvalidInputError("All admin fields are required.");
  }

  if (!EMAIL_REGEX.test(String(email).trim())) {
    throw new InvalidInputError("Invalid email address format.");
  }
  if (String(password).length < MIN_PASSWORD_LENGTH) {
    throw new InvalidInputError("Password must be at least 8 characters long.");
  }
  if (password !== confirmPassword) {
    throw new InvalidInputError("Passwords do not match.");
  }

  const cleanUsername = String(username).trim();
  const cleanEmail = String(email).trim().toLowerCase();

  if (await adminUsernameTaken(cleanUsername)) {
    throw new InvalidInputError(
      "Username or Admin name is already taken. Please choose a different username."
    );
  }
  if (await adminEmailTaken(cleanEmail)) {
    throw new InvalidInputError(
      "Email address is already registered under an existing admin account. Please log in or use a different email."
    );
  }

  const [verifiedOtp, verifiedSession] = await Promise.all([
    hasUsedOtp(cleanEmail),
    findVerifiedRegisterSession(cleanEmail),
  ]);

  if (!verifiedOtp && !verifiedSession?.otpVerified) {
    throw new ForbiddenError(
      "Unauthorized registration: Email address has not completed OTP verification. Please restart from Step 1."
    );
  }

  const sessionLevel = verifiedSession?.packageLevel;
  const newAdmin = await createAdmin({
    companyId: null,
    name: cleanUsername,
    username: cleanUsername,
    email: String(email).trim(),
    passwordHash: hashPassword(String(password)),
    role: "chief",
    packageLevel: sessionLevel ? Number(sessionLevel) : DEFAULT_PACKAGE_DAYS,
    assignedJobGroups: [],
  });

  // Keep the registration session alive: it still holds the selected package
  // level (packageLvl) and is consumed only after the company is created,
  // where the plans row is generated. Its normal 48h limit is extended, so the
  // package is not lost when the company is created later. Discard only the
  // one-time OTP here.
  await keepRegisterSessionsUntilCompanyCreated(cleanEmail);
  await deleteOtpsByEmail(cleanEmail);

  const { passwordHash, ...safeAdmin } = newAdmin;
  return safeAdmin;
}

// Gmail usernames have extra rules. Returns the problem, or null when OK.
function checkGmailUsername(username: string): string | null {
  if (username.length < GMAIL_USERNAME_MIN_LENGTH || username.length > GMAIL_USERNAME_MAX_LENGTH) {
    return `Gmail username must be between 6 and 30 characters long (currently ${username.length}).`;
  }
  if (!/^[a-zA-Z0-9.]+$/.test(username)) {
    return "Gmail username can only contain letters (a-z), numbers (0-9), and periods (.).";
  }
  if (username.startsWith(".") || username.endsWith(".")) {
    return "Gmail username cannot begin or end with a period (.).";
  }
  if (username.includes("..")) {
    return "Gmail username cannot contain consecutive periods (..).";
  }
  return null;
}

export type ChiefInvitationResult =
  | { ok: false; message: string } // rejected (bad email, already used, email failed)
  | { ok: true; sid: string; email: string; packageLevel: number };

// Invite a chief admin: make an OTP and a register session, then email them.
// If the email fails, the session and OTP are removed again.
export async function inviteChiefAdmin({
  email,
  packageLevel,
  isResend,
}: {
  email: any;
  packageLevel: any;
  isResend: boolean;
}): Promise<ChiefInvitationResult> {
  if (!email || !String(email).trim()) {
    return { ok: false, message: "Email address is required." };
  }

  const trimmedEmail = String(email).trim();
  const parts = trimmedEmail.split("@");
  if (parts.length !== 2) {
    return { ok: false, message: "Please enter a valid email address format." };
  }

  const [username, domain] = parts;
  const lowerDomain = domain.toLowerCase();

  if (!EMAIL_REGEX.test(trimmedEmail)) {
    return { ok: false, message: "Please enter a valid email address." };
  }

  const isGmail = lowerDomain === "gmail.com" || lowerDomain === "googlemail.com";
  if (isGmail) {
    const gmailProblem = checkGmailUsername(username);
    if (gmailProblem) return { ok: false, message: gmailProblem };
  }

  const searchStr = trimmedEmail.toLowerCase();
  if (await adminEmailTaken(searchStr)) {
    return { ok: false, message: "Email is already registered under an existing admin account." };
  }

  const level = Number(packageLevel) || DEFAULT_PACKAGE_DAYS;
  const otp = generateOtp();
  await replaceOtpsForEmail({
    email: trimmedEmail,
    data: { otp, attempts: 0, used: false, createdAt: Date.now() },
  });

  const registrationSid = await startChiefRegisterSession({
    email: searchStr,
    packageLevel: level,
  });

  try {
    await mailer.get().sendOtpEmail({
      toEmail: trimmedEmail,
      otp,
      sid: registrationSid,
      packageLvl: level,
      isResend,
    });
  } catch (emailErr: any) {
    console.warn("⚠️ SMTP email delivery failed:", emailErr.message);
    try {
      await Promise.all([removeRegisterSession(registrationSid), deleteOtpsByEmail(searchStr)]);
    } catch (cleanupErr: any) {
      console.error("Failed to clean up session/OTP after email failure:", cleanupErr);
    }
    return {
      ok: false,
      message:
        emailErr.message ||
        "Failed to deliver invitation email. Please check if the email address is correct.",
    };
  }

  return { ok: true, sid: registrationSid, email: trimmedEmail, packageLevel: level };
}

// Chief admin clients for the system admin screen:
// pending invitations first, then registered companies.
export async function listChiefAdminClients() {
  const [companyPlans, sessions] = await Promise.all([
    listCompanyPlans(),
    listActiveRegisterSessions(),
  ]);

  const registeredClients = companyPlans.map((row) => ({
    companyId: row.companyId,
    companyName: row.companyName,
    adminEmail: row.chiefAdminEmail || "—",
    status:
      row.status === "Active" ? "active" : row.status === "Expired" ? "expired" : "inactive",
    packageStartDate: row.startDate ? row.startDate.split("T")[0] : null,
    packageEndDate: row.endDate ? row.endDate.split("T")[0] : null,
    packageLevel: row.packageLvl || DEFAULT_PACKAGE_LVL,
    remainingDays: row.remainingDays,
    isActive: row.isActive,
  }));

  const pendingSessions = sessions
    .filter(
      (s) =>
        s.packageLevel &&
        !registeredClients.some((c) => c.adminEmail.toLowerCase() === s.email.toLowerCase())
    )
    .map((s) => ({
      companyId: null,
      companyName: "Pending Setup",
      adminEmail: s.email,
      status: "pending",
      packageStartDate: null,
      packageEndDate: null,
      packageLevel: `${s.packageLevel} Days`,
      remainingDays: s.packageLevel,
      isActive: false,
    }));

  return [...pendingSessions, ...registeredClients];
}
