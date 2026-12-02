// Use cases for login, OTP check and password reset.
import crypto from "crypto";
import { mailer } from "../domain/ports/mailer.js";
import { getPlanStatus, getBlockedMessage } from "../domain/plan.js";
import { checkLoginPassword, hashPassword } from "../domain/password.js";
import { CompanyInactiveError, InvalidCredentialsError } from "../domain/auth.js";
import { ForbiddenError, NotFoundError } from "../domain/errors.js";
import { getPlanForCompany } from "./PlanService.js";
import {
  findAdminByUsernameOrEmail,
  updateAdminPassword,
  type AdminRecord,
} from "./adminService.js";
import {
  deleteOtpsByEmail,
  findActiveOtp,
  hasUsedOtp,
  markOtpUsed,
  replaceOtpsForEmail,
  useOtpAttempt,
} from "./otpService.js";
import {
  findRegisterSessionBySid,
  markEmailVerified,
  removeRegisterSessionsByEmail,
  type RegisterSessionEntry,
} from "./registerSessionService.js";
import { listSuperAdmins, updateSuperAdminPasswordHash } from "./superAdminService.js";

// OTP is a 6-digit number: from OTP_MIN_VALUE to OTP_MIN_VALUE + OTP_VALUE_RANGE - 1 (100000-999999).
const OTP_MIN_VALUE = 100000;
const OTP_VALUE_RANGE = 900000;

// How many wrong OTP tries are allowed before the OTP and register session are removed.
export const MAX_OTP_ATTEMPTS = 3;

// Register step that needs OTP. A session without OTP verified can not go past this step.
const MAX_STEP_WITHOUT_OTP = 3;

export type SafeAdmin = Omit<AdminRecord, "passwordHash">;

// crypto.randomInt is safe for secrets; Math.random can be guessed.
export function generateOtp(): string {
  return crypto.randomInt(OTP_MIN_VALUE, OTP_MIN_VALUE + OTP_VALUE_RANGE).toString();
}

// Find the admin whose email is exactly this email (lowercase, trimmed).
// findAdminByUsernameOrEmail can also match a username, so we check the email again.
async function findAdminByExactEmail(searchStr: string): Promise<AdminRecord | null> {
  const admin = await findAdminByUsernameOrEmail(searchStr);
  if (!admin || (admin.email?.toLowerCase().trim() || "") !== searchStr) {
    return null;
  }
  return admin;
}

// Register session for the client. A session without OTP verified
// can not go past MAX_STEP_WITHOUT_OTP. Returns null when not found.
export async function getRegisterSessionForClient(
  sid: string
): Promise<RegisterSessionEntry | null> {
  const session = await findRegisterSessionBySid(sid);
  if (!session) return null;

  const safeStep =
    !session.otpVerified && session.step > MAX_STEP_WITHOUT_OTP ? MAX_STEP_WITHOUT_OTP : session.step;
  return { ...session, step: safeStep };
}

// Company admin login. Returns the admin without passwordHash.
export async function loginCompanyAdmin({
  username,
  password,
}: {
  username: string;
  password: string;
}): Promise<SafeAdmin> {
  const admin = await findAdminByUsernameOrEmail(username);
  if (!admin) {
    throw new NotFoundError("No account found with that username or email.");
  }

  const { ok, needsUpgrade: needsHashUpgrade } = checkLoginPassword({ password, stored: admin.passwordHash });
  if (!ok) {
    throw new InvalidCredentialsError("Incorrect password.");
  }

  if (admin.companyId) {
    const plan = await getPlanForCompany(admin.companyId);
    const status = getPlanStatus(plan);
    if (status !== "Active") {
      throw new CompanyInactiveError(getBlockedMessage(status));
    }
  }

  if (needsHashUpgrade) {
    try {
      await updateAdminPassword({
        adminId: admin.id,
        passwordHash: hashPassword(password),
      });
    } catch (upgradeErr) {
      console.warn("Failed to upgrade legacy password hash:", upgradeErr);
    }
  }

  const { passwordHash, ...safeAdmin } = admin;
  return safeAdmin;
}

export interface SystemAdminInfo {
  id: number;
  username: string;
  name: string;
  email: string;
  role: string;
}

// System (super) admin login.
export async function loginSystemAdmin({
  username,
  password,
}: {
  username: string;
  password: string;
}): Promise<SystemAdminInfo> {
  const superAdmins = await listSuperAdmins();
  const cleanUser = username.trim().toLowerCase();

  const match = superAdmins.find(
    (p) =>
      p.userName?.toLowerCase().trim() === cleanUser ||
      p.email?.toLowerCase().trim() === cleanUser
  );

  const passwordCheck = match
    ? checkLoginPassword({ password, stored: match.passwordHash })
    : { ok: false, needsUpgrade: false };
  if (!match || !passwordCheck.ok) {
    throw new InvalidCredentialsError("Invalid system admin username or password.");
  }

  if (passwordCheck.needsUpgrade) {
    // Legacy plaintext account: upgrade it after a successful login.
    try {
      await updateSuperAdminPasswordHash({
        id: match.id,
        passwordHash: hashPassword(password),
      });
    } catch (upgradeErr) {
      console.warn("Failed to upgrade legacy system admin password hash:", upgradeErr);
    }
  }

  return {
    id: match.id,
    username: match.userName,
    name: match.userName || "System Administrator",
    email: match.email,
    role: match.role || "super",
  };
}

export type PasswordResetRequestResult = "adminNotFound" | "emailSent" | "emailFailed";

// Make a new OTP for a password reset and email it.
// If the email fails, the OTP is still saved (it is printed in the server console).
export async function requestPasswordReset(email: string): Promise<PasswordResetRequestResult> {
  const searchStr = email.trim().toLowerCase();
  const admin = await findAdminByExactEmail(searchStr);
  if (!admin) return "adminNotFound";

  const otp = generateOtp();
  await replaceOtpsForEmail({
    email: admin.email,
    data: { otp, used: false, attempts: 0, createdAt: Date.now() },
  });

  try {
    await mailer.get().sendPasswordResetOtpEmail({ toEmail: admin.email, otp });
  } catch {
    console.warn("⚠️ SMTP email delivery failed, but OTP was saved. Use console OTP for testing.");
    return "emailFailed";
  }
  return "emailSent";
}

export type OtpCheckResult =
  | { result: "noActiveOtp" }
  | { result: "tooManyAttempts" }
  | { result: "wrongCode"; remainingAttempts: number }
  | { result: "verified" };

// Too many wrong OTP tries: remove the OTP and the register session.
async function invalidateOtpAndSessions(searchStr: string): Promise<OtpCheckResult> {
  await Promise.all([deleteOtpsByEmail(searchStr), removeRegisterSessionsByEmail(searchStr)]);
  return { result: "tooManyAttempts" };
}

// Check an OTP code. Each check uses up one try.
export async function verifyEmailOtp({
  email,
  otp,
}: {
  email: string;
  otp: string;
}): Promise<OtpCheckResult> {
  const searchStr = email.trim().toLowerCase();
  const otpStr = otp.trim();
  const entry = await findActiveOtp(searchStr);

  if (!entry) return { result: "noActiveOtp" };

  // Use up one try first, then compare the code.
  const attempts = await useOtpAttempt({ id: entry.id, maxAttempts: MAX_OTP_ATTEMPTS });
  if (attempts === null) {
    return invalidateOtpAndSessions(searchStr);
  }

  if (entry.otp !== otpStr) {
    if (attempts >= MAX_OTP_ATTEMPTS) {
      return invalidateOtpAndSessions(searchStr);
    }
    return { result: "wrongCode", remainingAttempts: MAX_OTP_ATTEMPTS - attempts };
  }

  await markOtpUsed(entry.id);

  try {
    await markEmailVerified(searchStr);
  } catch (err) {
    console.warn("Session update error on verifyOtp:", err);
  }

  return { result: "verified" };
}

// Set a new password. The email must have passed verifyEmailOtp first
// (a used, not expired OTP).
export async function resetPasswordWithOtp({
  email,
  password,
}: {
  email: string;
  password: string;
}): Promise<void> {
  const searchStr = email.trim().toLowerCase();

  if (!(await hasUsedOtp(searchStr))) {
    throw new ForbiddenError(
      "Please verify the OTP code sent to your email before resetting the password."
    );
  }

  const admin = await findAdminByExactEmail(searchStr);
  if (!admin) {
    throw new NotFoundError("User not found.");
  }

  await updateAdminPassword({ adminId: admin.id, passwordHash: hashPassword(password) });
  // The OTP is used up now, so the same OTP can not reset the password again.
  await deleteOtpsByEmail(searchStr);
}
