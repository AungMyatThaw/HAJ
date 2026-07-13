import { createApplicant } from "../services/applicantService.js";

export async function storeApplicant(req, res) {

    try {

        const applicant = await createApplicant(req);

        res.status(201).json(applicant);

    } catch (error) {

        res.status(500).json({
            message: error.message
        });

    }

}