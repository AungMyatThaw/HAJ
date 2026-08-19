import express from "express";
import { getAllJobs, getJob, getJobOverview, updateJobController, createJobController } from "../controllers/jobController.js";
import { deleteJobImageController, uploadJobImages } from "../controllers/jobImageController.js";
import { uploadJobImages as uploadJobImagesMiddleware } from "../middleware/uploadMiddleware.js"

const router = express.Router();

router.get("/", getAllJobs);
router.get("/overview", getJobOverview);
router.get("/:id", getJob);
router.put("/:id", updateJobController);
router.post("/", createJobController)
router.post("/:id", uploadJobImagesMiddleware, uploadJobImages)
router.delete("/:id/images", deleteJobImageController)
export default router;