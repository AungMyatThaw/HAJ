export async function getJobs(){

    const response = await fetch(
        "http://localhost:5000/api/jobs"
    );

    const data = await response.json();

    return data;

}