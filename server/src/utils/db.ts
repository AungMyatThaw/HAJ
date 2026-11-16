// utils/db.ts
import "dotenv/config";
import mysql from "mysql2/promise";

// One pool for the whole server: it keeps a few connections open and reuses them,
// instead of opening a new connection for every request.
export const pool = mysql.createPool({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  charset: "utf8mb4",
  dateStrings: true,     // DATE/DATETIME come back as "2026-08-20" strings, like your JSON
  decimalNumbers: true,  // DECIMAL (salaries) come back as numbers, not strings
});