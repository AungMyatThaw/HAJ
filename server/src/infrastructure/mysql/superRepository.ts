// MySQL implementation of SuperRepository (super dashboard + company deletion).

import type { RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import type {
  CompanyFileRefs,
  CompanyNameRow,
  SuperRepository,
} from "../../domain/ports/superRepository.js";

export const mysqlSuperRepository: SuperRepository = {
  async listCompanyNames(): Promise<CompanyNameRow[]> {
    const [rows] = await pool.query<(RowDataPacket & { id: number; name: string })[]>(
      "SELECT id, name FROM companies ORDER BY id"
    );
    return rows.map((row: { id: number; name: string }) => ({
      id: Number(row.id),
      name: row.name,
    }));
  },

  async companyExists(companyId: number): Promise<boolean> {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT 1 FROM companies WHERE id = ? LIMIT 1",
      [companyId]
    );
    return rows.length > 0;
  },

  async findCompanyFileRefs(companyId: number): Promise<CompanyFileRefs> {
    const [jobRows, imageRows, cvRows] = await Promise.all([
      pool.query<RowDataPacket[]>("SELECT id FROM jobPosts WHERE companyId = ?", [companyId]),
      pool.query<(RowDataPacket & { url: string })[]>(
        `SELECT ji.url FROM jobImages ji
         JOIN jobPosts jp ON jp.id = ji.jobPostId
         WHERE jp.companyId = ?`,
        [companyId]
      ),
      pool.query<(RowDataPacket & { cvPath: string | null })[]>(
        `SELECT a.cvPath FROM applications a
         JOIN jobPosts jp ON jp.id = a.jobPostId
         WHERE jp.companyId = ?`,
        [companyId]
      ),
    ]);

    return {
      jobIds: jobRows[0].map((r) => Number(r.id)),
      jobImageUrls: imageRows[0].map((r) => r.url),
      cvPaths: cvRows[0].map((r) => r.cvPath),
    };
  },

  async deleteCompany(companyId: number): Promise<void> {
    await pool.query("DELETE FROM companies WHERE id = ?", [companyId]);
  },
};
