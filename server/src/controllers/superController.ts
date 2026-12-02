import type { Request, Response } from "express";
import { handleError, statusOf } from "./errorResponse.js";
import { DomainError } from "../domain/errors.js";
import {
  listCompanyPlans,
  companyExists,
  getCompanyPlanRow,
  deleteCompany,
} from "../services/superService.js";
import { checkAndSendExpirationNotifications } from "../services/expirationNotifier.js";
import { updatePlan, getPackagePlans } from "../services/PlanService.js";

// Dashboard data changes often, so the browser must not cache it.
const NO_CACHE = "no-store, no-cache, must-revalidate";

// GET /api/super/package-plans
export async function listPackagePlans(_req: Request, res: Response): Promise<void | Response> {
  try {
    res.setHeader("Cache-Control", NO_CACHE);
    res.json(await getPackagePlans());
  } catch (error) {
    return handleError({ res, error });
  }
}

// GET /api/super/companies
export async function getCompanyPlans(_req: Request, res: Response): Promise<void | Response> {
  try {
    res.setHeader("Cache-Control", NO_CACHE);
    res.json(await listCompanyPlans());
  } catch (error) {
    return handleError({ res, error });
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
    await updatePlan({ companyId, changes: { isActive, addDays, packageLvl } });

    res.json(await getCompanyPlanRow(companyId));
  } catch (error) {
    return handleError({ res, error });
  }
}

// POST /api/super/check-expiration-notifications
export async function runExpirationCheck(_req: Request, res: Response): Promise<void> {
  try {
    const result = await checkAndSendExpirationNotifications();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ message: err.message || "Failed to run expiration check." });
  }
}

// DELETE /api/super/companies/:companyId
export async function deleteCompanyPermanently(req: Request, res: Response): Promise<void> {
  const companyId = Number(req.params.companyId);
  if (!Number.isInteger(companyId)) {
    res.status(400).json({ message: "Invalid company id." });
    return;
  }

  try {
    await deleteCompany(companyId);
    res.status(204).send();
  } catch (err) {
    // 404 (not found) and 409 (not expired long enough) come from the service.
    if (err instanceof DomainError) {
      res.status(statusOf(err)).json({ message: err.message });
      return;
    }
    console.log(err);
    res.status(500).json({ message: "Delete failed." });
  }
}
