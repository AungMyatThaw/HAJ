// import { getJobs } from "../services/jobService.js";

// export async function getAllJobs(req, res) {

//     try {

//         const jobs = await getJobs();

//         res.json(jobs);

//     } catch(error){

//         res.status(500).json({
//             message:error.message
//         });

//     }

// }

// import { getJobs as getAllJobs } from "../services/jobService.js";

// export function getJobs(req, res) {
//   const jobs = getAllJobs();

//   res.json(jobs);
// }

import { getJobs, getJobById } from "../services/jobService.js";

export async function getAllJobs(req, res) {
  try {
    const jobs = await getJobs();
    res.json(jobs);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}

export async function getJob(req, res) {
  try {
    const job = await getJobById(req.params.id);
    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }
    res.json(job);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}