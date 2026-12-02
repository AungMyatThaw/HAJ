import type { Request, Response } from "express";
import { DomainError } from "../domain/errors.js";
import { statusOf } from "./errorResponse.js";
import {
  getDisplaySettings,
  saveDisplaySettings,
  listPublicCompanies,
  getPublicCompany,
} from "../services/companyDisplayService.js";

function parseId(raw: unknown): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function sendError({ res, err, fallback }: { res: Response; err: unknown; fallback: string }) {
  if (err instanceof DomainError) {
    return res.status(statusOf(err)).json({ message: err.message });
  }
  console.error(fallback, err);
  return res.status(500).json({ message: fallback });
}

// Public: list of all companies (logo + name)
export async function listCompaniesPublic(_req: Request, res: Response) {
  try {
    return res.json(await listPublicCompanies());
  } catch (err) {
    return sendError({ res, err, fallback: "Failed to load companies." });
  }
}

// Public: one company profile, with only the selected addresses and images
export async function getCompanyPublic(req: Request, res: Response) {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ message: "Invalid company id." });

    const company = await getPublicCompany(id);
    if (!company) return res.status(404).json({ message: "Company not found." });

    return res.json(company);
  } catch (err) {
    return sendError({ res, err, fallback: "Failed to load the company." });
  }
}

// Chief admin: current selection
export async function getCompanyDisplay(req: Request, res: Response) {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ message: "Invalid company id." });

    const settings = await getDisplaySettings(id);
    if (!settings) return res.status(404).json({ message: "Company not found." });

    return res.json(settings);
  } catch (err) {
    return sendError({ res, err, fallback: "Failed to load the display settings." });
  }
}

// Chief admin: save selection. Body: { locationIds: number[], images: string[] }
export async function saveCompanyDisplay(req: Request, res: Response) {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json({ message: "Invalid company id." });

    const saved = await saveDisplaySettings({
      companyId: id,
      input: {
        locationIds: req.body?.locationIds,
        images: req.body?.images,
      },
    });
    return res.json(saved);
  } catch (err) {
    return sendError({ res, err, fallback: "Failed to save the display settings." });
  }
}