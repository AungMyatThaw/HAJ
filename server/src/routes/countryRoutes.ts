import { Router } from "express";
import { handleGetCountries } from "../controllers/countryController.js";

const router = Router();

router.get("/", handleGetCountries);
export default router;