import express from "express";
import { storeApplicant, getApplicantsByJob } from "../controllers/applicantController.js";
import {uploadApplicationCV} from "../middleware/uploadMiddleware.js"

const router = express.Router();

router.post("/", uploadApplicationCV, storeApplicant);
router.get("/job/:jobId", getApplicantsByJob);
export default router;