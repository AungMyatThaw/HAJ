import type { Request, Response } from "express";
import { createApplicant } from "../services/applicantService.js";
import { handleError } from "../utils/errorResponse.js";

export async function storeApplicant(req: Request, res: Response) {
  try {
    const applicant = await createApplicant(req);
    res.status(201).json(applicant);
  } catch (error) {
    handleError(res, error);
  }
}
