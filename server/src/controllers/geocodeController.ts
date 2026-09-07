import { Request, Response } from  "express";
import { geocodeAddress } from "../services/geocodeService.js";
import { error } from "console";

export async function handleGeocode (req: Request, res: Response) {
    const address = req.query.address;
    if (typeof address !== "string" || !address.trim()) {
        return res.status(400).json({error: "Addresss query param is required!"})
    }

    try {
        const result = await geocodeAddress(address);
        if (!result) return res.status(404).json({error: "No matching location found."})
            res.json(result);
        }
        catch(err){
            res.status(500).json({error: "Geocoding failed. Please try again!"});
        }
}