import type { Request, Response } from "express";
import { handleError } from "../utils/errorResponse.js";
import { getJobs, getJobById, getAdminJobOverview, updateJob, createJob, updateJobStatus, deleteJob, getCountries } from "../services/jobService.js";
import { getJobSectionTitles } from "../services/jobSectionTitleService.js";

// The ":id" route param. Express may give an array, so take the first value.
function getIdParam(req: Request) {
  return Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
}

// "?admin=true" or "?all=true" means: also return inactive jobs.
function wantsInactiveJobs(req: Request): boolean {
  return req.query.admin === "true" || req.query.all === "true";
}

// "?companyId=5" -> 5. Missing or not a number -> undefined.
function parseCompanyIdQuery(req: Request): number | undefined {
  const companyId = req.query.companyId ? parseInt(String(req.query.companyId), 10) : undefined;
  return isNaN(companyId as number) ? undefined : companyId;
}

// "?assignedGroups=IT, Sales" -> ["IT", "Sales"]. Missing -> undefined.
function parseAssignedGroupsQuery(req: Request): string[] | undefined {
  return req.query.assignedGroups
    ? String(req.query.assignedGroups).split(",").map((s) => s.trim()).filter(Boolean)
    : undefined;
}

export async function toggleJobStatusController(req: Request, res: Response) {
  try {
    const id = getIdParam(req);
    const { isActive, startDate, endDate } = req.body;
    if (typeof isActive !== "boolean") {
      return res.status(400).json({ message: "isActive (boolean) is required." });
    }
    if (endDate) {
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      if (endDate < todayStr) {
        return res.status(400).json({ message: "End date cannot be earlier than today." });
      }
    }
    const result = await updateJobStatus(id, isActive, startDate, endDate);
    res.json(result);
  } catch (error) {
    handleError(res, error);
  }
}

export async function updateJobController(req: Request, res: Response) {
  try {
    const id = getIdParam(req);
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
    const includeInactive = wantsInactiveJobs(req);
    const companyId = parseCompanyIdQuery(req);
    const assignedGroups = parseAssignedGroupsQuery(req);
    const jobs = await getJobs(includeInactive, companyId, assignedGroups);
    res.json(jobs);
  } catch (error) {
    handleError(res, error);
  }
}

export async function getJobOverview(req: Request, res: Response) {
  try {
    const companyId = parseCompanyIdQuery(req);
    const assignedGroups = parseAssignedGroupsQuery(req);
    const overview = await getAdminJobOverview(companyId, assignedGroups);
    res.json(overview);
  } catch (error) {
    handleError(res, error);
  }
}

export async function getJob(req: Request, res: Response) {
  try {
    const id = getIdParam(req);
    const includeInactive = wantsInactiveJobs(req);
    const job = await getJobById(id, includeInactive);
    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }
    res.json(job);
  } catch (error) {
    handleError(res, error);
  }
}

/// For creating new job post
export async function createJobController(req: Request, res: Response) {
  try {
    const created = await createJob(req.body);
    res.status(201).json(created);
  } catch (error) {
    handleError(res, error);
  }
}

export async function deleteJobController(req: Request, res: Response) {
  try {
    const id = getIdParam(req);
    const result = await deleteJob(id);
    res.json(result);
  } catch (error) {
    handleError(res, error);
  }
}

///Country list for create/job post
export async function getCountriesController (_req: Request, res: Response) {
  try {
    const countries = await getCountries();
    res.json(countries);
  }
  catch (error){
    handleError(res, error);
  }
}

// Section headings for the job property editor (Experience Level, etc.)
export async function getJobSectionTitlesController(_req: Request, res: Response) {
  try {
    res.json(await getJobSectionTitles());
  } catch (error) {
    handleError(res, error);
  }
}