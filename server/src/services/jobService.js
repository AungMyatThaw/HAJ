// import jobs from "../models/data/jobs.json" with { type: "json" };

// export function getAllJobs() {
//   return jobs;
// }
// export const getJobs = () => {
//      return jobs;
// }


import db from "../config/db.js";

export async function getJobs() {
  const [rows] = await db.query(`
    SELECT 
      jp.id,
      jprop_title.body AS title,
      jprop_desc.body AS description,
      c.name AS company,
      l.address AS location,
      js.salaryMin AS salary_min,
      js.salaryMax AS salary_max,
      jp.createdAt AS created_at
    FROM jobposts jp
    LEFT JOIN companies c ON c.id = jp.companyId
    LEFT JOIN jobproperties jprop_title ON jprop_title.jobPostId = jp.id AND jprop_title.jobPropertyKey = 'title'
    LEFT JOIN jobproperties jprop_desc ON jprop_desc.jobPostId = jp.id AND jprop_desc.jobPropertyKey = 'description'
    LEFT JOIN jobsalaries js ON js.jobPostId = jp.id
    LEFT JOIN joblocations jl ON jl.jobPostId = jp.id
    LEFT JOIN locations l ON l.id = jl.locationId
  `);
  return rows;
}


export async function getJobById(id) {
  const [jobRows] = await db.query(`
    SELECT 
      jp.id,
      c.name AS company,
      l.address AS location,
      js.salaryMin AS salary_min,
      js.salaryMax AS salary_max,
      js.salaryType AS salary_type,
      jp.createdAt AS created_at
    FROM jobposts jp
    LEFT JOIN companies c ON c.id = jp.companyId
    LEFT JOIN jobsalaries js ON js.jobPostId = jp.id
    LEFT JOIN joblocations jl ON jl.jobPostId = jp.id
    LEFT JOIN locations l ON l.id = jl.locationId
    WHERE jp.id = ?
  `, [id]);

  if (jobRows.length === 0) return null;

  const [propertyRows] = await db.query(`
    SELECT jobPropertyKey, title, body
    FROM jobproperties
    WHERE jobPostId = ?
    ORDER BY id ASC
  `, [id]);

  const titleRow = propertyRows.find(p => p.jobPropertyKey === 'title');
  const descriptionRow = propertyRows.find(p => p.jobPropertyKey === 'description');

  return {
    ...jobRows[0],
    title: titleRow?.body ?? '(Untitled)',
    description: descriptionRow?.body ?? '',
    properties: propertyRows.filter(p => 
      p.jobPropertyKey !== 'title' && p.jobPropertyKey !== 'description'
    ),
  };
}