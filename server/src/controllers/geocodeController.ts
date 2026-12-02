import { Request, Response } from "express";
import {
  geocodeAddress,
  reverseGeocode,
  GeocodeTooVagueError,
} from "../services/geocodeService.js";

// Only these languages are allowed through to Google. Add more here when
// you support more countries.
const SUPPORTED_LANGUAGES = new Set(["en", "ja"]);

// Language used when the request has no `lang` param.
const DEFAULT_LANGUAGE = "en";

// Valid coordinate ranges: latitude is -90..90, longitude is -180..180 (degrees).
const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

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

// GET /api/geocode/reverse?lat=43.057415&lng=141.348995&lang=ja
// `lang` is optional and defaults to "en".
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
  if (lat < -MAX_LATITUDE || lat > MAX_LATITUDE || lng < -MAX_LONGITUDE || lng > MAX_LONGITUDE) {
    return res.status(400).json({ error: "lat must be -90 to 90 and lng must be -180 to 180." });
  }

  const lang = req.query.lang === undefined ? DEFAULT_LANGUAGE : req.query.lang;
  if (typeof lang !== "string" || !SUPPORTED_LANGUAGES.has(lang)) {
    return res.status(400).json({ error: "lang must be one of: en, ja." });
  }

  try {
    const result = await reverseGeocode({ latitude: lat, longitude: lng, language: lang });
    if (!result) return res.status(404).json({ error: "No address found for that location." });
    res.json(result);
  } catch {
    res.status(500).json({ error: "Reverse geocoding failed. Please try again." });
  }
}