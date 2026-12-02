// Plugs the real implementations into the ports used by this area.
import { adminRepository } from "../../domain/ports/adminRepository.js";
import { otpRepository } from "../../domain/ports/otpRepository.js";
import { registerSessionRepository } from "../../domain/ports/registerSessionRepository.js";
import { planRepository } from "../../domain/ports/planRepository.js";
import { superRepository } from "../../domain/ports/superRepository.js";
import { companyCleanupFiles } from "../../domain/ports/companyCleanupFiles.js";
import { mysqlAdminRepository } from "../mysql/adminRepository.js";
import { mysqlOtpRepository } from "../mysql/otpRepository.js";
import { mysqlRegisterSessionRepository } from "../mysql/registerSessionRepository.js";
import { mysqlPlanRepository } from "../mysql/planRepository.js";
import { mysqlSuperRepository } from "../mysql/superRepository.js";
import { fsCompanyCleanupFiles } from "../files/companyCleanupFiles.js";

export function wireAccounts(): void {
  adminRepository.use(mysqlAdminRepository);
  otpRepository.use(mysqlOtpRepository);
  registerSessionRepository.use(mysqlRegisterSessionRepository);
  planRepository.use(mysqlPlanRepository);
  superRepository.use(mysqlSuperRepository);
  companyCleanupFiles.use(fsCompanyCleanupFiles);
}
