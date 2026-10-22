import type { Request, Response } from "express";
import { getCountryOptions } from "../services/countryService.js";

export async function handleGetCountries(_req: Request, res: Response) {
	try {
		const options = await getCountryOptions();
		res.json(options);
	} catch (error: unknown) {
		const message = error instanceof Error ? error.message : "Failed to load countries";
		res.status(500).json({ message });
	}
}