// import express from "express";
// import { getJobs } from "../controllers/jobController.js";

// const router = express.Router();

// router.get("/", getJobs);

// export default router;

import express from "express";
import { getAllJobs, getJob } from "../controllers/jobController.js";


const router = express.Router();


router.get("/", getAllJobs);
router.get("/:id", getJob);

export default router;