import express from "express";
import { storeApplicant } from "../controllers/applicantController.js";
import {uploadApplicationCV} from "../middleware/uploadMiddleware.js"

const router = express.Router();

router.post("/", uploadApplicationCV, storeApplicant);

export default router;