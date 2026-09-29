import { Request, Response } from "express";
import { geocodeAddress, GeocodeTooVagueError } from "../services/geocodeService.js";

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

// import { Request, Response } from "express";
// import { geocodeAddress, GeocodeTooVagueError } from "../services/geocodeService.js";

// export async function handleGeocode(req: Request, res: Response) {
//   const address = req.query.address;
//   if (typeof address !== "string" || !address.trim()) {
//     return res.status(400).json({ error: "address query param is required." });
//   }

//   try {
//     const result = await geocodeAddress(address);
//     if (!result) return res.status(404).json({ error: "No matching location found." });
//     res.json(result);
//   } catch (err) {
//     if (err instanceof GeocodeTooVagueError) {
//       return res.status(422).json({ error: err.message });
//     }
//     console.error("Geocode error:", err); 
//     res.status(500).json({ error: "Geocoding failed. Please try again." });
//   }
// }