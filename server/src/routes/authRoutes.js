import express from "express";
import {
  getCompanies,
  createCompany,
  getAdmins,
  registerAdmin,
  loginAdmin,
  forgotPassword,
  resetPassword
} from "../controllers/authController.js";
import { uploadCompanyLogo } from "../middleware/uploadMiddleware.js";

const router = express.Router();

// Define routes (accessible as /api/auth/* or directly)
router.get("/companies", getCompanies);
router.post("/companies", uploadCompanyLogo, createCompany);
router.get("/admins", getAdmins);
router.post("/admins", uploadCompanyLogo, registerAdmin);
router.post("/login", loginAdmin);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);

export default router;
