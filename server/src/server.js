import express from "express";
import cors from "cors";
import path from "path";
import multer from "multer";
import { fileURLToPath } from "url";
import jobRoutes from "./routes/jobRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import { imagesDir } from "./middleware/uploadMiddleware.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(
  cors({
    origin: "http://localhost:5173",
  }),
);

app.use(express.json());
app.use("/images", express.static(imagesDir));

app.use("/api/jobs", jobRoutes);
app.use("/api", authRoutes);
app.use("/", authRoutes);

app.get("/test", (req,res)=>{
    res.json({
        cors:"working"
    });
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError || err.message === "Only image files are allowed.") {
    return res.status(400).json({ message: err.message });
  }
  next(err);
});

app.listen(5000, () => {
  console.log("Server running on port 5000");
});


