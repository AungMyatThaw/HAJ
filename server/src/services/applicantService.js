// Dummy service to create an applicant, not in current use.
export async function createApplicant(req) {

    const {
        applicant_name,
        applicant_email,
        applicant_phno
    } = req.body;

    return {
        applicant_name,
        applicant_email,
        applicant_phno
    };
}