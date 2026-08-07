import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import type { Request, Response } from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve absolute paths to models data folder
const companiesPath = path.resolve(__dirname, "../models/data/companies.json");
const adminsPath = path.resolve(__dirname, "../models/data/admins.json");

export interface CompanyData {
  id: number;
  name: string;
  phoneNumber?: string;
  companyPhone?: string;
  logo?: string;
}

export interface AdminData {
  id: number;
  companyId: number | null;
  name: string;
  username: string;
  email: string;
  passwordHash: string;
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

function getLogoPathFromFile(file?: Express.Multer.File): string {
  return file ? `/images/${file.filename}` : "";
}

// GET /companies
export async function getCompanies(_req: Request, res: Response): Promise<void> {
  try {
    const companies = await readCompanies();
    res.json(companies);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// POST /companies
export async function createCompany(req: Request, res: Response): Promise<void | Response> {
  try {
    const { name, phoneNumber } = req.body;
    if (!name) {
      return res.status(400).json({ message: "Company name is required." });
    }

    const companies = await readCompanies();
    const newId = companies.length > 0 ? Math.max(...companies.map((c) => c.id)) + 1 : 1;
    const newCompany: CompanyData = {
      id: newId,
      name,
      phoneNumber: phoneNumber || "",
      logo: getLogoPathFromFile(req.file),
    };

    companies.push(newCompany);
    await writeCompanies(companies);

    res.status(201).json(newCompany);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// PUT /companies/:id
export async function updateCompany(req: Request, res: Response): Promise<void | Response> {
  try {
    const { id } = req.params;
    const { name, phoneNumber, logoUrl } = req.body;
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
      phoneNumber: phoneNumber !== undefined ? phoneNumber : companies[index].phoneNumber,
      companyPhone: phoneNumber !== undefined ? phoneNumber : companies[index].companyPhone,
      logo,
    };

    companies[index] = updatedCompany;
    await writeCompanies(companies);

    res.json(updatedCompany);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// GET /admins
export async function getAdmins(_req: Request, res: Response): Promise<void> {
  try {
    const admins = await readAdmins();
    // Exclude passwordHash in output for safety
    const safeAdmins = admins.map(({ passwordHash, ...rest }) => rest);
    res.json(safeAdmins);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// POST /admins (Handles Admin Registration)
export async function registerAdmin(req: Request, res: Response): Promise<void | Response> {
  try {
    const {
      companyType,
      companyId,
      companyName,
      phoneNumber,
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
    const companies = await readCompanies();

    // Check if Username or Email is taken
    const usernameTaken = admins.some(
      (a) => a.username?.toLowerCase() === String(username).toLowerCase()
    );
    if (usernameTaken) {
      return res.status(400).json({ message: "Username is already taken." });
    }

    const emailTaken = admins.some(
      (a) => a.email?.toLowerCase() === String(email).toLowerCase()
    );
    if (emailTaken) {
      return res.status(400).json({ message: "Email is already registered." });
    }

    let finalCompanyId: number | null = null;

    if (companyType === "existing") {
      if (!companyId) {
        return res.status(400).json({ message: "Please select an existing company." });
      }
      const companyExists = companies.some((c) => c.id === parseInt(String(companyId)));
      if (!companyExists) {
        return res.status(404).json({ message: "Selected company does not exist." });
      }
      finalCompanyId = parseInt(String(companyId));
    } else if (companyType === "new") {
      if (!companyName) {
        return res.status(400).json({ message: "Company name is required for new companies." });
      }

      const companyExists = companies.some(
        (c) => c.name.toLowerCase().trim() === String(companyName).toLowerCase().trim()
      );
      if (companyExists) {
        return res.status(400).json({ message: "Company name already exists." });
      }

      // Generate companyId
      const newCompanyId = companies.length > 0 ? Math.max(...companies.map((c) => c.id)) + 1 : 1;
      const newCompany: CompanyData = {
        id: newCompanyId,
        name: companyName,
        phoneNumber: phoneNumber || "",
        logo: getLogoPathFromFile(req.file),
      };

      companies.push(newCompany);
      await writeCompanies(companies);
      finalCompanyId = newCompanyId;
    } else {
      return res.status(400).json({ message: "Invalid company specification type." });
    }

    // Generate adminId
    const newAdminId = admins.length > 0 ? Math.max(...admins.map((a) => a.id)) + 1 : 1;
    const newAdmin: AdminData = {
      id: newAdminId,
      companyId: finalCompanyId,
      name: username,
      username,
      email,
      passwordHash: password, // plain text mock password
    };

    admins.push(newAdmin);
    await writeAdmins(admins);

    // Return safe data (exclude passwordHash)
    const { passwordHash, ...safeAdmin } = newAdmin;
    res.status(201).json({
      message: "Admin registered successfully.",
      admin: safeAdmin,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// POST /login
export async function loginAdmin(req: Request, res: Response): Promise<void | Response> {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required." });
    }

    const admins = await readAdmins();
    const admin = admins.find(
      (a) => a.username?.toLowerCase() === String(username).toLowerCase()
    );

    if (!admin) {
      return res.status(404).json({ message: "Username does not exist." });
    }

    if (admin.passwordHash !== password) {
      return res.status(401).json({ message: "Incorrect password." });
    }

    // Return mock success authentication response
    const { passwordHash, ...safeAdmin } = admin;
    res.json({
      success: true,
      message: "Login successful.",
      admin: safeAdmin,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}

// POST /forgot-password
export async function forgotPassword(req: Request, res: Response): Promise<void | Response> {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email address or username is required." });
    }

    const admins = await readAdmins();
    const searchStr = String(email).trim().toLowerCase();

    // Find admin by exact email only
    const admin = admins.find((a) => {
      const adminEmail = a.email?.toLowerCase().trim() || "";
      return adminEmail === searchStr;
    });

    if (!admin) {
      return res.status(404).json({ message: "Email address not found." });
    }

    res.json({
      success: true,
      message: "User verified. You can now reset your password.",
      email: admin.email,
      username: admin.username,
    });
  } catch (error: any) {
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
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
}
