// import type { Request, Response } from "express";
// import { createApplicant } from "../services/applicantService.js";
// import { handleError } from "../utils/errorResponse.js";
// import fs from "fs/promises";
// import path from "path";
// import { fileURLToPath } from "url";

// export async function storeApplicant(req: Request, res: Response) {
//   try {
//     const applicant = await createApplicant(req);
//     res.status(201).json(applicant);
//   } catch (error) {
//     handleError(res, error);
//   }
// }

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// const applicationsPath = path.resolve(__dirname, "../../../data/applications.json");

// export interface ApplicationData {
//   id: number;
//   jobId: string;
//   name: string;
//   email: string;
//   phone: string;
//   gender: string;
//   age: string;
//   cvPath: string;
//   appliedAt: string;
// }

// async function readApplications(): Promise<ApplicationData[]> {
//   try {
//     const data = await fs.readFile(applicationsPath, "utf-8");
//     return JSON.parse(data);
//   } catch (error) {
//     return [];
//   }
// }

// async function writeApplications(applications: ApplicationData[]): Promise<void> {
//   await fs.writeFile(applicationsPath, JSON.stringify(applications, null, 2), "utf-8");
// }

// function getCvPathFromFile(file?: Express.Multer.File): string {
//   return file ? `/uploads/cvs/${file.filename}` : "";
// }

// export async function submitApplication(req: Request, res: Response): Promise<void | Response> {
//   try {
//     const { jobId, name, email, phone, gender, age } = req.body;

//     if (!name || !email || !phone || !gender || !age) {
//       return res.status(400).json({ message: "All applicant fields are required." });
//     }

//     const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
//     if (!emailRegex.test(String(email).trim())) {
//       return res.status(400).json({ message: "Invalid email address format." });
//     }

//     if (!req.file) {
//       return res.status(400).json({ message: "CV upload is required." });
//     }

//     const applications = await readApplications();
//     const newId = applications.length > 0 ? Math.max(...applications.map((a) => a.id)) + 1 : 1;

//     const newApplication: ApplicationData = {
//       id: newId,
//       jobId: jobId || "",
//       name,
//       email,
//       phone,
//       gender,
//       age,
//       cvPath: getCvPathFromFile(req.file),
//       appliedAt: new Date().toISOString(),
//     };

//     applications.push(newApplication);
//     await writeApplications(applications);

//     res.status(201).json({
//       message: "Application submitted successfully.",
//       application: newApplication,
//     });
//   } catch (error: any) {
//     handleError(res, error);
//   }
// }


import type { Request, Response } from "express";
import { createApplicant, getApplicantsByJobId } from "../services/applicantService.js";
import { handleError } from "../utils/errorResponse.js";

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
