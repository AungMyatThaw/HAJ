const express = require("express");
const cors = require("cors");
// 1. Import controller
const { getAllJobs, getJob } = require("./controllers/jobController.js");

const app = express();

app.use(cors());
app.use(express.json());

// Test route
app.get("/api", (req, res) => {
  res.json({ message: "Hello from backend" });
});

// 2. Add job API endpoints here!
app.get("/api/jobs", getAllJobs);
app.get("/api/jobs/:id", getJob);

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});