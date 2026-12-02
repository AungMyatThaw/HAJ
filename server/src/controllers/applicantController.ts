import type { Request, Response } from "express";
import { handleError } from "./errorResponse.js";
import { toUploadsUrl } from "../middleware/uploadMiddleware.js";
import {
  createApplicant,
  getApplicantsByJobId,
  deleteApplicants,
  listCvFilesForJob,
  buildCvZip,
} from "../services/applicantService.js";

export async function storeApplicant(req: Request, res: Response) {
  try {
    const body = req.body || {};
    const applicant = await createApplicant({
      jobId: body.jobId,
      name: body.name,
      email: body.email,
      phone: body.phone,
      birthDate: body.birthDate,
      cvPath: req.file ? toUploadsUrl(req.file) : undefined,
    });
    res.status(201).json(applicant);
  } catch (error) {
    handleError({ res, error });
  }
}

export async function removeApplicants(req: Request, res: Response) {
  try {
    const { ids } = req.body || {};
    const idsArray = Array.isArray(ids) ? ids : req.params.id ? [req.params.id] : [];
    if (idsArray.length === 0) {
      res.status(400).json({ message: "No applicant IDs provided." });
      return;
    }
    const result = await deleteApplicants(idsArray);
    res.json({ message: `Successfully deleted ${result.deletedCount} applicant(s).`, ...result });
  } catch (error) {
    handleError({ res, error });
  }
}

export async function getApplicantsByJob(req: Request, res: Response) {
  try {
    const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
    const result = await getApplicantsByJobId(jobId);
    res.json(result);
  } catch (error) {
    handleError({ res, error });
  }
}

export async function downloadCvsAsZip(req: Request, res: Response) {
  try {
    const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
    const { zipFileName, files } = await listCvFilesForJob(jobId);

    if (files.length === 0) {
      res.status(404).json({ message: "No CV files found for this job." });
      return;
    }

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${zipFileName}"`);

    const zipBuffer = buildCvZip(files);
    res.end(zipBuffer);
  } catch (error) {
    handleError({ res, error });
  }
}
