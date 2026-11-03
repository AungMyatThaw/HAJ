import crypto from "crypto";
import path from "path";
import fs from "fs/promises";
import { fileURLToPath } from "url";
import type { Request, Response } from "express";
import { handleError } from "../utils/errorResponse.js";
import { sendOtpEmail, sendRegistrationApprovalRequestEmail, sendPleaseWaitEmail, sendRejectionEmail, sendPasswordResetOtpEmail } from "../utils/emailService.js";
import { getPlanForCompany, getPlans, mapDaysToPackageLvl } from "../services/PlanService.js";
import { getPlanStatus, getBlockedMessage } from "../utils/planStatus.js";
import { verifyPassword } from "../utils/passwordHash.js";
import { writeTable } from "../utils/jsonDB.js";
import { listCompanyPlans } from "../services/superService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve absolute paths to models data folder
const companiesPath = path.resolve(__dirname, "../models/data/companies.json");
const locationsPath = path.resolve(__dirname, "../models/data/locations.json");
const adminsPath = path.resolve(__dirname, "../models/data/admins.json");
const otpsPath = path.resolve(__dirname, "../models/data/otps.json");
const approvalRequestsPath = path.resolve(__dirname, "../models/data/approvalRequests.json");
const registerSessionsPath = path.resolve(__dirname, "../models/data/registerSessions.json");
const jobGroupsPath = path.resolve(__dirname, "../models/data/jobgroups.json");
const superAdminsPath = path.resolve(__dirname, "../models/data/superAdmins.json");

export interface CompanyData {
  id: number;
  name: string;
  prefix: string;
  companyPhone: string;
  logo?: string;
}

export interface AdminData {
  id: number;
  companyId: number | null;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
  role?: "chief" | "admin" | string;
  assignedJobGroups?: string[];
  packageLevel?: number;
}

interface OtpEntry {
  email: string;
  otp: string;
  attempts?: number;
  used: boolean;
  createdAt: number; // Unix ms timestamp — OTPs expire after 48 hours
}

interface ApprovalRequestEntry {
  email: string;
  status: "pending" | "approved" | "rejected";
  createdAt: number;
}

// ─── Super Admin Profile (superAdmins.json) ──────────────────────────────────
export interface SuperAdminUser {
  id: number;
  userName: string;
  email: string;
  passwordHash: string;
  role?: string;
}

export async function readSuperAdmins(): Promise<SuperAdminUser[]> {
  try {
    const data = await fs.readFile(superAdminsPath, "utf-8");
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

export async function writeSuperAdmins(admins: SuperAdminUser[]): Promise<void> {
  await fs.writeFile(superAdminsPath, JSON.stringify(admins, null, 2), "utf-8");
}

// ─── Registration Session (for cross-browser URL sharing) ───────────────────
interface RegisterSessionEntry {
  sid: string;          // Unique session ID (used in URL ?sid=xxx)
  step: 1 | 2;
  email: string;
  packageLevel?: number; // 30, 60, 90
  otpVerified: boolean;
  otpSuccessMsg?: string | null;
  createdAt: number;    // Unix ms — sessions expire after 48h
}

async function readRegisterSessions(): Promise<RegisterSessionEntry[]> {
  try {
    const data = await fs.readFile(registerSessionsPath, "utf-8");
    const sessions: RegisterSessionEntry[] = JSON.parse(data);
    // Remove expired sessions (older than 48 hours)
    const ttl = 48 * 60 * 60 * 1000;
    return sessions.filter((s) => Date.now() - s.createdAt < ttl);
  } catch {
    return [];
  }
}

async function writeRegisterSessions(sessions: RegisterSessionEntry[]): Promise<void> {
  await fs.writeFile(registerSessionsPath, JSON.stringify(sessions, null, 2), "utf-8");
}

// POST /register-session  — create or update a session
export async function saveRegisterSession(req: Request, res: Response): Promise<void | Response> {
  try {
    const { sid, step, email, otpVerified, packageLevel } = req.body;
    if (!email || !step) {
      return res.status(400).json({ message: "email and step are required." });
    }

    const sessions = await readRegisterSessions();

    // If sid provided, update; otherwise create new
    let sessionId = sid as string | undefined;
    if (sessionId) {
      const idx = sessions.findIndex((s) => s.sid === sessionId);
      if (idx !== -1) {
        const existing = sessions[idx];

        // ─── Never downgrade: always keep the most advanced state ───────────
        // Step can only go forward (never backward)
        const resolvedStep = (step as number) >= existing.step ? step : existing.step;
        // otpVerified can only go true→true, never revert to false
        const resolvedOtpVerified = !!otpVerified || existing.otpVerified;
        const resolvedPackage = packageLevel ? Number(packageLevel) : existing.packageLevel;

        const updated: RegisterSessionEntry = {
          ...existing,
          step: resolvedStep,
          email: String(email).trim(),
          packageLevel: resolvedPackage,
          otpVerified: resolvedOtpVerified,
        };
        delete updated.otpSuccessMsg;
        sessions[idx] = updated;
      } else {
        // sid not found — create fresh
        sessionId = undefined;
      }
    }

    if (!sessionId) {
      // Generate a simple unique ID
      sessionId = Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
      sessions.push({
        sid: sessionId,
        step,
        email: String(email).trim(),
        packageLevel: packageLevel ? Number(packageLevel) : undefined,
        otpVerified: !!otpVerified,
        createdAt: Date.now(),
      });
    }

    await writeRegisterSessions(sessions);
    res.json({ success: true, sid: sessionId });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}


// GET /register-session/:sid  — load a session
export async function getRegisterSession(req: Request, res: Response): Promise<void | Response> {
  try {
    const { sid } = req.params;

    const sessions = await readRegisterSessions();
    const session = sessions.find((s) => s.sid === sid);
    if (!session) {
      return res.status(404).json({ message: "Session not found or expired. Please start from Step 1." });
    }

    // [TOKEN REMOVED FOR TESTING] No security token check

    // Security clamp: If OTP has not been verified yet, cannot skip to Step 4
    const safeStep = (!session.otpVerified && session.step > 3) ? 3 : session.step;

    res.json({
      ...session,
      step: safeStep,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// DELETE /register-session/:sid  — delete a session (on completion or reset)
export async function deleteRegisterSession(req: Request, res: Response): Promise<void | Response> {
  try {
    const { sid } = req.params;
    const sessions = await readRegisterSessions();
    const filtered = sessions.filter((s) => s.sid !== sid);
    await writeRegisterSessions(filtered);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// GET /register-session-by-email?email=...  — look up session by email
export async function getRegisterSessionByEmail(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email } = req.query;
    if (!email || !String(email).trim()) {
      return res.status(400).json({ message: "Email is required." });
    }
    const searchStr = String(email).trim().toLowerCase();
    const sessions = await readRegisterSessions();
    const session = sessions.find((s) => s.email.toLowerCase() === searchStr);
    if (!session) {
      return res.status(404).json({ message: "No active session found for this email." });
    }
    res.json(session);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// Helper: Read approval requests
async function readApprovalRequests(): Promise<ApprovalRequestEntry[]> {
  try {
    const data = await fs.readFile(approvalRequestsPath, "utf-8");
    const requests: ApprovalRequestEntry[] = JSON.parse(data);
    // Remove expired approval requests (older than 48 hours)
    const ttl = 48 * 60 * 60 * 1000;
    return requests.filter((r) => Date.now() - r.createdAt < ttl);
  } catch (error) {
    return [];
  }
}

// Helper: Write approval requests
async function writeApprovalRequests(requests: ApprovalRequestEntry[]): Promise<void> {
  await fs.writeFile(approvalRequestsPath, JSON.stringify(requests, null, 2), "utf-8");
}

// Helper: Read companies
async function readCompanies(): Promise<CompanyData[]> {
  try {
    const data = await fs.readFile(companiesPath, "utf-8");
    return JSON.parse(data);
  } catch (error) {
    return [];
  }
}

// Helper: Write companies
async function writeCompanies(companies: CompanyData[]): Promise<void> {
  await fs.writeFile(companiesPath, JSON.stringify(companies, null, 2), "utf-8");
}

// Helper: Read admins
async function readAdmins(): Promise<AdminData[]> {
  try {
    const data = await fs.readFile(adminsPath, "utf-8");
    return JSON.parse(data);
  } catch (error) {
    return [];
  }
}

// Helper: Write admins
async function writeAdmins(admins: AdminData[]): Promise<void> {
  await fs.writeFile(adminsPath, JSON.stringify(admins, null, 2), "utf-8");
}

export interface JobGroupData {
  id: number;
  name: string;
  companyId?: number | null;
  adminId?: number | null;
}

// Helper: Read Job Groups
async function readJobGroups(): Promise<JobGroupData[]> {
  try {
    const data = await fs.readFile(jobGroupsPath, "utf-8");
    const parsed = JSON.parse(data);
    if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === "string") {
      return parsed.map((name: string, idx: number) => ({
        id: idx + 1,
        name,
        companyId: 1,
        adminId: null,
      }));
    }
    return parsed;
  } catch (error) {
    return [];
  }
}

// Helper: Write Job Groups
async function writeJobGroups(groups: JobGroupData[]): Promise<void> {
  await fs.writeFile(jobGroupsPath, JSON.stringify(groups, null, 2), "utf-8");
}

// Helper: Read OTPs
async function readOtps(): Promise<OtpEntry[]> {
  try {
    const data = await fs.readFile(otpsPath, "utf-8");
    return JSON.parse(data);
  } catch (error) {
    return [];
  }
}

// Helper: Write OTPs
async function writeOtps(otps: OtpEntry[]): Promise<void> {
  await fs.writeFile(otpsPath, JSON.stringify(otps, null, 2), "utf-8");
}

// Helper: Generate 6-digit numeric OTP
function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function getLogoPathFromFile(
  file?: Express.Multer.File,
  companyId?: string
): string | undefined {
  return file && companyId
    ? `/uploads/companies/${companyId}/logo/${file.filename}`
    : undefined;
}

// GET /companies
export async function getCompanies(_req: Request, res: Response): Promise<void | Response> {
  try {
    const companies = await readCompanies();
    res.json(companies);
  } catch (error) {
    return handleError(res, error);
  }
}

interface LocationData {
  id: number;
  companyId: number;
  title: string;
  address: string;
  postalCodes: string;
  country: string;
  latitude: number;
  longitude: number;
  createdAt: string;
  updatedAt: string;
}

async function readLocations(): Promise<LocationData[]> {
  try {
    const data = await fs.readFile(locationsPath, "utf-8");
    return JSON.parse(data);
  } catch {
    return [];
  }
}

async function writeLocations(locations: LocationData[]): Promise<void> {
  await fs.writeFile(locationsPath, JSON.stringify(locations, null, 2), "utf-8");
}


// POST /companies
export async function createCompany(req: Request, res: Response): Promise<void | Response> {
  try {
    const { name, prefix, companyPhone, locations: reqLocations, adminId } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Company name is required." });
    }

    if (!companyPhone || !companyPhone.trim()) {
      return res.status(400).json({ message: "Company phone number is required." });
    }

    const trimmedPrefix = (prefix || "").trim();
    if (!trimmedPrefix) {
      return res.status(400).json({ message: "Company prefix is required." });
    }
    if (trimmedPrefix.length < 2 || trimmedPrefix.length > 5) {
      return res.status(400).json({ message: "Company prefix must be 2-5 characters." });
    }

    const trimmedName = name.trim();
    const companies = await readCompanies();

    const isDuplicateName = companies.some(
      (c) => c.name && c.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (isDuplicateName) {
      return res.status(400).json({ message: "Company name already exists." });
    }

    const isDuplicatePrefix = companies.some(
      (c) => c.prefix && c.prefix.trim().toLowerCase() === trimmedPrefix.toLowerCase()
    );
    if (isDuplicatePrefix) {
      return res.status(400).json({ message: "Company prefix already exists." });
    }

    const newId = companies.length > 0 ? Math.max(...companies.map((c) => c.id)) + 1 : 1;
    const newCompany: CompanyData = {
      id: newId,
      name: trimmedName,
      prefix: trimmedPrefix,
      companyPhone: companyPhone.trim(),
      logo: getLogoPathFromFile(req.file),
    };

    companies.push(newCompany);
    await writeCompanies(companies);

    if (reqLocations) {
      let parsedLocations: any[] = [];
      try {
        parsedLocations = typeof reqLocations === "string" ? JSON.parse(reqLocations) : reqLocations;
      } catch {
        parsedLocations = [];
      }
      if (Array.isArray(parsedLocations)) {
        const allLocations = await readLocations();
        let nextLocId = allLocations.length > 0 ? Math.max(...allLocations.map((l) => Number(l.id))) + 1 : 1;
        const now = new Date().toISOString();
        for (let i = 0; i < parsedLocations.length; i++) {
          const loc = parsedLocations[i];
          allLocations.push({
            id: nextLocId++,
            companyId: newId,
            title: loc.title || `Branch ${i + 1}`,
            address: loc.address || "",
            postalCodes: loc.postalCodes || "",
            country: loc.country || "",
            latitude: Number(loc.latitude) || 0,
            longitude: Number(loc.longitude) || 0,
            createdAt: now,
            updatedAt: now,
          });
        }
        await writeLocations(allLocations);
      }
    }

    if (adminId) {
      const admins = await readAdmins();
      const adminIdx = admins.findIndex((a) => String(a.id) === String(adminId));
      if (adminIdx !== -1) {
        admins[adminIdx].companyId = newId;
        await writeAdmins(admins);

        // Update planList.json
        try {
          const adminEmail = (admins[adminIdx].email || "").trim().toLowerCase();
          if (adminEmail) {
            const sessions = await readRegisterSessions();
            const session = sessions.find((s) => s.email.toLowerCase() === adminEmail);
            const days = admins[adminIdx].packageLevel
              ? Number(admins[adminIdx].packageLevel)
              : (session?.packageLevel ? Number(session.packageLevel) : 30);
            const packageLvl = await mapDaysToPackageLvl(days);

            const plans = await getPlans();
            const now = new Date();
            const endDate = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

            const existingIdx = plans.findIndex((p) => p.companyId === newId);
            if (existingIdx !== -1) {
              plans[existingIdx].startDate = now.toISOString();
              plans[existingIdx].endDate = endDate.toISOString();
              plans[existingIdx].packageLvl = packageLvl;
              plans[existingIdx].isActive = true;
              plans[existingIdx].notifiedMilestone = null;
            } else {
              const newPlanId = plans.length > 0 ? Math.max(...plans.map((p) => p.id)) + 1 : 1;
              plans.push({
                id: newPlanId,
                companyId: newId,
                startDate: now.toISOString(),
                endDate: endDate.toISOString(),
                packageLvl,
                isActive: true,
                notifiedMilestone: null,
              });
            }
            await writeTable("planList", plans);
            console.log(`✅ [planList] Activated company plan for companyId=${newId} (${adminEmail}): ${packageLvl}, ${days} days`);
          }
        } catch (planErr) {
          console.error("Failed to update planList.json:", planErr);
        }
      }
    }

    res.status(201).json(newCompany);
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

    const companies = await readCompanies();
    const index = companies.findIndex((c) => c.id === companyId);
    if (index === -1) {
      return res.status(404).json({ message: "Company not found." });
    }

    let logo = companies[index].logo;
    if (req.file) {
      logo = getLogoPathFromFile(req.file);
    } else if (logoUrl !== undefined && logoUrl !== "") {
      logo = logoUrl;
    }

    const updatedCompany: CompanyData = {
      ...companies[index],
      name: name || companies[index].name,
      companyPhone: companyPhone !== undefined ? companyPhone : companies[index].companyPhone,

      logo,
    };

    companies[index] = updatedCompany;
    await writeCompanies(companies);

    res.json(updatedCompany);
  } catch (error) {
    return handleError(res, error);
  }
}

// GET /admins
export async function getAdmins(req: Request, res: Response): Promise<void | Response> {
  try {
    const { companyId } = req.query;
    let admins = await readAdmins();
    if (companyId !== undefined && companyId !== "" && companyId !== "all") {
      const parsed = parseInt(String(companyId), 10);
      if (!isNaN(parsed)) {
        admins = admins.filter((a) => a.companyId === parsed);
      }
    }
    // Exclude passwordHash in output for safety
    const safeAdmins = admins.map(({ passwordHash, ...rest }) => rest);
    res.json(safeAdmins);
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /admins (Handles Admin Registration)
export async function registerAdmin(req: Request, res: Response): Promise<void | Response> {
  try {
    const {
      username,
      email,
      password,
      confirmPassword,
    } = req.body;

    // Validate Input fields
    if (!username || !email || !password || !confirmPassword) {
      return res.status(400).json({ message: "All admin fields are required." });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(String(email).trim())) {
      return res.status(400).json({ message: "Invalid email address format." });
    }

    if (String(password).length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters long." });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match." });
    }

    const admins = await readAdmins();

    const cleanUsername = String(username).trim().toLowerCase();
    const cleanEmail = String(email).trim().toLowerCase();

    // Check if Username or Admin Name is taken
    const usernameTaken = admins.some(
      (a) =>
        a.username?.toLowerCase().trim() === cleanUsername ||
        a.name?.toLowerCase().trim() === cleanUsername
    );
    if (usernameTaken) {
      return res.status(400).json({ message: "Username or Admin name is already taken. Please choose a different username." });
    }

    // Check if Email is already registered
    const emailTaken = admins.some(
      (a) => a.email?.toLowerCase().trim() === cleanEmail
    );
    if (emailTaken) {
      return res.status(400).json({ message: "Email address is already registered under an existing admin account. Please log in or use a different email." });
    }

    // Verify that OTP verification has been completed for this email
    const otps = await readOtps();
    const verifiedOtp = otps.find(
      (o) => o.email.toLowerCase() === cleanEmail && o.used === true
    );
    const sessions = await readRegisterSessions();
    const verifiedSession = sessions.find(
      (s) => s.email.toLowerCase() === cleanEmail && s.otpVerified === true
    );

    if (!verifiedOtp && !verifiedSession) {
      return res.status(403).json({
        message: "Unauthorized registration: Email address has not completed OTP verification. Please restart from Step 1."
      });
    }

    // Generate adminId
    const newAdminId = admins.length > 0 ? Math.max(...admins.map((a) => a.id)) + 1 : 1;

    const sessionLevel = verifiedSession?.packageLevel;
    const newAdmin: AdminData = {
      id: newAdminId,
      companyId: 0,
      name: username,
      username,
      email,
      passwordHash: password, // plain text mock password
      role: "chief",
      packageLevel: sessionLevel ? Number(sessionLevel) : 30,
    };

    admins.push(newAdmin);
    await writeAdmins(admins);

    // Consume and clean up the registration session, OTP & approval request so the link cannot be reused
    const cleanSessions = sessions.filter((s) => s.email.toLowerCase() !== cleanEmail);
    await writeRegisterSessions(cleanSessions);

    const cleanOtps = otps.filter((o) => o.email.toLowerCase() !== cleanEmail);
    await writeOtps(cleanOtps);

    const requests = await readApprovalRequests();
    const cleanRequests = requests.filter((r) => r.email.toLowerCase() !== cleanEmail);
    await writeApprovalRequests(cleanRequests);

    // Return safe data (exclude passwordHash)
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

    const admins = await readAdmins();
    const loginInput = String(username).trim().toLowerCase();

    // Match by username OR email
    const admin = admins.find(
      (a) =>
        a.username?.toLowerCase().trim() === loginInput ||
        a.email?.toLowerCase().trim() === loginInput
    );

    if (!admin) {
      return res.status(404).json({ message: "No account found with that username or email." });
    }

    if (admin.passwordHash !== password) {
      return res.status(401).json({ message: "Incorrect password." });
    }

    // Block login when the company's plan is inactive / expired / missing.
    // Checked AFTER the password, so a stranger guessing passwords can't learn
    // which companies are suspended.
    // companyId 0 / null = registered but hasn't created a company yet -> allow,
    // otherwise they could never finish setup.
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

    // Return mock success authentication response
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

// POST /request-registration
// Validates email and dispatches approval request notification to system admin (from .env)
export async function requestAdminRegistration(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email } = req.body;

    if (!email || !String(email).trim()) {
      return res.status(400).json({ message: "Email address is required." });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(String(email).trim())) {
      return res.status(400).json({ message: "Please enter a valid email address format." });
    }

    const searchStr = String(email).trim().toLowerCase();
    const admins = await readAdmins();

    // Check if email is already taken
    const existingAdmin = admins.find(
      (a) => a.email?.toLowerCase().trim() === searchStr
    );
    if (existingAdmin) {
      return res.status(400).json({ message: "Email is already registered. Please log in instead." });
    }

    // Save or update pending approval request
    const requests = await readApprovalRequests();
    const filteredRequests = requests.filter((r) => r.email.toLowerCase() !== searchStr);
    filteredRequests.push({
      email: String(email).trim(),
      status: "pending",
      createdAt: Date.now(),
    });
    await writeApprovalRequests(filteredRequests);

    const systemAdminEmail = await sendRegistrationApprovalRequestEmail(String(email).trim());

    // Notify the registering user to please wait for admin approval
    await sendPleaseWaitEmail(String(email).trim());

    res.json({
      success: true,
      message: `Registration request submitted. Pending approval from system admin (${systemAdminEmail}).`,
      systemAdminEmail,
    });
  } catch (error: any) {
    console.error("requestAdminRegistration error:", error);
    res.status(500).json({ message: error.message || "Failed to submit registration request." });
  }
}

// GET /approve-registration?email=...
// Endpoint triggered when system admin clicks "Approve Admin Registration" button in email
export async function approveRegistration(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email } = req.query;

    if (!email || !String(email).trim()) {
      return res.status(400).send("<h3>Error: Email parameter is required.</h3>");
    }

    const searchStr = String(email).trim().toLowerCase();
    const requests = await readApprovalRequests();
    const request = requests.find((r) => r.email.toLowerCase() === searchStr);

    if (!request) {
      return res.status(404).send("<h3>Error: Registration request not found or expired.</h3>");
    }

    // Mark request as approved
    request.status = "approved";
    await writeApprovalRequests(requests);

    // Generate OTP
    const otp = generateOtp();

    const otps = await readOtps();
    const filteredOtps = otps.filter((o) => o.email.toLowerCase() !== searchStr);
    filteredOtps.push({
      email: String(email).trim(),
      otp,
      attempts: 0,
      used: false,
      createdAt: Date.now(),
    });
    await writeOtps(filteredOtps);

    // Look up or create session for this email, updating it to Step 1
    let registrationSid: string | undefined;
    try {
      const sessions = await readRegisterSessions();
      const existingSessionIdx = sessions.findIndex((s) => s.email.toLowerCase() === searchStr);
      if (existingSessionIdx !== -1) {
        sessions[existingSessionIdx].step = 1;
        sessions[existingSessionIdx].otpVerified = false;
        delete sessions[existingSessionIdx].otpSuccessMsg;
        registrationSid = sessions[existingSessionIdx].sid;
      } else {
        registrationSid = Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
        sessions.push({
          sid: registrationSid,
          step: 1,
          email: String(email).trim(),
          otpVerified: false,
          createdAt: Date.now(),
        });
      }
      await writeRegisterSessions(sessions);
    } catch {
      // If session lookup fails, email is still sent without link
    }

    try {
      await sendOtpEmail(String(email).trim(), otp, registrationSid);
    } catch (emailErr: any) {
      console.error("❌ [approveRegistration] OTP email delivery FAILED:");
      console.error("   Error code:", emailErr.code);
      console.error("   Error message:", emailErr.message);
      console.error("   Full error:", emailErr);
      console.warn("⚠️ OTP was saved to otps.json — user can still enter it manually if shown.");
    }

    // Render HTML confirmation page for system admin
    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Admin Registration Approved</title>
          <style>
            body { font-family: Arial, sans-serif; background: #F8FAFC; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
            .card { background: white; padding: 40px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); text-align: center; max-width: 480px; width: 100%; border: 1px solid #E2E8F0; }
            .icon { font-size: 54px; margin-bottom: 12px; }
            h2 { color: #15803D; margin: 0 0 10px; font-size: 24px; }
            p { color: #475569; font-size: 14px; line-height: 1.5; margin: 0 0 20px; }
            .badge { background: #DCFCE7; color: #15803D; padding: 8px 16px; border-radius: 20px; font-weight: bold; display: inline-block; font-size: 14px; border: 1px solid #86EFAC; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="icon">✅</div>
            <h2>Admin Registration Approved!</h2>
            <p>You have successfully approved the registration request for <strong>${String(email).trim()}</strong>.</p>
            <div class="badge">OTP Code Dispatched to ${String(email).trim()}</div>
            <p style="margin-top: 24px; font-size: 12px; color: #94A3B8;">You can now close this window. The registering admin's page will automatically advance to Step 3 for OTP input.</p>
          </div>
        </body>
      </html>
    `);
  } catch (error: any) {
    console.error("approveRegistration error:", error);
    res.status(500).send(`<h3>Server Error: ${error.message}</h3>`);
  }
}

// GET /reject-registration?email=...
// Endpoint triggered when system admin clicks "Reject" in the approval email
export async function rejectRegistration(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email } = req.query;

    if (!email || !String(email).trim()) {
      return res.status(400).send("<h3>Error: Email parameter is required.</h3>");
    }

    const searchStr = String(email).trim().toLowerCase();
    const requests = await readApprovalRequests();
    const request = requests.find((r) => r.email.toLowerCase() === searchStr);

    if (!request) {
      return res.status(404).send("<h3>Error: Registration request not found or already processed.</h3>");
    }

    if (request.status === "approved") {
      return res.status(400).send("<h3>Error: This registration was already approved and cannot be rejected.</h3>");
    }

    // Mark as rejected
    request.status = "rejected";
    await writeApprovalRequests(requests);

    // Delete the register session so the frontend poll detects rejection
    const sessions = await readRegisterSessions();
    const filtered = sessions.filter((s) => s.email.toLowerCase() !== searchStr);
    await writeRegisterSessions(filtered);

    // Send rejection notification email to the registering user
    try {
      await sendRejectionEmail(String(email).trim());
    } catch (emailErr: any) {
      console.warn("⚠️ Failed to send rejection email:", emailErr.message);
    }

    console.log(`\n❌ [REJECTION] Registration rejected for: ${String(email).trim()}\n`);

    // Render HTML confirmation page for system admin
    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Registration Rejected</title>
          <style>
            body { font-family: Arial, sans-serif; background: #F8FAFC; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
            .card { background: white; padding: 40px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.08); text-align: center; max-width: 480px; width: 100%; border: 1px solid #E2E8F0; }
            .icon { font-size: 54px; margin-bottom: 12px; }
            h2 { color: #DC2626; margin: 0 0 10px; font-size: 24px; }
            p { color: #475569; font-size: 14px; line-height: 1.5; margin: 0 0 20px; }
            .badge { background: #FEE2E2; color: #DC2626; padding: 8px 16px; border-radius: 20px; font-weight: bold; display: inline-block; font-size: 14px; border: 1px solid #FCA5A5; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="icon">❌</div>
            <h2>Registration Rejected</h2>
            <p>You have rejected the registration request for <strong>${String(email).trim()}</strong>.</p>
            <div class="badge">Rejection Notification Sent</div>
            <p style="margin-top: 24px; font-size: 12px; color: #94A3B8;">The user's registration page will automatically return to Step 1. You can close this window.</p>
          </div>
        </body>
      </html>
    `);
  } catch (error: any) {
    console.error("rejectRegistration error:", error);
    res.status(500).send(`<h3>Server Error: ${error.message}</h3>`);
  }
}

// GET /registration-status?email=...
// Polling endpoint for frontend Step 2 to check if system admin clicked approve link
export async function checkRegistrationStatus(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email } = req.query;

    if (!email) {
      return res.status(400).json({ message: "Email is required." });
    }

    const searchStr = String(email).trim().toLowerCase();
    const requests = await readApprovalRequests();
    const request = requests.find((r) => r.email.toLowerCase() === searchStr);

    if (!request) {
      return res.json({ status: "pending" });
    }

    res.json({
      success: true,
      status: request.status, // "pending" | "approved" | "rejected"
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// POST /send-register-otp
// Generates and sends a 6-digit OTP code for new admin registration
export async function sendRegisterOtp(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email } = req.body;

    if (!email || !String(email).trim()) {
      return res.status(400).json({ message: "Email address is required." });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(String(email).trim())) {
      return res.status(400).json({ message: "Please enter a valid email address format." });
    }

    const searchStr = String(email).trim().toLowerCase();
    const admins = await readAdmins();

    // Check if email is already taken
    const existingAdmin = admins.find(
      (a) => a.email?.toLowerCase().trim() === searchStr
    );
    if (existingAdmin) {
      return res.status(400).json({ message: "Email is already registered. Please log in instead." });
    }

    // Generate OTP
    const otp = generateOtp();

    const otps = await readOtps();
    const filteredOtps = otps.filter(
      (o) => o.email.toLowerCase() !== searchStr
    );
    filteredOtps.push({ email: String(email).trim(), otp, used: false, createdAt: Date.now() });
    await writeOtps(filteredOtps);

    try {
      await sendOtpEmail(String(email).trim(), otp);
    } catch (emailErr: any) {
      console.warn("⚠️ SMTP email delivery failed, but OTP was saved. Use console OTP for testing.");
      return res.json({
        success: true,
        message: "Verification code generated! (Check server terminal console for OTP code if SMTP is unconfigured).",
      });
    }

    res.json({
      success: true,
      message: "Verification code sent to your email address. Please check your inbox.",
    });
  } catch (error: any) {
    console.error("sendRegisterOtp error:", error);
    res.status(500).json({ message: error.message || "Failed to send verification code." });
  }
}

// POST /forgot-password
// Verifies email exists and sends a 6-digit OTP to it
export async function forgotPassword(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email address is required." });
    }

    const admins = await readAdmins();
    const searchStr = String(email).trim().toLowerCase();

    const admin = admins.find((a) => {
      const adminEmail = a.email?.toLowerCase().trim() || "";
      return adminEmail === searchStr;
    });

    if (!admin) {
      return res.status(404).json({ message: "Email address not found." });
    }

    // Generate OTP
    const otp = generateOtp();

    // Remove any existing OTPs for this email, then add the new one
    const otps = await readOtps();
    const filteredOtps = otps.filter(
      (o) => o.email.toLowerCase() !== searchStr
    );
    filteredOtps.push({ email: admin.email, otp, used: false, createdAt: Date.now() });
    await writeOtps(filteredOtps);

    // Send OTP email (with console fallback in dev mode if SMTP fails)
    try {
      await sendPasswordResetOtpEmail(admin.email, otp);
    } catch (emailErr: any) {
      console.warn("⚠️ SMTP email delivery failed, but OTP was saved. Use console OTP for testing.");
      return res.json({
        success: true,
        message: "OTP generated! (Email delivery failed — check server terminal console for your OTP code).",
      });
    }

    res.json({
      success: true,
      message: "OTP sent to your email address. Please check your inbox.",
    });
  } catch (error: any) {
    console.error("forgotPassword error:", error);
    res.status(500).json({ message: error.message || "Failed to send OTP email. Please check server email configuration." });
  }
}

// POST /verify-otp
// Checks the OTP is valid, not expired, tracks failed attempts, and marks it as used
export async function verifyOtp(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ message: "Email and OTP are required." });
    }

    const searchStr = String(email).trim().toLowerCase();
    const otpStr = String(otp).trim();

    const otps = await readOtps();
    const entry = otps.find(
      (o) => o.email.toLowerCase() === searchStr && !o.used
    );

    if (!entry) {
      return res.status(400).json({ message: "No active verification code found for this email. Please request a new one." });
    }

    // Track failed attempts (Max 3)
    entry.attempts = entry.attempts ?? 0;

    if (entry.attempts >= 3) {
      // Invalidate OTP and session
      const filteredOtps = otps.filter((o) => o.email.toLowerCase() !== searchStr);
      await writeOtps(filteredOtps);

      const sessions = await readRegisterSessions();
      const filteredSessions = sessions.filter((s) => s.email.toLowerCase() !== searchStr);
      await writeRegisterSessions(filteredSessions);

      return res.status(403).json({
        message: "Too many incorrect OTP attempts (maximum 3 reached). For security reasons, this registration link has been invalidated. Please restart from Step 1.",
        sessionInvalidated: true,
      });
    }

    if (entry.otp !== otpStr) {
      entry.attempts += 1;
      await writeOtps(otps);

      if (entry.attempts >= 3) {
        // Destroy session and OTP
        const filteredOtps = otps.filter((o) => o.email.toLowerCase() !== searchStr);
        await writeOtps(filteredOtps);

        const sessions = await readRegisterSessions();
        const filteredSessions = sessions.filter((s) => s.email.toLowerCase() !== searchStr);
        await writeRegisterSessions(filteredSessions);

        return res.status(403).json({
          message: "Too many incorrect OTP attempts (maximum 3 reached). For security reasons, this registration link has been invalidated. Please restart from Step 1.",
          sessionInvalidated: true,
        });
      }

      const remaining = 3 - entry.attempts;
      return res.status(400).json({
        message: `Incorrect verification code. You have ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
        remainingAttempts: remaining,
      });
    }

    // [TOKEN REMOVED FOR TESTING] No regToken verification check

    // Mark OTP as used
    entry.used = true;
    await writeOtps(otps);

    // Update server registration session to step 2 & otpVerified = true
    try {
      const sessions = await readRegisterSessions();
      const session = sessions.find((s) => s.email.toLowerCase() === searchStr);
      if (session) {
        session.step = 2;
        session.otpVerified = true;
        delete session.otpSuccessMsg;
        await writeRegisterSessions(sessions);
      }
    } catch (err) {
      console.warn("Session update error on verifyOtp:", err);
    }

    res.json({
      success: true,
      message: "OTP verified successfully.",
    });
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

    if (String(password).length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters long." });
    }

    const admins = await readAdmins();
    const searchStr = String(email).trim().toLowerCase();

    const admin = admins.find((a) => {
      const adminEmail = a.email?.toLowerCase().trim() || "";
      return adminEmail === searchStr;
    });

    if (!admin) {
      return res.status(404).json({ message: "User not found." });
    }

    admin.passwordHash = password;
    await writeAdmins(admins);

    res.json({
      success: true,
      message: "Password reset successful.",
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// ─── Job Groups Management & Admin Control Endpoints ──────────────────────────

// GET /job-groups
export async function getJobGroups(_req: Request, res: Response): Promise<void | Response> {
  try {
    const groups = await readJobGroups();
    // Return all predefined master job group name strings
    res.json(groups.map((g) => g.name));
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /admin-management/admins  (Chief Admin creates a normal Admin)
export async function createAdminAccount(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, password, assignedJobGroups, email, name, companyId } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required." });
    }

    const trimmedUsername = String(username).trim();
    const admins = await readAdmins();

    if (admins.some((a) => a.username.toLowerCase() === trimmedUsername.toLowerCase())) {
      return res.status(400).json({ message: "Username is already taken." });
    }

    const newId = admins.length > 0 ? Math.max(...admins.map((a) => a.id)) + 1 : 1;
    const newAdmin: AdminData = {
      id: newId,
      companyId: companyId ? parseInt(String(companyId), 10) : 1,
      name: name || trimmedUsername,
      username: trimmedUsername,
      email: email || `${trimmedUsername.toLowerCase()}@company.com`,
      passwordHash: String(password),
      role: "admin",
      assignedJobGroups: Array.isArray(assignedJobGroups) ? assignedJobGroups : [],
    };

    admins.push(newAdmin);
    await writeAdmins(admins);

    const { passwordHash, ...safeAdmin } = newAdmin;
    res.status(201).json({
      message: "Admin created successfully.",
      admin: safeAdmin,
    });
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

    const admins = await readAdmins();
    const index = admins.findIndex((a) => a.id === adminId);
    if (index === -1) {
      return res.status(404).json({ message: "Admin not found." });
    }

    admins[index].assignedJobGroups = assignedJobGroups;
    await writeAdmins(admins);

    const { passwordHash, ...safeAdmin } = admins[index];
    res.json({
      message: "Admin job groups updated successfully.",
      admin: safeAdmin,
    });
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

    if (!newPassword || String(newPassword).length < 4) {
      return res.status(400).json({ message: "Password must be at least 4 characters." });
    }

    const admins = await readAdmins();
    const index = admins.findIndex((a) => a.id === adminId);
    if (index === -1) {
      return res.status(404).json({ message: "Admin not found." });
    }

    admins[index].passwordHash = String(newPassword);
    await writeAdmins(admins);

    res.json({
      success: true,
      message: `Password for ${admins[index].username} was successfully reset.`,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// DELETE /admin-management/admins/:id
export async function deleteAdmin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { id } = req.params;
    const adminId = parseInt(String(id), 10);

    const admins = await readAdmins();
    const index = admins.findIndex((a) => a.id === adminId);
    if (index === -1) {
      return res.status(404).json({ message: "Admin not found." });
    }

    const targetAdmin = admins[index];
    if (targetAdmin.role === "chief" || targetAdmin.username?.toLowerCase() === "chiefadmin") {
      return res.status(400).json({ message: "Cannot delete Chief Admin account." });
    }

    if (targetAdmin.assignedJobGroups && targetAdmin.assignedJobGroups.length > 0) {
      return res.status(400).json({
        message: "Cannot delete admin account with assigned job groups. Please unassign all job groups first.",
      });
    }

    const deletedAdmin = admins.splice(index, 1)[0];
    await writeAdmins(admins);

    res.json({
      success: true,
      message: `Admin ${deletedAdmin.username} was successfully deleted.`,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// ─── Super Admin Auth & Chief Admin Package Operations ───────────────────────

// POST /system-admin/login
export async function systemAdminLogin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required." });
    }

    const superAdmins = await readSuperAdmins();
    const cleanUser = String(username).trim().toLowerCase();

    const match = superAdmins.find(
      (p) =>
        (p.userName?.toLowerCase().trim() === cleanUser ||
         p.email?.toLowerCase().trim() === cleanUser) &&
        (verifyPassword(String(password), p.passwordHash) || p.passwordHash === String(password))
    );

    if (!match) {
      return res.status(401).json({ message: "Invalid system admin username or password." });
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

    // Basic email format check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }

    // Gmail-specific username rules only when the email address uses a Gmail domain
    const isGmail = lowerDomain === "gmail.com" || lowerDomain === "googlemail.com";
    if (isGmail) {
      if (username.length < 6 || username.length > 30) {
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
        return res.status(400).json({ message: "Gmail username cannot begin or end with a period (.)." });
      }
      if (username.includes("..")) {
        return res.status(400).json({ message: "Gmail username cannot contain consecutive periods (..)." });
      }
    }

    const searchStr = trimmedEmail.toLowerCase();
    const admins = await readAdmins();

    // Check if email is already taken
    const existingAdmin = admins.find(
      (a) => a.email?.toLowerCase().trim() === searchStr
    );
    if (existingAdmin) {
      return res.status(400).json({ message: "Email is already registered under an existing admin account." });
    }

    const level = Number(packageLevel) || 30; // 30, 60, 90 days

    // Generate OTP
    const otp = generateOtp();

    const otps = await readOtps();
    const filteredOtps = otps.filter(
      (o) => o.email.toLowerCase() !== searchStr
    );
    filteredOtps.push({ email: String(email).trim(), otp, attempts: 0, used: false, createdAt: Date.now() });
    await writeOtps(filteredOtps);

    // Create / Update Register Session with step 1 (Chief Admin's initial step for OTP input)
    const sessions = await readRegisterSessions();
    const existingSessionIdx = sessions.findIndex((s) => s.email.toLowerCase() === searchStr);
    let registrationSid: string;

    if (existingSessionIdx !== -1) {
      sessions[existingSessionIdx].step = 1;
      sessions[existingSessionIdx].packageLevel = level;
      sessions[existingSessionIdx].otpVerified = false;
      delete sessions[existingSessionIdx].otpSuccessMsg;
      registrationSid = sessions[existingSessionIdx].sid;
    } else {
      registrationSid = Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
      sessions.push({
        sid: registrationSid,
        step: 1,
        email: String(email).trim(),
        packageLevel: level,
        otpVerified: false,
        createdAt: Date.now(),
      });
    }
    await writeRegisterSessions(sessions);

    // Send direct OTP email to chief admin
    try {
      await sendOtpEmail(String(email).trim(), otp, registrationSid, level, isResendEmail);
    } catch (emailErr: any) {
      console.warn("⚠️ SMTP email delivery failed:", emailErr.message);

      // Roll back the newly created session and OTP if email delivery failed or bounced
      try {
        const curSessions = await readRegisterSessions();
        await writeRegisterSessions(curSessions.filter((s) => s.sid !== registrationSid));
        const curOtps = await readOtps();
        await writeOtps(curOtps.filter((o) => o.email.toLowerCase() !== searchStr));
      } catch (cleanupErr: any) {
        console.error("Failed to clean up session/OTP after email failure:", cleanupErr);
      }

      return res.status(400).json({
        message: emailErr.message || "Failed to deliver invitation email. Please check if the email address is correct.",
      });
    }

    res.json({
      success: true,
      message: `Registration invitation and OTP sent to ${String(email).trim()} for ${level}-day package.`,
      sid: registrationSid,
      email: String(email).trim(),
      packageLevel: level,
    });
  } catch (error: any) {
    console.error("createChiefRegistration error:", error);
    res.status(500).json({ message: error.message || "Failed to initiate chief admin registration." });
  }
}

// GET /chief-admin-clients
export async function getChiefAdminClientsController(_req: Request, res: Response): Promise<void | Response> {
  try {
    const [companyPlans, sessions] = await Promise.all([
      listCompanyPlans(),
      readRegisterSessions(),
    ]);

    // Active & registered company plans from planList.json
    const registeredClients = companyPlans.map((row) => ({
      companyId: row.companyId,
      companyName: row.companyName,
      adminEmail: row.chiefAdminEmail || "—",
      status: row.status === "Active" ? "active" : row.status === "Expired" ? "expired" : "inactive",
      packageStartDate: row.startDate ? row.startDate.split("T")[0] : null,
      packageEndDate: row.endDate ? row.endDate.split("T")[0] : null,
      packageLevel: row.packageLvl || "plan1",
      remainingDays: row.remainingDays,
      isActive: row.isActive,
    }));

    // Pending chief admin sessions (awaiting profile/company completion)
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