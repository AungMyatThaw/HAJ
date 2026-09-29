import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";

const __envdir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__envdir, "../.env.login") });

import app from "./app.js";

const PORT = 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
