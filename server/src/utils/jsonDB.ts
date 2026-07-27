// utils/jsonDB.ts
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function readTable<T>(name: string): Promise<T[]> {
  const filePath = path.join(__dirname, "../models/data", `${name}.json`);
  const raw = await fs.readFile(filePath, "utf-8");
  return JSON.parse(raw) as T[];
}

export async function writeTable<T>(name: string, data: T[]): Promise<void> {
  const filePath = path.join(__dirname, "../models/data", `${name}.json`);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
}