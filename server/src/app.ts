import "./env.js"; // must stay the first import
import "./container.js"; // plugs the database, mail and files into the core
import express from "express";
import cors from "cors";
import path from "path";
import multer from "multer";
import { fileURLToPath } from "url";
import type { Request, Response, NextFunction } from "express";
import jobRoutes from "./routes/jobRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import applicantRoutes from "./routes/applicantRoutes.js";
import { imagesDir, cvsDir } from "./middleware/uploadMiddleware.js";
import skillRoutes from "./routes/skillRoutes.js";
import companyRoutes from "./routes/companyRoutes.js";
import geocodeRoutes from "./routes/geocodeRoutes.js";
import countryRoutes from "./routes/countryRoutes.js";
import SuperRoutes from "./routes/superRoutes.js";
import companyDisplayRoutes from "./routes/companyDisplayRoutes.js";
import { listPackagePlans } from "./controllers/superController.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(cors());
app.use(express.json());
app.use("/images", express.static(imagesDir));
app.use("/uploads/cvs", express.static(cvsDir));
app.use("/uploads", express.static(path.resolve(__dirname, "../../data/uploads")));

// API routes
app.get("/api/package-plans", listPackagePlans);
app.use("/api/jobs", jobRoutes);
app.use("/api/applications", applicantRoutes);
app.use("/api/applicants", applicantRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/company-display", companyDisplayRoutes);
app.use("/api", authRoutes);
app.use("/api/geocode", geocodeRoutes);
app.use("/api/skills", skillRoutes);
app.use("/api/countries", countryRoutes);
app.use("/api/super", SuperRoutes);
app.get("/test", (_req: Request, res: Response) => {
  res.json({ cors: "working" });
});

// Global error handler (must come after all routes)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (
    err instanceof multer.MulterError ||
    err.message === "Only image files are allowed."
  ) {
    return res.status(400).json({ message: err.message });
  }
  res.status(500).json({ message: err.message || "Internal server error" });
});

export default app;