// import express from "express";
// const app = express();

// //Middleware
// app.use(express.json());

// //Routes - Future Routes will be added below

// import jobRoutes from "./routes/jobRoutes.js";

// app.use("/api/jobs", jobRoutes);

// export default app;

import express from "express";
import cors from "cors";
import jobRoutes from "./routes/jobRoutes.js";
import authRoutes from "./routes/authRoutes.js";

const app = express();

app.use(cors());

app.use(express.json());

// your routes
app.use("/api/jobs", jobRoutes);
app.use("/api", authRoutes);
app.use("/", authRoutes);

app.listen(5000, () => {
  console.log("Server running on port 5000");
});
