import { Request, Response } from "express";
import {
  geocodeAddress,
  reverseGeocode,
  GeocodeTooVagueError,
} from "../services/geocodeService.js";

export async function handleGeocode(req: Request, res: Response) {
  const address = req.query.address;
  if (typeof address !== "string" || !address.trim()) {
    return res.status(400).json({ error: "address query param is required." });
  }

  try {
    const result = await geocodeAddress(address);
    if (!result) return res.status(404).json({ error: "No matching location found." });
    res.json(result);
  } catch (err) {
    if (err instanceof GeocodeTooVagueError) {
      return res.status(422).json({ error: err.message });
    }
    res.status(500).json({ error: "Geocoding failed. Please try again." });
  }
}

// NEW: GET /api/reverse?lat=43.057415&lng=141.348995
export async function handleReverseGeocode(req: Request, res: Response) {
  // Query params always arrive as strings, so convert and check them
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);

  const validNumbers =
    typeof req.query.lat === "string" &&
    typeof req.query.lng === "string" &&
    req.query.lat.trim() !== "" &&
    req.query.lng.trim() !== "" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng);

  if (!validNumbers) {
    return res.status(400).json({ error: "lat and lng query params are required numbers." });
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).json({ error: "lat must be -90 to 90 and lng must be -180 to 180." });
  }

  try {
    const result = await reverseGeocode(lat, lng);
    if (!result) return res.status(404).json({ error: "No address found for that location." });
    res.json(result);
  } catch {
    res.status(500).json({ error: "Reverse geocoding failed. Please try again." });
  }
}