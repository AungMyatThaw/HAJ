// Composition root: the ONLY place that connects the core (domain + services)
// to the real database, mail server and file system.
// app.ts imports this file before anything else uses a service.
import { mailer } from "./domain/ports/mailer.js";
import { emailMailer } from "./infrastructure/emailService.js";
import { wireJobs } from "./infrastructure/wire/jobs.js";
import { wireCompanies } from "./infrastructure/wire/companies.js";
import { wireAccounts } from "./infrastructure/wire/accounts.js";
import { wireSkillsAndApplications } from "./infrastructure/wire/skillsAndApplications.js";
import { wireAuth } from "./infrastructure/wire/auth.js";

mailer.use(emailMailer);
wireJobs();
wireCompanies();
wireAccounts();
wireSkillsAndApplications();
wireAuth();
