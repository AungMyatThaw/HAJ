import { Router } from "express";
import { requireSuper } from "../middleware/requireSuper.js";
import { getCompanyPlans, updateCompanyPlan } from "../controllers/superController.js";

const router = Router();

// No login route here: super admin login is built separately.
// requireSuper is the single place their login plugs in.
router.get("/companies", requireSuper, getCompanyPlans);
router.patch("/companies/:companyId/plan", requireSuper, updateCompanyPlan);

export default router;