import express from "express";
import { uploadCompanyImages, uploadCompanyLogo, enforceCompanyImageLimit } from "../middleware/uploadMiddleware.js";
import { uploadCompanyImagesController, deleteCompanyImageController } from "../controllers/companyImageController.js";
import { getCompany, handleUpdateCompanyFull, addLocation, updateLocation, deleteLocation, getCompanyPlanInfo } from "../controllers/companyController.js";

const router = express.Router();
router.get("/:id/plan", getCompanyPlanInfo);
router.get("/:id", getCompany);
router.put("/:id", uploadCompanyLogo, handleUpdateCompanyFull);
router.post("/:id/images", uploadCompanyImages, enforceCompanyImageLimit, uploadCompanyImagesController);
router.delete("/:id/images", deleteCompanyImageController);
router.post("/:id/locations", addLocation);
router.put("/:id/locations/:locationId", updateLocation);
router.delete("/:id/locations/:locationId", deleteLocation);
export default router;