import express from "express";
import cors from "cors";
import jobRoutes from "./routes/jobRoutes.js";

const app = express();

app.use(
  cors({
    origin: "http://localhost:5173",
  }),
);

app.use(express.json());

app.use("/api/jobs", jobRoutes);

app.get("/test", (req,res)=>{
    res.json({
        cors:"working"
    });
});

app.listen(5000, () => {
  console.log("Server running on port 5000");
});


