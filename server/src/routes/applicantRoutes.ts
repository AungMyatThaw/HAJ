import express from "express";
import { storeApplicant, getApplicantsByJob } from "../controllers/applicantController.js";

const router = express.Router();

router.post("/", storeApplicant);
router.get("/job/:jobId", getApplicantsByJob);

export default router;