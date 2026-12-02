import { skillRepository } from "../../domain/ports/skillRepository.js";
import { applicationRepository } from "../../domain/ports/applicationRepository.js";
import { applicationFiles } from "../../domain/ports/applicationFiles.js";
import { geocoder } from "../../domain/ports/geocoder.js";
import { mysqlSkillRepository } from "../mysql/skillRepository.js";
import { mysqlApplicationRepository } from "../mysql/applicationRepository.js";
import { diskApplicationFiles } from "../files/applicationFiles.js";
import { googleGeocoder } from "../google/geocoder.js";

// Plugs the real implementations into the ports used by this area.
export function wireSkillsAndApplications(): void {
  skillRepository.use(mysqlSkillRepository);
  applicationRepository.use(mysqlApplicationRepository);
  applicationFiles.use(diskApplicationFiles);
  geocoder.use(googleGeocoder);
}
