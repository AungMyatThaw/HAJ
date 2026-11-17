-- Job portal schema (MySQL 8.0.16+, InnoDB, utf8mb4 for Japanese/Myanmar text)
-- Tables are created in dependency order, so run the file top to bottom.

CREATE DATABASE IF NOT EXISTS jobPortal
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE jobPortal;

-- ============================================================
-- 1. Lookup tables
-- ============================================================

CREATE TABLE countries (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  code CHAR(2)      NOT NULL UNIQUE,      -- "MM", "JP" (jobPosts.countryCode points here)
  name VARCHAR(100) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE jobGroups (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE jobSectionTitles (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL
) ENGINE=InnoDB;

-- ============================================================
-- 2. Companies and admins
-- ============================================================

CREATE TABLE companies (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  name              VARCHAR(200) NOT NULL,
  prefix            VARCHAR(20)  NULL,
  logo              VARCHAR(500) NULL,         -- path or external URL
  companyPhone      VARCHAR(30)  NULL,
  description       MEDIUMTEXT   NULL,         -- formatted company profile text
  displayLocationIds JSON        NULL,         -- branch ids chosen for the public page
  displayImages     JSON         NULL          -- gallery URLs chosen for the public page
) ENGINE=InnoDB;

-- companyId is NULLable: a chief admin registers first and creates the
-- company afterwards. Migrate JSON companyId = 0 to NULL.
CREATE TABLE admins (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  companyId    INT          NULL,
  name         VARCHAR(100) NOT NULL,
  username     VARCHAR(100) NOT NULL UNIQUE,
  email        VARCHAR(255) NOT NULL UNIQUE,
  passwordHash VARCHAR(255) NOT NULL,     -- store a real hash (bcrypt), not plain text
  role         ENUM('admin','chief') NOT NULL DEFAULT 'admin',
  FOREIGN KEY (companyId) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- admin <-> jobGroups (many-to-many); replaces admins.assignedJobGroups
CREATE TABLE assignments (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  adminId    INT NOT NULL,
  jobGroupId INT NOT NULL,
  UNIQUE (adminId, jobGroupId),
  FOREIGN KEY (adminId)    REFERENCES admins(id)    ON DELETE CASCADE,
  FOREIGN KEY (jobGroupId) REFERENCES jobGroups(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE companyImages (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  companyId INT          NOT NULL,
  url       VARCHAR(500) NOT NULL,
  FOREIGN KEY (companyId) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- one plan row per company (drawn 1:1 in the ER)
CREATE TABLE planList (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  companyId  INT     NOT NULL UNIQUE,
  startDate  DATE    NOT NULL,
  endDate    DATE    NOT NULL,
  packageLvl INT     NOT NULL,
  isActive   BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (endDate >= startDate),
  FOREIGN KEY (companyId) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- company branches
CREATE TABLE locations (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  companyId      INT           NOT NULL,
  title          VARCHAR(100)  NOT NULL,             -- "Branch 1"
  displayAddress VARCHAR(500)  NOT NULL,             -- typed by the admin, shown to job seekers
  address        VARCHAR(500)  NULL,                 -- Google reverse-geocoded, optional
  postalCodes    VARCHAR(50)   NULL,
  country        VARCHAR(100)  NULL,
  latitude       DECIMAL(10,7) NULL,
  longitude      DECIMAL(10,7) NULL,
  createdAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (companyId) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 3. Skills (owned by a company)
-- ============================================================

CREATE TABLE skillCategories (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  companyId INT          NOT NULL,
  name      VARCHAR(150) NOT NULL,
  FOREIGN KEY (companyId) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE skillKeys (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  skillCategoryId INT          NOT NULL,
  name            VARCHAR(150) NOT NULL,
  FOREIGN KEY (skillCategoryId) REFERENCES skillCategories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ============================================================
-- 4. Job posts and their child tables
-- ============================================================

CREATE TABLE jobPosts (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  jobGroupId  INT          NOT NULL,
  companyId   INT          NOT NULL,
  location    VARCHAR(500) NULL,                     -- copied branch address text
  startDate   DATE         NOT NULL,
  endDate     DATE         NOT NULL,
  createdAt   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  countryCode CHAR(2)      NULL,                     -- NULL for older jobs
  CHECK (endDate >= startDate),
  FOREIGN KEY (jobGroupId)  REFERENCES jobGroups(id),
  FOREIGN KEY (companyId)   REFERENCES companies(id) ON DELETE CASCADE,
  FOREIGN KEY (countryCode) REFERENCES countries(code)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE jobStatus (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId INT     NOT NULL UNIQUE,                 -- one status per job
  isActive  BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (jobPostId) REFERENCES jobPosts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE jobImages (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId INT          NOT NULL,
  url       VARCHAR(500) NOT NULL,                   -- max 6 per job: enforce in backend
  FOREIGN KEY (jobPostId) REFERENCES jobPosts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE jobSalaries (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId  INT           NOT NULL UNIQUE,          -- drawn 1:1 in the ER
  salaryMin  DECIMAL(12,2) NULL,
  salaryMax  DECIMAL(12,2) NULL,
  salaryType VARCHAR(20)   NOT NULL,                 -- Hourly / Monthly / Yearly / Negotiable
  currency   VARCHAR(10)   NULL,                     -- "MMK" / "YEN" as in your JSON
  FOREIGN KEY (jobPostId) REFERENCES jobPosts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE jobEmploymentTypes (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId INT          NOT NULL UNIQUE,            -- one employment type per job (1:1)
  name      VARCHAR(100) NOT NULL,
  FOREIGN KEY (jobPostId) REFERENCES jobPosts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE jobProperties (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId      INT          NOT NULL,
  jobPropertyKey VARCHAR(100) NOT NULL,
  body           MEDIUMTEXT   NULL,                  -- rich text (HTML); the job title is the row with the title key
  INDEX idxJobPropertyKey (jobPostId, jobPropertyKey),
  FOREIGN KEY (jobPostId) REFERENCES jobPosts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- jobPosts <-> skillKeys (many-to-many)
CREATE TABLE skillSets (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId       INT NOT NULL,
  skillKeyId      INT NOT NULL,
  importanceLevel ENUM('required','preferred') NOT NULL,
  UNIQUE (jobPostId, skillKeyId),
  FOREIGN KEY (jobPostId)  REFERENCES jobPosts(id)  ON DELETE CASCADE,
  FOREIGN KEY (skillKeyId) REFERENCES skillKeys(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE applications (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId INT          NOT NULL,                   -- JSON stores "5" as text: convert to int
  name      VARCHAR(100) NOT NULL,
  email     VARCHAR(255) NOT NULL,
  phone     VARCHAR(30)  NULL,
  gender    VARCHAR(20)  NULL,
  cvPath    VARCHAR(500) NULL,
  appliedAt DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  age       TINYINT UNSIGNED NULL,
  FOREIGN KEY (jobPostId) REFERENCES jobPosts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- OPTIONAL: only needed if a job links to branch rows. jobPosts.location
-- already stores a copied text address, so you can drop this table.
-- CREATE TABLE jobLocations (
--   id         INT AUTO_INCREMENT PRIMARY KEY,
--   jobPostId  INT NOT NULL,
--   locationId INT NOT NULL,
--   UNIQUE (jobPostId, locationId),
--   FOREIGN KEY (jobPostId)  REFERENCES jobPosts(id)  ON DELETE CASCADE,
--   FOREIGN KEY (locationId) REFERENCES locations(id) ON DELETE CASCADE
-- ) ENGINE=InnoDB;

-- ============================================================
-- 5. Standalone tables (auth / system)
-- ============================================================

CREATE TABLE otps (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  otp       VARCHAR(10)  NOT NULL,
  email     VARCHAR(255) NOT NULL,
  attempts  INT     NOT NULL DEFAULT 0,
  used      BOOLEAN NOT NULL DEFAULT FALSE,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idxOtpsEmail (email)
) ENGINE=InnoDB;

CREATE TABLE registerSessions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  sid         VARCHAR(100) NOT NULL UNIQUE,
  step        INT          NOT NULL DEFAULT 1,
  email       VARCHAR(255) NOT NULL,
  packageLvl  INT          NULL,
  otpVerified BOOLEAN      NOT NULL DEFAULT FALSE,
  createdAt   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idxRegisterSessionsEmail (email)
) ENGINE=InnoDB;

CREATE TABLE superAdmins (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  userName     VARCHAR(100) NOT NULL UNIQUE,
  email        VARCHAR(255) NOT NULL UNIQUE,
  passwordHash VARCHAR(255) NOT NULL,
  role         VARCHAR(50)  NOT NULL
) ENGINE=InnoDB;

-- TODO: approvalRequests and companySelectedValues are "unknown" in the ER.
-- Their columns must be defined from the JSON files before writing SQL.
