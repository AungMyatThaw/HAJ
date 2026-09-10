import type { Request, Response } from "express";
import { handleError } from "../utils/errorResponse.js";
import { getCompanyById, updateCompanyFull, addCompanyLocation } from "../services/companyService.js";
import { readTable, writeTable } from "../utils/jsonDB.js";
import type { LocationRow } from "../types/job.js";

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
    const { name, phoneNumber, locations: reqLocations } = req.body;

    const updated = await updateCompanyFull(id, {
      name,
      phoneNumber,
      companyPhone: phoneNumber,
      logo: getLogoPathFromFile(req.file),
    });

    if (!updated) {
      return res.status(404).json({ error: "Company not found." });
    }

    if (reqLocations) {
      let parsedLocations: any[] = [];
      try {
        parsedLocations = typeof reqLocations === "string" ? JSON.parse(reqLocations) : reqLocations;
      } catch {
        parsedLocations = [];
      }

      if (Array.isArray(parsedLocations)) {
        const allLocations = await readTable<LocationRow>("locations");
        const companyId = parseInt(id, 10);
        const remainingLocations = allLocations.filter((l) => Number(l.companyId) !== companyId);
        let nextLocId = remainingLocations.length > 0 ? Math.max(...remainingLocations.map((l) => Number(l.id))) + 1 : 1;
        const now = new Date().toISOString();

        for (let i = 0; i < parsedLocations.length; i++) {
          const loc = parsedLocations[i];
          remainingLocations.push({
            id: loc.id && loc.id > 0 ? loc.id : nextLocId++,
            companyId,
            title: loc.title || `Branch ${i + 1}`,
            address: loc.address || "",
            postalCodes: loc.postalCodes || "",
            country: loc.country || "",
            latitude: Number(loc.latitude) || 0,
            longitude: Number(loc.longitude) || 0,
            createdAt: loc.createdAt || now,
            updatedAt: now,
          });
        }
        await writeTable("locations", remainingLocations);
      }
    }

    const fullCompany = await getCompanyById(id);
    return res.json(fullCompany || updated);
  } catch (err) {
    console.error("handleUpdateCompanyFull error:", err);
    return res.status(500).json({ error: "Failed to update company profile." });
  }
}

export async function addLocation(req: Request, res: Response) {
  try {
    const companyId = String(req.params.id);

    const {
      title,
      address,
      postalCodes,
      country,
      latitude,
      longitude,
    } = req.body;

    const location = await addCompanyLocation(companyId, {
      title,
      address,
      postalCodes,
      country,
      latitude: Number(latitude),
      longitude: Number(longitude),
    });

    if (!location) {
      return res.status(404).json({
        error: "Company not found.",
      });
    }

    return res.status(201).json(location);
  } catch (error) {
    console.error("addLocation error:", error);

    return res.status(500).json({
      error: "Failed to add company location.",
    });
  }
}