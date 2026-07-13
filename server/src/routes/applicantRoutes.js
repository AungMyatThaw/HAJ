import express from "express";
import { storeApplicant } from "../controllers/applicantController.js";

const router = express.Router();

router.post("/", storeApplicant);

export default router;