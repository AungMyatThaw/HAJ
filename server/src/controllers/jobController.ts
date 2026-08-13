import type { Request, Response } from "express";
import { handleError } from "../utils/errorResponse.js";
import { getJobs, getJobById, getAdminJobOverview, updateJob, createJob } from "../services/jobService.js";


export async function updateJobController(req: Request, res: Response) {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const updated = await updateJob(id, req.body);
    if (!updated) {
      return res.status(404).json({ message: "Job not found" });
    }
    res.json(updated);
  } catch (error) {
    handleError(res, error);
  }
}

export async function getAllJobs(req: Request, res: Response) {
  try {
    const jobs = await getJobs();
    res.json(jobs);
  } catch (error) {
    handleError(res, error);
  }
}

export async function getJobOverview(req: Request, res: Response) {
  try {
    const overview = await getAdminJobOverview();
    res.json(overview);
  } catch (error) {
    handleError(res, error);
  }
}



export async function getJob(req: Request, res: Response) {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const job = await getJobById(id);
    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }
    res.json(job);
  } catch (error) {
    handleError(res, error);
  }
}
/// For creating new job post
export async function createJobController(req: Request, res: Response){
  try{
    const created = await createJob(req.body);
    res.status(201).json(created);
  }
  catch(error){
    handleError(res, error);
  }
}
