import { companyRepository } from "../../domain/ports/companyRepository.js";
import { locationRepository } from "../../domain/ports/locationRepository.js";
import { companyFiles } from "../../domain/ports/companyFiles.js";
import { mysqlCompanyRepository } from "../mysql/companyRepository.js";
import { mysqlLocationRepository } from "../mysql/locationRepository.js";
import { localCompanyFiles } from "../files/companyFiles.js";

// Plugs the real implementations into the ports used by this area.
export function wireCompanies(): void {
  companyRepository.use(mysqlCompanyRepository);
  locationRepository.use(mysqlLocationRepository);
  companyFiles.use(localCompanyFiles);
}
