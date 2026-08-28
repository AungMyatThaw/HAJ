import express from "express";
import { storeApplicant, getApplicantsByJob, downloadCvsAsZip } from "../controllers/applicantController.js";
import {uploadApplicationCV} from "../middleware/uploadMiddleware.js"

const router = express.Router();

router.post("/", uploadApplicationCV, storeApplicant);
router.get("/job/:jobId", getApplicantsByJob);
router.get("/job/:jobId/download-zip", downloadCvsAsZip);
export default router;