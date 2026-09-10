import express from "express";
import { uploadCompanyImages } from "../middleware/uploadMiddleware.js";
import { uploadCompanyImagesController, deleteCompanyImageController } from "../controllers/companyImageController.js";
import { getCompany } from "../controllers/companyController.js"

const router = express.Router();
router.get("/:id", getCompany);
router.post("/:id/images", uploadCompanyImages, uploadCompanyImagesController);
router.delete("/:id/images", deleteCompanyImageController);

export default router;