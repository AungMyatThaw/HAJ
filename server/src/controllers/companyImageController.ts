import type { Request, Response } from "express";
import { handleError } from "./errorResponse.js";
import { InvalidInputError } from "../domain/errors.js";
import { addCompanyImages, deleteCompanyImage } from "../services/companyService.js";

export async function uploadCompanyImagesController(req: Request, res: Response) {
    try {
        const companyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

        const files = req.files as Express.Multer.File[] | undefined;
        if (!files || files.length === 0) {
            throw new InvalidInputError("At least one image is required.");
        }

        const filePaths = files.map((file) => `/uploads/companies/${companyId}/${file.filename}`);

        const updatedCompany = await addCompanyImages({ id: companyId, filePaths });

        if (!updatedCompany) {
            res.status(404).json({ error: "Company not found." });
            return;
        }
        res.status(201).json(updatedCompany);

    }
    catch (error) {
        handleError({ res, error });
    }
}

export async function deleteCompanyImageController(req: Request, res: Response) {
    try {
        const companyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
        const { imagePath } = req.body;

        if (!imagePath) {
            throw new InvalidInputError("Image Path is required");
        }
        const companyWithImages = await deleteCompanyImage({ id: companyId, imagePath });
        if (!companyWithImages) {
            res.status(404).json({ error: "Company not found!" });
            return;
        }

        res.status(200).json(companyWithImages);

    }
    catch (error) {
        handleError({ res, error });
    }
}