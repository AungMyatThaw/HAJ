import type { Request, Response } from "express";
import { handleError } from "./errorResponse.js";
import { CompanyInactiveError, InvalidCredentialsError, MIN_PASSWORD_LENGTH } from "../domain/auth.js";
import { getJobGroupNames } from "../services/jobGroupService.js";
import { listCompanies } from "../services/companyService.js";
import {
  removeRegisterSession,
  upsertRegisterSession,
} from "../services/registerSessionService.js";
import {
  getRegisterSessionForClient,
  loginCompanyAdmin,
  loginSystemAdmin,
  requestPasswordReset,
  resetPasswordWithOtp,
  verifyEmailOtp,
} from "../services/authService.js";
import {
  createCompanyWithSetup,
  inviteChiefAdmin,
  listChiefAdminClients,
  registerChiefAdmin,
  updateCompanyBasics,
} from "../services/companyRegistrationService.js";
import {
  createAdminAccount as createAdminAccountUseCase,
  deleteAdminAccount,
  listAdminAccounts,
  resetAdminAccountPassword,
  setAdminJobGroups,
} from "../services/adminAccountService.js";

// Like handleError, but also knows the auth errors:
// wrong credentials -> 401, inactive company -> 403 with a code.
function handleAuthError({ res, error }: { res: Response; error: unknown }): Response {
  if (error instanceof InvalidCredentialsError) {
    return res.status(401).json({ message: error.message });
  }
  if (error instanceof CompanyInactiveError) {
    return res.status(403).json({ message: error.message, code: error.code });
  }
  return handleError({ res, error });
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
    const session = await getRegisterSessionForClient(String(sid));

    if (!session) {
      return res
        .status(404)
        .json({ message: "Session not found or expired. Please start from Step 1." });
    }

    res.json(session);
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
    return handleError({ res, error });
  }
}

// POST /companies
export async function createCompany(req: Request, res: Response): Promise<void | Response> {
  try {
    const { name, prefix, companyPhone, locations, adminId } = req.body;
    const company = await createCompanyWithSetup({
      name,
      prefix,
      companyPhone,
      locations,
      adminId,
      logoFile: req.file,
    });
    res.status(201).json(company);
  } catch (error) {
    return handleError({ res, error });
  }
}

// PUT /companies/:id
export async function updateCompany(req: Request, res: Response): Promise<void | Response> {
  try {
    const { id } = req.params;
    const { name, companyPhone, logoUrl } = req.body;
    const company = await updateCompanyBasics({
      id: String(id),
      name,
      companyPhone,
      logoUrl,
      logoFile: req.file,
    });
    res.json(company);
  } catch (error) {
    return handleError({ res, error });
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
    res.json(await listAdminAccounts(cid));
  } catch (error) {
    return handleError({ res, error });
  }
}

// POST /admins (Chief admin registration)
export async function registerAdmin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, email, password, confirmPassword } = req.body;
    const admin = await registerChiefAdmin({ username, email, password, confirmPassword });
    res.status(201).json({
      message: "Admin registered successfully.",
      admin,
    });
  } catch (error) {
    return handleError({ res, error });
  }
}

// POST /login
export async function loginAdmin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username (or email) and password are required." });
    }

    const admin = await loginCompanyAdmin({
      username: String(username),
      password: String(password),
    });
    res.json({
      success: true,
      message: "Login successful.",
      admin,
    });
  } catch (error) {
    return handleAuthError({ res, error });
  }
}

// POST /forgot-password
export async function forgotPassword(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Email address is required." });
    }

    const result = await requestPasswordReset(String(email));
    if (result === "adminNotFound") {
      return res.status(404).json({ message: "Email address not found." });
    }
    if (result === "emailFailed") {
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

    const check = await verifyEmailOtp({ email: String(email), otp: String(otp) });

    if (check.result === "noActiveOtp") {
      return res.status(400).json({
        message: "No active verification code found for this email. Please request a new one.",
      });
    }
    if (check.result === "tooManyAttempts") {
      return res.status(403).json({
        message:
          "Too many incorrect OTP attempts (maximum 3 reached). For security reasons, this registration link has been invalidated. Please restart from Step 1.",
        sessionInvalidated: true,
      });
    }
    if (check.result === "wrongCode") {
      const remaining = check.remainingAttempts;
      return res.status(400).json({
        message: `Incorrect verification code. You have ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
        remainingAttempts: remaining,
      });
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

    await resetPasswordWithOtp({ email: String(email), password: String(password) });
    res.json({ success: true, message: "Password reset successful." });
  } catch (error) {
    return handleError({ res, error });
  }
}

// GET /job-groups
export async function getJobGroups(_req: Request, res: Response): Promise<void | Response> {
  try {
    res.json(await getJobGroupNames());
  } catch (error) {
    return handleError({ res, error });
  }
}

// POST /admin-management/admins
export async function createAdminAccount(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, password, assignedJobGroups, email, name, companyId } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required." });
    }

    const admin = await createAdminAccountUseCase({
      username: String(username),
      password: String(password),
      assignedJobGroups,
      email,
      name,
      companyId,
    });
    res.status(201).json({ message: "Admin created successfully.", admin });
  } catch (error) {
    return handleError({ res, error });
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

    const admin = await setAdminJobGroups({ adminId, groupNames: assignedJobGroups });
    res.json({ message: "Admin job groups updated successfully.", admin });
  } catch (error) {
    return handleError({ res, error });
  }
}

// PUT /admin-management/admins/:id/password
export async function resetAdminPassword(req: Request, res: Response): Promise<void | Response> {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;
    const adminId = parseInt(String(id), 10);

    const username = await resetAdminAccountPassword({ adminId, newPassword });
    res.json({ success: true, message: `Password for ${username} was successfully reset.` });
  } catch (error) {
    return handleError({ res, error });
  }
}

// DELETE /admin-management/admins/:id
export async function deleteAdmin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { id } = req.params;
    const adminId = parseInt(String(id), 10);

    const username = await deleteAdminAccount(adminId);
    res.json({ success: true, message: `Admin ${username} was successfully deleted.` });
  } catch (error) {
    return handleError({ res, error });
  }
}

// POST /system-admin/login
export async function systemAdminLogin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required." });
    }

    const systemAdmin = await loginSystemAdmin({
      username: String(username),
      password: String(password),
    });
    res.json({
      success: true,
      message: "System Admin login successful.",
      systemAdmin,
    });
  } catch (error) {
    return handleAuthError({ res, error });
  }
}

// POST /system-admin/create-chief-registration
export async function createChiefRegistration(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email, packageLevel, isResend } = req.body;
    const result = await inviteChiefAdmin({
      email,
      packageLevel,
      isResend: Boolean(isResend || req.body.resend),
    });

    if (!result.ok) {
      return res.status(400).json({ message: result.message });
    }

    res.json({
      success: true,
      message: `Registration invitation and OTP sent to ${result.email} for ${result.packageLevel}-day package.`,
      sid: result.sid,
      email: result.email,
      packageLevel: result.packageLevel,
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
    res.json(await listChiefAdminClients());
  } catch (error) {
    return handleError({ res, error });
  }
}
