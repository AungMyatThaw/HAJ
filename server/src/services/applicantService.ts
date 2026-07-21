import type { Request } from "express";

export interface ApplicantRequestBody {
  applicant_name: string;
  applicant_email: string;
  applicant_phno: string;
}

// Dummy service to create an applicant, not in current use.
export async function createApplicant(req: Request<unknown, unknown, ApplicantRequestBody>) {
  const { applicant_name, applicant_email, applicant_phno } = req.body;

  return {
    applicant_name,
    applicant_email,
    applicant_phno,
  };
}
