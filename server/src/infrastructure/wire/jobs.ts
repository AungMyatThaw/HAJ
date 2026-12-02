import { jobRepository } from "../../domain/ports/jobRepository.js";
import { jobFiles } from "../../domain/ports/jobFiles.js";
import { mysqlJobRepository } from "../mysql/jobRepository.js";
import { diskJobFiles } from "../files/jobFiles.js";

// Plugs the real implementations into the ports used by this area.
export function wireJobs(): void {
  jobRepository.use(mysqlJobRepository);
  jobFiles.use(diskJobFiles);
}
