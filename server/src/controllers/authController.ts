import type { Request, Response } from "express";
import { handleError } from "../utils/errorResponse.js";
import { sendOtpEmail, sendPasswordResetOtpEmail } from "../utils/emailService.js";
import { getPlanForCompany, mapDaysToPackageLvl, upsertCompanyPlan } from "../services/PlanService.js";
import { getPlanStatus, getBlockedMessage } from "../utils/planStatus.js";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { companyImagesBaseDir } from "../middleware/uploadMiddleware.js";
import { checkLoginPassword, hashPassword } from "../utils/passwordHash.js";
import { listCompanyPlans } from "../services/superService.js";
import { getJobGroupNames } from "../services/jobGroupService.js";
import {
  createCompanyRecord,
  getCompanyRecord,
  listCompanies,
  removeNewCompanyRecord,
  updateCompanyCore,
} from "../services/companyService.js";
import { createLocation } from "../services/locationService.js";
import {
  adminEmailTaken,
  adminUsernameTaken,
  createAdmin,
  deleteAdminById,
  findAdminByUsernameOrEmail,
  getAdminById,
  listAdmins,
  updateAdminAssignedGroups,
  updateAdminCompanyId,
  updateAdminPassword,
} from "../services/adminService.js";
import {
  deleteOtpsByEmail,
  findActiveOtp,
  hasUsedOtp,
  markOtpUsed,
  replaceOtpsForEmail,
  useOtpAttempt,
} from "../services/otpService.js";
import {
  findRegisterSessionByEmail,
  findRegisterSessionBySid,
  findVerifiedRegisterSession,
  keepRegisterSessionsUntilCompanyCreated,
  listActiveRegisterSessions,
  markEmailVerified,
  removeRegisterSession,
  removeRegisterSessionsByEmail,
  startChiefRegisterSession,
  upsertRegisterSession,
} from "../services/registerSessionService.js";
import {
  listSuperAdmins,
  updateSuperAdminPasswordHash,
} from "../services/superAdminService.js";

// Simple email format check: "something@something.something".
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// OTP is a 6-digit number: from OTP_MIN_VALUE to OTP_MIN_VALUE + OTP_VALUE_RANGE - 1 (100000-999999).
const OTP_MIN_VALUE = 100000;
const OTP_VALUE_RANGE = 900000;

// How many wrong OTP tries are allowed before the OTP and register session are removed.
const MAX_OTP_ATTEMPTS = 3;

// Register step that needs OTP. A session without OTP verified can not go past this step.
const MAX_STEP_WITHOUT_OTP = 3;

// Package length (days) used when no package level is given.
const DEFAULT_PACKAGE_DAYS = 30;

// Package name shown when a company plan has no packageLvl.
const DEFAULT_PACKAGE_LVL = "plan1";

// Milliseconds in one day (24h x 60m x 60s x 1000ms).
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Password length rules.
const MIN_PASSWORD_LENGTH = 8; // register / reset by email
const MIN_ADMIN_RESET_PASSWORD_LENGTH = 4; // reset by admin-management screen

// Company prefix length rules (characters).
const COMPANY_PREFIX_MIN_LENGTH = 2;
const COMPANY_PREFIX_MAX_LENGTH = 5;

// Gmail username length rules (the part before "@").
const GMAIL_USERNAME_MIN_LENGTH = 6;
const GMAIL_USERNAME_MAX_LENGTH = 30;

// Company id used when createAdminAccount gets no companyId.
const DEFAULT_ADMIN_COMPANY_ID = 1;

// Email domain used when createAdminAccount gets no email.
const DEFAULT_ADMIN_EMAIL_DOMAIN = "company.com";

// Old built-in chief admin username. This account can never be deleted.
const PROTECTED_CHIEF_USERNAME = "chiefadmin";

function getLogoPathFromFile(
  file?: Express.Multer.File,
  companyId?: string
): string | undefined {
  return file && companyId
    ? `/uploads/companies/${companyId}/logo/${file.filename}`
    : undefined;
}

// On POST /companies there is no company id yet, so multer saves the logo in
// companies/unknown/logo/. Move it into the new company's own logo folder and
// return its public URL.
async function moveNewLogoToCompanyFolder(file: Express.Multer.File, companyId: number): Promise<string> {
  const logoDir = path.join(companyImagesBaseDir, String(companyId), "logo");
  await fs.mkdir(logoDir, { recursive: true });
  await fs.rename(file.path, path.join(logoDir, file.filename));
  return getLogoPathFromFile(file, String(companyId)) as string;
}

// Create the first plan of a new company. The package (days) chosen at
// invitation time is kept in the chief's register session (see registerAdmin).
async function activateFirstPlan(companyId: number, chiefEmail: string | null | undefined): Promise<void> {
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

// crypto.randomInt is safe for secrets; Math.random can be guessed.
function generateOtp(): string {
  return crypto.randomInt(OTP_MIN_VALUE, OTP_MIN_VALUE + OTP_VALUE_RANGE).toString();
}

// Find the admin whose email is exactly this email (lowercase, trimmed).
// findAdminByUsernameOrEmail can also match a username, so we check the email again.
async function findAdminByExactEmail(searchStr: string) {
  const admin = await findAdminByUsernameOrEmail(searchStr);
  if (!admin || (admin.email?.toLowerCase().trim() || "") !== searchStr) {
    return null;
  }
  return admin;
}

// Too many wrong OTP tries: remove the OTP and the register session, then answer 403.
async function rejectTooManyOtpAttempts(res: Response, searchStr: string): Promise<Response> {
  await Promise.all([deleteOtpsByEmail(searchStr), removeRegisterSessionsByEmail(searchStr)]);
  return res.status(403).json({
    message:
      "Too many incorrect OTP attempts (maximum 3 reached). For security reasons, this registration link has been invalidated. Please restart from Step 1.",
    sessionInvalidated: true,
  });
}

// POST /register-session
export async function saveRegisterSession(req: Request, res: Response): Promise<void | Response> {
  try {
    // otpVerified / packageLevel in the body are ignored on purpose: the client
    // must not decide them. The server sets them in verifyOtp / the invitation.
    const { sid, step, email } = req.body;
    if (!email || !step) {
      return res.status(400).json({ message: "email and step are required." });
    }

    const sessionId = await upsertRegisterSession({
      sid: sid ? String(sid) : undefined,
      step: Number(step),
      email: String(email).trim(),
    });

    res.json({ success: true, sid: sessionId });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// GET /register-session/:sid
export async function getRegisterSession(req: Request, res: Response): Promise<void | Response> {
  try {
    const { sid } = req.params;
    const session = await findRegisterSessionBySid(String(sid));

    if (!session) {
      return res
        .status(404)
        .json({ message: "Session not found or expired. Please start from Step 1." });
    }

    const safeStep =
      !session.otpVerified && session.step > MAX_STEP_WITHOUT_OTP ? MAX_STEP_WITHOUT_OTP : session.step;
    res.json({ ...session, step: safeStep });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// DELETE /register-session/:sid
export async function deleteRegisterSession(req: Request, res: Response): Promise<void | Response> {
  try {
    const { sid } = req.params;
    await removeRegisterSession(String(sid));
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// GET /companies
export async function getCompanies(_req: Request, res: Response): Promise<void | Response> {
  try {
    res.json(await listCompanies());
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /companies
export async function createCompany(req: Request, res: Response): Promise<void | Response> {
  try {
    const { name, prefix, companyPhone, locations: reqLocations, adminId } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: "Company name is required." });
    }
    if (!companyPhone || !String(companyPhone).trim()) {
      return res.status(400).json({ message: "Company phone number is required." });
    }

    const trimmedPrefix = String(prefix || "").trim();
    if (!trimmedPrefix) {
      return res.status(400).json({ message: "Company prefix is required." });
    }
    if (
      trimmedPrefix.length < COMPANY_PREFIX_MIN_LENGTH ||
      trimmedPrefix.length > COMPANY_PREFIX_MAX_LENGTH
    ) {
      return res.status(400).json({ message: "Company prefix must be 2-5 characters." });
    }

    const trimmedName = String(name).trim();
    const companies = await listCompanies();

    if (companies.some((c) => c.name && c.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
      return res.status(400).json({ message: "Company name already exists." });
    }
    if (
      companies.some(
        (c) => c.prefix && String(c.prefix).trim().toLowerCase() === trimmedPrefix.toLowerCase()
      )
    ) {
      return res.status(400).json({ message: "Company prefix already exists." });
    }

    // adminId comes from the request body, so check it before anything is saved:
    // only a chief admin that has no company yet can be linked. Otherwise anyone
    // could move another company's admin into a new company.
    const admin = adminId ? await getAdminById(parseInt(String(adminId), 10)) : null;
    if (admin && (admin.role !== "chief" || admin.companyId)) {
      return res.status(403).json({ message: "This admin can not be linked to a new company." });
    }

    // Read the locations BEFORE anything is saved, so bad input can not leave
    // a half-created company behind.
    let parsedLocations: any[] = [];
    if (reqLocations) {
      try {
        parsedLocations = typeof reqLocations === "string" ? JSON.parse(reqLocations) : reqLocations;
      } catch {
        return res.status(400).json({ message: "Company locations are not valid JSON." });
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
      if (req.file) {
        const logo = await moveNewLogoToCompanyFolder(req.file, newId);
        await updateCompanyCore(newId, { logo });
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
        await updateAdminCompanyId(admin.id, newId);
        await activateFirstPlan(newId, admin.email);
      }
    } catch (stepErr) {
      console.error("createCompany failed, removing the new company:", stepErr);
      try {
        // Unlink the admin first: deleting the company would CASCADE-delete it.
        if (admin) await updateAdminCompanyId(admin.id, null);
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

    res.status(201).json((await getCompanyRecord(newId)) ?? newCompany);
  } catch (error) {
    return handleError(res, error);
  }
}

// PUT /companies/:id
export async function updateCompany(req: Request, res: Response): Promise<void | Response> {
  try {
    const { id } = req.params;
    const { name, companyPhone, logoUrl } = req.body;
    const companyId = parseInt(String(id), 10);

    const existing = await getCompanyRecord(companyId);
    if (!existing) {
      return res.status(404).json({ message: "Company not found." });
    }

    let logo: string | null | undefined = existing.logo ?? null;
    if (req.file) {
      // multer saved the file in companies/<id>/logo/, so pass the id.
      logo = getLogoPathFromFile(req.file, String(companyId)) ?? existing.logo ?? null;
    } else if (logoUrl !== undefined && logoUrl !== "") {
      logo = String(logoUrl);
    }

    await updateCompanyCore(companyId, {
      name: name ? String(name) : existing.name,
      companyPhone:
        companyPhone !== undefined ? String(companyPhone) : existing.companyPhone ?? null,
      logo: logo === undefined ? undefined : logo,
    });

    res.json(await getCompanyRecord(companyId));
  } catch (error) {
    return handleError(res, error);
  }
}

// GET /admins
export async function getAdmins(req: Request, res: Response): Promise<void | Response> {
  try {
    const { companyId } = req.query;
    let cid: number | undefined;
    if (companyId !== undefined && companyId !== "" && companyId !== "all") {
      const parsed = parseInt(String(companyId), 10);
      if (!isNaN(parsed)) cid = parsed;
    }
    const admins = await listAdmins(cid);
    const safeAdmins = admins.map(({ passwordHash, ...rest }) => rest);
    res.json(safeAdmins);
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /admins (Chief admin registration)
export async function registerAdmin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, email, password, confirmPassword } = req.body;

    if (!username || !email || !password || !confirmPassword) {
      return res.status(400).json({ message: "All admin fields are required." });
    }

    if (!EMAIL_REGEX.test(String(email).trim())) {
      return res.status(400).json({ message: "Invalid email address format." });
    }
    if (String(password).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ message: "Password must be at least 8 characters long." });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match." });
    }

    const cleanUsername = String(username).trim();
    const cleanEmail = String(email).trim().toLowerCase();

    if (await adminUsernameTaken(cleanUsername)) {
      return res.status(400).json({
        message: "Username or Admin name is already taken. Please choose a different username.",
      });
    }
    if (await adminEmailTaken(cleanEmail)) {
      return res.status(400).json({
        message:
          "Email address is already registered under an existing admin account. Please log in or use a different email.",
      });
    }

    const [verifiedOtp, verifiedSession] = await Promise.all([
      hasUsedOtp(cleanEmail),
      findVerifiedRegisterSession(cleanEmail),
    ]);

    if (!verifiedOtp && !verifiedSession?.otpVerified) {
      return res.status(403).json({
        message:
          "Unauthorized registration: Email address has not completed OTP verification. Please restart from Step 1.",
      });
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
    res.status(201).json({
      message: "Admin registered successfully.",
      admin: safeAdmin,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /login
export async function loginAdmin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username (or email) and password are required." });
    }

    const admin = await findAdminByUsernameOrEmail(String(username));
    if (!admin) {
      return res.status(404).json({ message: "No account found with that username or email." });
    }

    const suppliedPassword = String(password);
    const { ok, needsUpgrade: needsHashUpgrade } = checkLoginPassword(suppliedPassword, admin.passwordHash);
    if (!ok) {
      return res.status(401).json({ message: "Incorrect password." });
    }

    if (admin.companyId) {
      const plan = await getPlanForCompany(admin.companyId);
      const status = getPlanStatus(plan);
      if (status !== "Active") {
        return res.status(403).json({
          message: getBlockedMessage(status),
          code: "COMPANY_INACTIVE",
        });
      }
    }

    if (needsHashUpgrade) {
      try {
        await updateAdminPassword(admin.id, hashPassword(suppliedPassword));
      } catch (upgradeErr) {
        console.warn("Failed to upgrade legacy password hash:", upgradeErr);
      }
    }

    const { passwordHash, ...safeAdmin } = admin;
    res.json({
      success: true,
      message: "Login successful.",
      admin: safeAdmin,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /forgot-password
export async function forgotPassword(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Email address is required." });
    }

    const searchStr = String(email).trim().toLowerCase();
    const admin = await findAdminByExactEmail(searchStr);
    if (!admin) {
      return res.status(404).json({ message: "Email address not found." });
    }

    const otp = generateOtp();
    await replaceOtpsForEmail(admin.email, { otp, used: false, attempts: 0, createdAt: Date.now() });

    try {
      await sendPasswordResetOtpEmail(admin.email, otp);
    } catch {
      console.warn("⚠️ SMTP email delivery failed, but OTP was saved. Use console OTP for testing.");
      return res.json({
        success: true,
        message:
          "OTP generated! (Email delivery failed — check server terminal console for your OTP code).",
      });
    }

    res.json({
      success: true,
      message: "OTP sent to your email address. Please check your inbox.",
    });
  } catch (error: any) {
    console.error("forgotPassword error:", error);
    res.status(500).json({
      message: error.message || "Failed to send OTP email. Please check server email configuration.",
    });
  }
}

// POST /verify-otp
export async function verifyOtp(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ message: "Email and OTP are required." });
    }

    const searchStr = String(email).trim().toLowerCase();
    const otpStr = String(otp).trim();
    const entry = await findActiveOtp(searchStr);

    if (!entry) {
      return res.status(400).json({
        message: "No active verification code found for this email. Please request a new one.",
      });
    }

    // Use up one try first, then compare the code.
    const attempts = await useOtpAttempt(entry.id, MAX_OTP_ATTEMPTS);
    if (attempts === null) {
      return rejectTooManyOtpAttempts(res, searchStr);
    }

    if (entry.otp !== otpStr) {
      if (attempts >= MAX_OTP_ATTEMPTS) {
        return rejectTooManyOtpAttempts(res, searchStr);
      }

      const remaining = MAX_OTP_ATTEMPTS - attempts;
      return res.status(400).json({
        message: `Incorrect verification code. You have ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
        remainingAttempts: remaining,
      });
    }

    await markOtpUsed(entry.id);

    try {
      await markEmailVerified(searchStr);
    } catch (err) {
      console.warn("Session update error on verifyOtp:", err);
    }

    res.json({ success: true, message: "OTP verified successfully." });
  } catch (error: any) {
    console.error("verifyOtp error:", error);
    res.status(500).json({ message: error.message });
  }
}

// POST /reset-password
export async function resetPassword(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Email and new password are required." });
    }
    if (String(password).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ message: "Password must be at least 8 characters long." });
    }

    const searchStr = String(email).trim().toLowerCase();

    // The email must have passed /verify-otp first (a used, not expired OTP).
    if (!(await hasUsedOtp(searchStr))) {
      return res.status(403).json({
        message: "Please verify the OTP code sent to your email before resetting the password.",
      });
    }

    const admin = await findAdminByExactEmail(searchStr);
    if (!admin) {
      return res.status(404).json({ message: "User not found." });
    }

    await updateAdminPassword(admin.id, hashPassword(String(password)));
    // The OTP is used up now, so the same OTP can not reset the password again.
    await deleteOtpsByEmail(searchStr);
    res.json({ success: true, message: "Password reset successful." });
  } catch (error) {
    return handleError(res, error);
  }
}

// GET /job-groups
export async function getJobGroups(_req: Request, res: Response): Promise<void | Response> {
  try {
    res.json(await getJobGroupNames());
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /admin-management/admins
export async function createAdminAccount(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, password, assignedJobGroups, email, name, companyId } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required." });
    }

    const trimmedUsername = String(username).trim();
    if (await adminUsernameTaken(trimmedUsername)) {
      return res.status(400).json({ message: "Username is already taken." });
    }

    const newAdmin = await createAdmin({
      companyId: companyId ? parseInt(String(companyId), 10) : DEFAULT_ADMIN_COMPANY_ID,
      name: name || trimmedUsername,
      username: trimmedUsername,
      email: email || `${trimmedUsername.toLowerCase()}@${DEFAULT_ADMIN_EMAIL_DOMAIN}`,
      passwordHash: hashPassword(String(password)),
      role: "admin",
      assignedJobGroups: Array.isArray(assignedJobGroups) ? assignedJobGroups : [],
    });

    const { passwordHash, ...safeAdmin } = newAdmin;
    res.status(201).json({ message: "Admin created successfully.", admin: safeAdmin });
  } catch (error) {
    return handleError(res, error);
  }
}

// PUT /admin-management/admins/:id/job-groups
export async function updateAdminJobGroups(req: Request, res: Response): Promise<void | Response> {
  try {
    const { id } = req.params;
    const { assignedJobGroups } = req.body;
    const adminId = parseInt(String(id), 10);

    if (!Array.isArray(assignedJobGroups)) {
      return res.status(400).json({ message: "assignedJobGroups must be an array of strings." });
    }

    const updated = await updateAdminAssignedGroups(adminId, assignedJobGroups);
    if (!updated) {
      return res.status(404).json({ message: "Admin not found." });
    }

    const { passwordHash, ...safeAdmin } = updated;
    res.json({ message: "Admin job groups updated successfully.", admin: safeAdmin });
  } catch (error) {
    return handleError(res, error);
  }
}

// PUT /admin-management/admins/:id/password
export async function resetAdminPassword(req: Request, res: Response): Promise<void | Response> {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;
    const adminId = parseInt(String(id), 10);

    if (!newPassword || String(newPassword).length < MIN_ADMIN_RESET_PASSWORD_LENGTH) {
      return res.status(400).json({ message: "Password must be at least 4 characters." });
    }

    const admin = await getAdminById(adminId);
    if (!admin) {
      return res.status(404).json({ message: "Admin not found." });
    }

    await updateAdminPassword(adminId, hashPassword(String(newPassword)));
    res.json({ success: true, message: `Password for ${admin.username} was successfully reset.` });
  } catch (error) {
    return handleError(res, error);
  }
}

// DELETE /admin-management/admins/:id
export async function deleteAdmin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { id } = req.params;
    const adminId = parseInt(String(id), 10);

    const targetAdmin = await getAdminById(adminId);
    if (!targetAdmin) {
      return res.status(404).json({ message: "Admin not found." });
    }

    if (targetAdmin.role === "chief" || targetAdmin.username?.toLowerCase() === PROTECTED_CHIEF_USERNAME) {
      return res.status(400).json({ message: "Cannot delete Chief Admin account." });
    }

    if (targetAdmin.assignedJobGroups && targetAdmin.assignedJobGroups.length > 0) {
      return res.status(400).json({
        message:
          "Cannot delete admin account with assigned job groups. Please unassign all job groups first.",
      });
    }

    await deleteAdminById(adminId);
    res.json({ success: true, message: `Admin ${targetAdmin.username} was successfully deleted.` });
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /system-admin/login
export async function systemAdminLogin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required." });
    }

    const superAdmins = await listSuperAdmins();
    const cleanUser = String(username).trim().toLowerCase();

    const suppliedPassword = String(password);
    const match = superAdmins.find(
      (p) =>
        p.userName?.toLowerCase().trim() === cleanUser ||
        p.email?.toLowerCase().trim() === cleanUser
    );

    const passwordCheck = match
      ? checkLoginPassword(suppliedPassword, match.passwordHash)
      : { ok: false, needsUpgrade: false };
    if (!match || !passwordCheck.ok) {
      return res.status(401).json({ message: "Invalid system admin username or password." });
    }

    if (passwordCheck.needsUpgrade) {
      // Legacy plaintext account: upgrade it after a successful login.
      try {
        await updateSuperAdminPasswordHash(match.id, hashPassword(suppliedPassword));
      } catch (upgradeErr) {
        console.warn("Failed to upgrade legacy system admin password hash:", upgradeErr);
      }
    }

    res.json({
      success: true,
      message: "System Admin login successful.",
      systemAdmin: {
        id: match.id,
        username: match.userName,
        name: match.userName || "System Administrator",
        email: match.email,
        role: match.role || "super",
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /system-admin/create-chief-registration
export async function createChiefRegistration(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email, packageLevel, isResend } = req.body;
    const isResendEmail = Boolean(isResend || req.body.resend);

    if (!email || !String(email).trim()) {
      return res.status(400).json({ message: "Email address is required." });
    }

    const trimmedEmail = String(email).trim();
    const parts = trimmedEmail.split("@");
    if (parts.length !== 2) {
      return res.status(400).json({ message: "Please enter a valid email address format." });
    }

    const [username, domain] = parts;
    const lowerDomain = domain.toLowerCase();

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }

    const isGmail = lowerDomain === "gmail.com" || lowerDomain === "googlemail.com";
    if (isGmail) {
      if (
        username.length < GMAIL_USERNAME_MIN_LENGTH ||
        username.length > GMAIL_USERNAME_MAX_LENGTH
      ) {
        return res.status(400).json({
          message: `Gmail username must be between 6 and 30 characters long (currently ${username.length}).`,
        });
      }
      if (!/^[a-zA-Z0-9.]+$/.test(username)) {
        return res.status(400).json({
          message: "Gmail username can only contain letters (a-z), numbers (0-9), and periods (.).",
        });
      }
      if (username.startsWith(".") || username.endsWith(".")) {
        return res
          .status(400)
          .json({ message: "Gmail username cannot begin or end with a period (.)." });
      }
      if (username.includes("..")) {
        return res
          .status(400)
          .json({ message: "Gmail username cannot contain consecutive periods (..)." });
      }
    }

    const searchStr = trimmedEmail.toLowerCase();
    if (await adminEmailTaken(searchStr)) {
      return res
        .status(400)
        .json({ message: "Email is already registered under an existing admin account." });
    }

    const level = Number(packageLevel) || DEFAULT_PACKAGE_DAYS;
    const otp = generateOtp();
    await replaceOtpsForEmail(trimmedEmail, { otp, attempts: 0, used: false, createdAt: Date.now() });

    const registrationSid = await startChiefRegisterSession(searchStr, level);

    try {
      await sendOtpEmail(trimmedEmail, otp, registrationSid, level, isResendEmail);
    } catch (emailErr: any) {
      console.warn("⚠️ SMTP email delivery failed:", emailErr.message);
      try {
        await Promise.all([removeRegisterSession(registrationSid), deleteOtpsByEmail(searchStr)]);
      } catch (cleanupErr: any) {
        console.error("Failed to clean up session/OTP after email failure:", cleanupErr);
      }
      return res.status(400).json({
        message:
          emailErr.message ||
          "Failed to deliver invitation email. Please check if the email address is correct.",
      });
    }

    res.json({
      success: true,
      message: `Registration invitation and OTP sent to ${trimmedEmail} for ${level}-day package.`,
      sid: registrationSid,
      email: trimmedEmail,
      packageLevel: level,
    });
  } catch (error: any) {
    console.error("createChiefRegistration error:", error);
    res
      .status(500)
      .json({ message: error.message || "Failed to initiate chief admin registration." });
  }
}

// GET /chief-admin-clients
export async function getChiefAdminClientsController(
  _req: Request,
  res: Response
): Promise<void | Response> {
  try {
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

    res.json([...pendingSessions, ...registeredClients]);
  } catch (error) {
    return handleError(res, error);
  }
}
