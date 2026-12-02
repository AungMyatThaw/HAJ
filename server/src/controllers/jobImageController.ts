import type { Request, Response } from "express";
import { handleError } from "./errorResponse.js";
import { InvalidInputError } from "../domain/errors.js";
import { addJobImages, deleteJobImage } from "../services/jobService.js"

// Public URL folder for job images. A file is saved as <this>/<jobId>/<filename>.
// It must match jobImagesBaseDir in uploadMiddleware.ts.
const JOB_IMAGES_URL_PREFIX = "/uploads/jobs";

// The ":id" route param. Express may give an array, so take the first value.
function getIdParam(req: Request) {
    return Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
}

export async function uploadJobImages (req: Request, res: Response){
    try {
        const jobId = getIdParam(req);
    
        const files = req.files as Express.Multer.File[] | undefined;
        if (!files || files.length === 0){
            throw new InvalidInputError("At least one image is required.")
        } 

        const filePaths = files.map((file) => `${JOB_IMAGES_URL_PREFIX}/${jobId}/${file.filename}`);


        const updatedJob = await addJobImages ({ id: jobId, filePaths });

        if(!updatedJob) {
            res.status(404).json({error: "Job not found."});
            return;
        }
        res.status(201).json(updatedJob);

    }
    catch(error){
        handleError({ res, error })
    }
}

export async function deleteJobImageController(req: Request, res:Response){
    try{
        const jobId = getIdParam(req);
        const { imagePath } = req.body;

        if(!imagePath) {
            throw new InvalidInputError("Image Path is required");
        }
        const jobWithImages = await deleteJobImage({ id: jobId, imagePath });
        if(!jobWithImages){
            res.status(404).json({error: "Job not found!"});
            return;
        }

        res.status(200).json(jobWithImages);

    }
    catch(error){
        handleError({ res, error });
    }
}