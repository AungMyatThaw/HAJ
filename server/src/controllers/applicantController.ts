import type { Request, Response } from "express";
import { handleError } from "../utils/errorResponse.js";
import { createApplicant, getApplicantsByJobId } from "../services/applicantService.js";

export async function storeApplicant(req: Request, res: Response) {
  try {
    const applicant = await createApplicant(req);
    res.status(201).json(applicant);
  } catch (error) {
    handleError(res, error);
  }
}

export async function getApplicantsByJob(req: Request, res: Response) {
  try {
    const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
    const result = await getApplicantsByJobId(jobId);
    res.json(result);
  } catch (error) {
    handleError(res, error);
  }
}
