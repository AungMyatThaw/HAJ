import { Router } from "express";
import { requireSuper } from "../middleware/requireSuper.js";
import {
  getCompanyPlans,
  updateCompanyPlan,
  listPackagePlans,
  runExpirationCheck,
  deleteCompanyPermanently,
} from "../controllers/superController.js";

const router = Router();

// Package level plans (public or super dashboard)
router.get("/package-plans", listPackagePlans);

// Trigger or verify expiration notification check
router.post("/check-expiration-notifications", requireSuper, runExpirationCheck);

// No login route here: super admin login is built separately.
// requireSuper is the single place their login plugs in.
router.get("/companies", requireSuper, getCompanyPlans);
router.patch("/companies/:companyId/plan", requireSuper, updateCompanyPlan);

// Permanent delete. The service enforces the 365-day rule and removes all company data.
router.delete("/companies/:companyId", requireSuper, deleteCompanyPermanently);

export default router;
