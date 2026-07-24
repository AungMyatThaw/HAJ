import type { Request, Response } from "express";
import { createApplicant } from "../services/applicantService.js";

export async function storeApplicant(req: Request, res: Response) {
  try {
    const applicant = await createApplicant(req);
    res.status(201).json(applicant);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ message });
  }
}
