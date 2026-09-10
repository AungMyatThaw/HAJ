import type { Request, Response } from "express";
import { handleError } from "../utils/errorResponse.js";
import { getCompanyById } from "../services/companyService.js";

export async function getCompany(req: Request, res: Response){
    try {
        const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
        const company = await getCompanyById(id);
        if (!company) {
            return res.status(404).json({message: "Company not found"});
        }
        res.json(company);
    }
    catch (error) {
        handleError(res, error);
    }
}