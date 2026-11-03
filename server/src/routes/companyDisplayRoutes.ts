import express from "express";
import {
	listCompaniesPublic,
	getCompanyPublic,
	getCompanyDisplay,
	saveCompanyDisplay,
} from "../controllers/companyDisplayController.js";

const router = express.Router();

// Public: user applicants view company lists
router.get("/public", listCompaniesPublic);
router.get("/public/:id", getCompanyPublic);

//Chief admin: company display tag where admin can choose which data to show to users
router.get("/:id", getCompanyDisplay);
router.put("/:id", saveCompanyDisplay);

export default router;
