import type { Request, Response } from "express";
import { handleError } from "../utils/errorResponse.js";
import { getCompanyById, updateCompanyFull } from "../services/companyService.js";

function getLogoPathFromFile(file?: Express.Multer.File): string | undefined {
  return file ? `/images/${file.filename}` : undefined;
}

export async function getCompany(req: Request, res: Response) {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const company = await getCompanyById(id);
    if (!company) {
      return res.status(404).json({ message: "Company not found" });
    }
    res.json(company);
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleUpdateCompanyFull(req: Request, res: Response) {
  try {
    const id = String(req.params.id);
    const { name, phoneNumber } = req.body;

    const updated = await updateCompanyFull(id, {
      name,
      phoneNumber,
      companyPhone: phoneNumber,
      logo: getLogoPathFromFile(req.file),
    });

    if (!updated) {
      return res.status(404).json({ error: "Company not found." });
    }

    return res.json(updated);
  } catch (err) {
    console.error("handleUpdateCompanyFull error:", err);
    return res.status(500).json({ error: "Failed to update company profile." });
  }
}