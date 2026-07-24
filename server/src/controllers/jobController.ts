import type { Request, Response } from "express";
import { getJobs, getJobById } from "../services/jobService.js";

export async function getAllJobs(req: Request, res: Response) {
  try {
    const jobs = await getJobs();
    res.json(jobs);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ message });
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
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ message });
  }
}
