// utils/jsonDB.ts
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Folder that holds the old JSON table files.
const JSON_DATA_DIR = "../models/data";

/** Full path of the JSON file for one table. */
function tablePath(name: string): string {
  return path.join(__dirname, JSON_DATA_DIR, `${name}.json`);
}

export async function readTable<T>(name: string): Promise<T[]> {
  const filePath = tablePath(name);
  const raw = await fs.readFile(filePath, "utf-8");
  return JSON.parse(raw) as T[];
}

export async function writeTable<T>({ name, data }: { name: string; data: T[] }): Promise<void> {
  const filePath = tablePath(name);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
}