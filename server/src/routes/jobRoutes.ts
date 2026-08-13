import express from "express";
import { getAllJobs, getJob, getJobOverview, updateJobController, createJobController } from "../controllers/jobController.js";

const router = express.Router();

router.get("/", getAllJobs);
router.get("/overview", getJobOverview);
router.get("/:id", getJob);
router.put("/:id", updateJobController);
router.post("/", createJobController)
export default router;