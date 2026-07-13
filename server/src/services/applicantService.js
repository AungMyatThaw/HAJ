export async function createApplicant(req) {

    const {
        applicant_name,
        applicant_email,
        applicant_phno
    } = req.body;

    // upload file

    // save database

    return {
        applicant_name,
        applicant_email,
        applicant_phno
    };
}