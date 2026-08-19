import type { Request, Response } from "express";
import { addJobImages, deleteJobImage } from "../services/jobService.js"
import { handleError } from "../utils/errorResponse.js";

export async function uploadJobImages (req: Request, res: Response){
    try {
        const jobId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    
        const files = req.files as Express.Multer.File[] | undefined;
        if (!files || files.length === 0){
            throw new Error("At least one image is required.")
        } 

        const filePaths = files.map((file) => `/uploads/jobs/${jobId}/${file.filename}`);


        const updatedJob = await addJobImages (jobId, filePaths);

        if(!updatedJob) {
            res.status(404).json({error: "Job not found."});
            return;
        }
        res.status(201).json(updatedJob);

    }
    catch(error){
        handleError(res, error)
    }
}

export async function deleteJobImageController(req: Request, res:Response){
    try{
        const jobId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
        const { imagePath } = req.body;

        if(!imagePath) {
            throw new Error("Image Path is required");
        }
        const jobWithImages = await deleteJobImage(jobId, imagePath);
        if(!jobWithImages){
            res.status(404).json({error: "Job not found!"})
        }

        res.status(200).json(jobWithImages);

    }
    catch(error){
        handleError(res, error);
    }
}