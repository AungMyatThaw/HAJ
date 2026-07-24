// NOTE: This root-level index.js is a legacy stub and is NOT the server entry point.
// The active server entry point is: server/src/server.ts
// Run the server with: cd server && npm run dev

// Converted from CommonJS to ESM to match package.json "type": "module"
import express from "express";
import cors from "cors";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/api", (_req, res) => {
  res.json({ message: "Hello from backend 🚀" });
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
