import express from "express";
import { getAllJobs, getJob } from "../controllers/jobController.js";

const router = express.Router();

router.get("/", getAllJobs);
router.get("/:id", getJob);

export default router;