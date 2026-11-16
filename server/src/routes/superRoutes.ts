import { Router } from "express";
import { requireSuper } from "../middleware/requireSuper.js";
import { getCompanyPlans, updateCompanyPlan, listPackagePlans } from "../controllers/superController.js";
import { deleteCompany } from "../services/superService.js";
import { ServiceError } from "../services/PlanService.js";
import { checkAndSendExpirationNotifications } from "../services/expirationNotifier.js";

const router = Router();

// Package level plans (public or super dashboard)
router.get("/package-plans", listPackagePlans);

// Trigger or verify expiration notification check
router.post("/check-expiration-notifications", requireSuper, async (_req, res) => {
  try {
    const result = await checkAndSendExpirationNotifications();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ message: err.message || "Failed to run expiration check." });
  }
});

// No login route here: super admin login is built separately.
// requireSuper is the single place their login plugs in.
router.get("/companies", requireSuper, getCompanyPlans);
router.patch("/companies/:companyId/plan", requireSuper, updateCompanyPlan);

// Permanent delete. The service enforces the 365-day rule and removes all company data.
router.delete("/companies/:companyId", requireSuper, async (req, res) => {
  const companyId = Number(req.params.companyId);
  if (!Number.isInteger(companyId)) {
    res.status(400).json({ message: "Invalid company id." });
    return;
  }

  try {
    await deleteCompany(companyId);
    res.status(204).send();
  } catch (err) {
    // 404 (not found) and 409 (not expired long enough) come from ServiceError
    if (err instanceof ServiceError) {
      res.status(err.status).json({ message: err.message });
      return;
    }
    console.log(err);
    res.status(500).json({ message: "Delete failed." });
  }
});

export default router;