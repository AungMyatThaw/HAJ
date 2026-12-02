import type { Request, Response } from "express";
import { AppError, handleError } from "../utils/errorResponse.js";
import {
  getCompanyById,
  updateCompanyFull,
  addCompanyLocation,
  deleteCompanyLocation,
} from "../services/companyService.js";
import {
  setCompanyDescription,
  MAX_DESCRIPTION_LENGTH,
} from "../services/companyDescriptionService.js";
import { updateLocationAddress } from "../services/locationService.js";
import { getPlanForCompany, getPackagePlans } from "../services/PlanService.js";

// Milliseconds in one day (24 * 60 * 60 * 1000).
const MS_PER_DAY = 86400000;

// Plan length in days, used when the company's plan name matches no package plan.
const DEFAULT_PLAN_DAYS = 30;

function getLogoPathFromFile(
  file?: Express.Multer.File,
  companyId?: string
): string | undefined {
  return file && companyId
    ? `/uploads/companies/${companyId}/logo/${file.filename}`
    : undefined;
}

export async function getCompany(req: Request, res: Response) {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const company = await getCompanyById(id);
    if (!company) {
      return res.status(404).json({ message: "Company not found" });
    }

    res.json(company);
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleUpdateCompanyFull(req: Request, res: Response) {
  try {
    const id = String(req.params.id);
    const { name, companyPhone } = req.body;
    const rawDescription = req.body.description;

    // Check the description first, so a bad one doesn't leave a half-saved update
    if (rawDescription !== undefined) {
      if (typeof rawDescription !== "string" || rawDescription.length > MAX_DESCRIPTION_LENGTH) {
        return res.status(400).json({
          error: `Company description must be text of at most ${MAX_DESCRIPTION_LENGTH} characters.`,
        });
      }
    }

    const updated = await updateCompanyFull(id, {
      name,
      companyPhone,
      logo: getLogoPathFromFile(req.file, id),
    });

    if (!updated) {
      return res.status(404).json({ error: "Company not found." });
    }

    if (typeof rawDescription === "string") {
      await setCompanyDescription(id, rawDescription);
      const fresh = await getCompanyById(id);
      return res.json(fresh ?? updated);
    }

    return res.json(updated);
  } catch (err) {
    console.error("handleUpdateCompanyFull error:", err);
    return res.status(500).json({ error: "Failed to update company profile." });
  }
}

export async function addLocation(req: Request, res: Response) {
  try {
    const companyId = String(req.params.id);

    const {
      title,
      displayAddress,
      address,
      postalCodes,
      country,
      latitude,
      longitude,
    } = req.body;

    if (!displayAddress || !String(displayAddress).trim()) {
      return res.status(400).json({ error: "displayAddress is required." });
    }

    const location = await addCompanyLocation(companyId, {
      title,
      displayAddress: String(displayAddress).trim(),
      address: address || undefined,
      postalCodes,
      country,
      latitude: latitude !== undefined ? Number(latitude) : undefined,
      longitude: longitude !== undefined ? Number(longitude) : undefined,
    });

    if (!location) {
      return res.status(404).json({
        error: "Company not found.",
      });
    }

    return res.status(201).json(location);
  } catch (error) {
    console.error("addLocation error:", error);

    return res.status(500).json({
      error: "Failed to add company location.",
    });
  }
}

export async function updateLocation(req: Request, res: Response) {
  try {
    const companyId = parseInt(String(req.params.id), 10);
    const locationId = parseInt(String(req.params.locationId), 10);
    const displayAddress =
      typeof req.body.displayAddress === "string" ? req.body.displayAddress.trim() : "";

    if (!displayAddress) {
      return res.status(400).json({ error: "displayAddress is required." });
    }

    const updated = await updateLocationAddress(companyId, locationId, displayAddress);
    if (!updated) {
      return res.status(404).json({ error: "Location not found." });
    }

    return res.json(updated);
  } catch (error) {
    console.error("updateLocation error:", error);
    return res.status(500).json({ error: "Failed to update company location." });
  }
}

export async function deleteLocation(req: Request, res: Response) {
  try {
    const companyId = String(req.params.id);
    const locationId = String(req.params.locationId);

    const success = await deleteCompanyLocation(companyId, locationId);

    if (!success) {
      return res.status(404).json({
        error: "Location not found.",
      });
    }

    return res.status(200).json({ message: "Location deleted." });
  } catch (error: unknown) {
    console.error("deleteLocation error:", error);

    const message = error instanceof Error ? error.message : "Failed to delete company location.";
    // The service throws AppError(409) for "last location" and "used by a job".
    const status = error instanceof AppError ? error.statusCode : 500;

    return res.status(status).json({ error: message });
  }
}

// GET /api/companies/:id/plan — returns active plan info for a company (public, read-only)
export async function getCompanyPlanInfo(req: Request, res: Response) {
  try {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");

    const companyId = Number(req.params.id);
    if (!Number.isInteger(companyId) || companyId <= 0) {
      return res.status(400).json({ message: "Invalid company id." });
    }
    const plan = await getPlanForCompany(companyId);
    if (!plan) {
      return res.json({ hasPlan: false });
    }
    const parseCalendarDate = (val: string | null | undefined) => {
      if (!val) return null;
      const m = String(val).match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (m) {
        return Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
      }
      const d = new Date(val);
      return isNaN(d.getTime()) ? null : Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    };
    const now = new Date();
    const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const endUTC = parseCalendarDate(plan.endDate);
    // An expired plan has 0 days left (not a positive number).
    const daysLeft = endUTC !== null ? Math.max(0, Math.round((endUTC - todayUTC) / MS_PER_DAY)) : 0;

    const packagePlans = await getPackagePlans();
    const matchedPlan = packagePlans.find(
      (p) => p.packageLvl.toLowerCase().replace(/\s+/g, "") === (plan.packageLvl ?? "").toLowerCase().replace(/\s+/g, "")
    );
    const totalDays = matchedPlan ? matchedPlan.days : DEFAULT_PLAN_DAYS;

    return res.json({
      hasPlan: true,
      packageLvl: plan.packageLvl,
      isActive: plan.isActive,
      daysLeft,
      endDate: plan.endDate,
      startDate: plan.startDate,
      totalDays,
    });
  } catch (error) {
    handleError(res, error);
  }
}