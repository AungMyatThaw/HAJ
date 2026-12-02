import type { Request, Response } from "express";
import { AppError, handleError } from "../utils/errorResponse.js";
import { addCompanyImages, deleteCompanyImage } from "../services/companyService.js";

export async function uploadCompanyImagesController(req: Request, res: Response) {
    try {
        const companyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

        const files = req.files as Express.Multer.File[] | undefined;
        if (!files || files.length === 0) {
            throw new AppError("At least one image is required.", 400);
        }

        const filePaths = files.map((file) => `/uploads/companies/${companyId}/${file.filename}`);

        const updatedCompany = await addCompanyImages(companyId, filePaths);

        if (!updatedCompany) {
            res.status(404).json({ error: "Company not found." });
            return;
        }
        res.status(201).json(updatedCompany);

    }
    catch (error) {
        handleError(res, error);
    }
}

export async function deleteCompanyImageController(req: Request, res: Response) {
    try {
        const companyId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
        const { imagePath } = req.body;

        if (!imagePath) {
            throw new AppError("Image Path is required", 400);
        }
        const companyWithImages = await deleteCompanyImage(companyId, imagePath);
        if (!companyWithImages) {
            res.status(404).json({ error: "Company not found!" });
            return;
        }

        res.status(200).json(companyWithImages);

    }
    catch (error) {
        handleError(res, error);
    }
}