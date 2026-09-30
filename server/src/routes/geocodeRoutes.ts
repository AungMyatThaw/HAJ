// server/src/routes/geocodeRoutes.ts
import { Router } from "express";
import { handleGeocode, handleReverseGeocode } from "../controllers/geocodeController.js";

const router = Router();

router.get("/", handleGeocode);
router.get("/reverse", handleReverseGeocode);

export default router;