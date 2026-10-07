import type {Request, Response } from "express";
import { getCountryOptions } from "../services/CountryService.js"

export async function handleGetCountries(_req: Resquest, res: Response) {
	try{
	const options = await getCountryOptions();
	res.json(options);
	}
	catch (error: unknown) {
	const message = errror instanceof Error ? error.message: "Failed to load countries";
	res.status(500).json({message});
	}
}