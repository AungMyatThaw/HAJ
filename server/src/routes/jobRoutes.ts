import express from "express";
import { getAllJobs, getJob, getJobOverview, updateJobController, toggleJobStatusController } from "../controllers/jobController.js";

const router = express.Router();

router.get("/", getAllJobs);
router.get("/overview", getJobOverview);
router.get("/:id", getJob);
router.put("/:id/status", toggleJobStatusController);
router.put("/:id", updateJobController);
export default router;