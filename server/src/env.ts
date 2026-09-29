import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));

// Absolute paths, so it doesn't matter which folder the server is started from.
// dotenv never overwrites a variable that is already set, so the first file wins.
dotenv.config({ path: path.resolve(here, "../.env") });
dotenv.config({ path: path.resolve(here, "../.env.login") });