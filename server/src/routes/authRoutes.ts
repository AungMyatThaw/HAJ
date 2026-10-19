import express from "express";
import {
  getCompanies,
  createCompany,
  updateCompany,
  getAdmins,
  registerAdmin,
  loginAdmin,
  sendRegisterOtp,
  requestAdminRegistration,
  approveRegistration,
  rejectRegistration,
  checkRegistrationStatus,
  forgotPassword,
  verifyOtp,
  resetPassword,
  saveRegisterSession,
  getRegisterSession,
  deleteRegisterSession,
  getRegisterSessionByEmail,
  getJobGroups,
  createAdminAccount,
  updateAdminJobGroups,
  resetAdminPassword,
  deleteAdmin,
  systemAdminLogin,
  createChiefRegistration,
  getChiefAdminClientsController,
} from "../controllers/authController.js";
import { uploadCompanyLogo } from "../middleware/uploadMiddleware.js";

const router = express.Router();

// Define routes
router.get("/companies", getCompanies);
router.post("/companies", uploadCompanyLogo, createCompany);
router.put("/companies/:id", uploadCompanyLogo, updateCompany);
router.get("/admins", getAdmins);
router.post("/admins", uploadCompanyLogo, registerAdmin);
router.post("/login", loginAdmin);
router.post("/request-registration", requestAdminRegistration);
router.get("/approve-registration", approveRegistration);
router.get("/reject-registration", rejectRegistration);
router.get("/registration-status", checkRegistrationStatus);
router.post("/send-register-otp", sendRegisterOtp);
router.post("/forgot-password", forgotPassword);
router.post("/verify-otp", verifyOtp);
router.post("/reset-password", resetPassword);
router.post("/register-session", saveRegisterSession);
router.get("/register-session-by-email", getRegisterSessionByEmail);
router.get("/register-session/:sid", getRegisterSession);
router.delete("/register-session/:sid", deleteRegisterSession);

// System Admin & Chief Admin Client routes
router.post("/system-admin/login", systemAdminLogin);
router.post("/system-admin/create-chief-registration", createChiefRegistration);
router.get("/chief-admin-clients", getChiefAdminClientsController);

// Job Groups and Admin Management routes
router.get("/job-groups", getJobGroups);
router.post("/admin-management/admins", createAdminAccount);
router.put("/admin-management/admins/:id/job-groups", updateAdminJobGroups);
router.put("/admin-management/admins/:id/password", resetAdminPassword);
router.delete("/admin-management/admins/:id", deleteAdmin);

export default router;
