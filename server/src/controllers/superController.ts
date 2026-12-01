import type { Request, Response } from "express";
import { handleError } from "../utils/errorResponse.js";
import { listCompanyPlans, companyExists, getCompanyPlanRow } from "../services/superService.js";
import { updatePlan, ServiceError, getPackagePlans } from "../services/PlanService.js";

// Dashboard data changes often, so the browser must not cache it.
const NO_CACHE = "no-store, no-cache, must-revalidate";

// GET /api/super/package-plans
export async function listPackagePlans(_req: Request, res: Response): Promise<void | Response> {
  try {
    res.setHeader("Cache-Control", NO_CACHE);
    res.json(await getPackagePlans());
  } catch (error) {
    return handleError(res, error);
  }
}

// GET /api/super/companies
export async function getCompanyPlans(_req: Request, res: Response): Promise<void | Response> {
  try {
    res.setHeader("Cache-Control", NO_CACHE);
    res.json(await listCompanyPlans());
  } catch (error) {
    return handleError(res, error);
  }
}

// PATCH /api/super/companies/:companyId/plan
// body (all optional, any combination): { isActive, addDays, packageLvl }
export async function updateCompanyPlan(req: Request, res: Response): Promise<void | Response> {
  try {
    const companyId = parseInt(String(req.params.companyId), 10);
    if (isNaN(companyId)) {
      return res.status(400).json({ message: "Invalid company id." });
    }
    if (!(await companyExists(companyId))) {
      return res.status(404).json({ message: "Company not found." });
    }

    const { isActive, addDays, packageLvl } = req.body;
    await updatePlan(companyId, { isActive, addDays, packageLvl });

    res.json(await getCompanyPlanRow(companyId));
  } catch (error) {
    if (error instanceof ServiceError) {
      return res.status(error.status).json({ message: error.message });
    }
    return handleError(res, error);
  }
}