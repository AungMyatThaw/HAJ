import express from "express";
import { getAllJobs, getJob, getJobOverview } from "../controllers/jobController.js";

const router = express.Router();

router.get("/", getAllJobs);
router.get("/overview", getJobOverview);
router.get("/:id", getJob);

export default router;