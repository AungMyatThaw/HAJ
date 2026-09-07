// server/src/routes/geocodeRoutes.ts
import { Router } from "express";
import { handleGeocode } from "../controllers/geocodeController.js";

const router = Router();

router.get("/", handleGeocode);

export default router;