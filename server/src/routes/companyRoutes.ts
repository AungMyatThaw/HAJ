import express from "express";
import { uploadCompanyImages, uploadCompanyLogo } from "../middleware/uploadMiddleware.js";
import { uploadCompanyImagesController, deleteCompanyImageController } from "../controllers/companyImageController.js";
import { getCompany, handleUpdateCompanyFull } from "../controllers/companyController.js";

const router = express.Router();
router.get("/:id", getCompany);
router.put("/:id", uploadCompanyLogo, handleUpdateCompanyFull);
router.post("/:id/images", uploadCompanyImages, uploadCompanyImagesController);
router.delete("/:id/images", deleteCompanyImageController);

export default router;