import express from "express";
import { getAllJobs, getJob, getJobOverview, updateJobController, createJobController, toggleJobStatusController, deleteJobController, getCountriesController, getJobSectionTitlesController } from "../controllers/jobController.js";
import { deleteJobImageController, uploadJobImages } from "../controllers/jobImageController.js";
import { uploadJobImages as uploadJobImagesMiddleware } from "../middleware/uploadMiddleware.js"

const router = express.Router();

router.get("/", getAllJobs);
router.get("/overview", getJobOverview);
router.get("/countries", getCountriesController);
router.get("/job-section-titles", getJobSectionTitlesController);
router.get("/:id", getJob);
router.post("/", createJobController);
router.post("/:id", uploadJobImagesMiddleware, uploadJobImages);
router.delete("/:id/images", deleteJobImageController);
router.delete("/:id", deleteJobController);
router.put("/:id/status", toggleJobStatusController);
router.put("/:id", updateJobController);
export default router;