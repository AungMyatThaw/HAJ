// //Routes - Future Routes will be added below

import express from "express";
import cors from "cors";

const app = express();

app.use(cors());

app.use(express.json());

// your routes
app.use("/api/jobs", jobRoutes);

app.listen(5000, () => {
  console.log("Server running on port 5000");
});
