-- Job portal schema — new-schema table separation/names with old-style data types.
-- Old nullability, UNIQUE keys and FK behavior are preserved where they existed.
-- Run top to bottom; every FK target is created before it is referenced.

CREATE DATABASE IF NOT EXISTS jobPortal
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE jobPortal;

-- ============================================================
-- 1. Lookup / standalone tables
-- ============================================================

CREATE TABLE countries (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  countryCode  CHAR(2)      NOT NULL UNIQUE,   -- old `code` column, new name
  name         VARCHAR(100) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE jobGroups (
  id    INT AUTO_INCREMENT PRIMARY KEY,
  name  VARCHAR(150) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE employmentTypes (
  id    INT AUTO_INCREMENT PRIMARY KEY,
  name  VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE jobSectionTitles (
  id    INT AUTO_INCREMENT PRIMARY KEY,
  name  VARCHAR(150) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE superAdmins (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  userName      VARCHAR(100) NOT NULL UNIQUE,
  email         VARCHAR(255) NOT NULL UNIQUE,
  passwordHash  VARCHAR(255) NOT NULL,
  role          VARCHAR(50)  NOT NULL
) ENGINE=InnoDB;

CREATE TABLE otps (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  otp        VARCHAR(10)  NOT NULL,
  email      VARCHAR(255) NOT NULL,
  attempts   INT          NOT NULL DEFAULT 0,
  used       BOOLEAN      NOT NULL DEFAULT FALSE,
  createdAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expiresAt  DATETIME     NOT NULL,            -- set in code: createdAt + 2 days
  INDEX idxOtpsEmail (email)
) ENGINE=InnoDB;

CREATE TABLE registerSessions (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  sid          VARCHAR(100) NOT NULL UNIQUE,
  step         INT          NOT NULL DEFAULT 1,
  email        VARCHAR(255) NOT NULL,
  packageLvl   INT          NULL,
  otpVerified  BOOLEAN      NOT NULL DEFAULT FALSE,
  createdAt    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expiresAt    DATETIME     NOT NULL,          -- set in code: createdAt + 2 days
  INDEX idxRegisterSessionsEmail (email)
) ENGINE=InnoDB;

-- ============================================================
-- 2. Companies and admins
-- ============================================================

CREATE TABLE companies (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(200) NOT NULL,
  prefix       VARCHAR(20)  NULL,
  logo         VARCHAR(500) NULL,
  companyPhone VARCHAR(30)  NULL,
  description  TEXT         NULL,
  -- Kept from the old system: public display selections (only JSON columns).
  displayLocationIds JSON NULL,
  displayImages      JSON NULL
) ENGINE=InnoDB;

CREATE TABLE admins (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  companyId    INT          NULL,
  name         VARCHAR(100) NOT NULL,
  username     VARCHAR(100) NOT NULL UNIQUE,
  email        VARCHAR(255) NOT NULL UNIQUE,
  passwordHash VARCHAR(255) NOT NULL,
  role         ENUM('admin','chief') NOT NULL DEFAULT 'admin',
  FOREIGN KEY (companyId) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE assignments (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  adminId    INT NOT NULL,
  jobGroupId INT NOT NULL,
  UNIQUE (adminId, jobGroupId),
  FOREIGN KEY (adminId)    REFERENCES admins(id)    ON DELETE CASCADE,
  FOREIGN KEY (jobGroupId) REFERENCES jobGroups(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE plans (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  companyId  INT     NOT NULL UNIQUE,
  startDate  DATE    NOT NULL,
  endDate    DATE    NOT NULL,
  packageLvl INT     NOT NULL,                 -- number of days
  isActive   BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (endDate >= startDate),
  FOREIGN KEY (companyId) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE companyImages (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  companyId INT          NOT NULL,
  url       VARCHAR(500) NOT NULL,
  FOREIGN KEY (companyId) REFERENCES companies(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- address is the single branch text: admin-typed/public value (old displayAddress type).
-- Map-pin suggestions are kept only in client state, never stored here.
CREATE TABLE locations (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  companyId   INT           NOT NULL,
  countryId   INT           NULL,   -- old `country` was nullable
  postalCodes VARCHAR(50)   NULL,
  title       VARCHAR(100)  NOT NULL,
  address     VARCHAR(500)  NOT NULL,
  latitude    DECIMAL(10,7) NULL,
  longitude   DECIMAL(10,7) NULL,
  createdAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (companyId) REFERENCES companies(id) ON DELETE CASCADE,
  FOREIGN KEY (countryId) REFERENCES countries(id)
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
-- 4. Job posts and child tables
-- ============================================================

CREATE TABLE jobPosts (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  jobGroupId INT          NOT NULL,
  companyId  INT          NOT NULL,
  countryId  INT          NULL,
  location   VARCHAR(500) NULL,
  startDate  DATE         NOT NULL,
  endDate    DATE         NOT NULL,
  createdAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (endDate >= startDate),
  FOREIGN KEY (jobGroupId) REFERENCES jobGroups(id),
  FOREIGN KEY (companyId)  REFERENCES companies(id) ON DELETE CASCADE,
  FOREIGN KEY (countryId)  REFERENCES countries(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE jobStatus (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId INT     NOT NULL UNIQUE,
  isActive  BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (jobPostId) REFERENCES jobPosts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE jobImages (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId INT          NOT NULL,
  url       VARCHAR(500) NOT NULL,
  FOREIGN KEY (jobPostId) REFERENCES jobPosts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE jobSalaries (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId  INT           NOT NULL UNIQUE,
  salaryMin  DECIMAL(12,2) NULL,
  salaryMax  DECIMAL(12,2) NULL,
  salaryType VARCHAR(20)   NOT NULL,
  currency   VARCHAR(10)   NULL,
  FOREIGN KEY (jobPostId) REFERENCES jobPosts(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE jobLocations (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId  INT NOT NULL,
  locationId INT NOT NULL,
  UNIQUE (jobPostId, locationId),
  FOREIGN KEY (jobPostId)  REFERENCES jobPosts(id)  ON DELETE CASCADE,
  FOREIGN KEY (locationId) REFERENCES locations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE jobEmploymentTypes (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId        INT NOT NULL UNIQUE,
  employmentTypeId INT NOT NULL,
  FOREIGN KEY (jobPostId)        REFERENCES jobPosts(id)        ON DELETE CASCADE,
  FOREIGN KEY (employmentTypeId) REFERENCES employmentTypes(id)
) ENGINE=InnoDB;

-- jobPropertyKey remains the free-text value admins type. sectionTitleId is a
-- nullable convenience link filled only when the key exactly matches a preset.
CREATE TABLE jobProperties (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId      INT          NOT NULL,
  sectionTitleId INT          NULL,
  jobPropertyKey VARCHAR(100) NOT NULL,
  body           MEDIUMTEXT   NULL,
  INDEX idxJobPropertyKey (jobPostId, jobPropertyKey),
  FOREIGN KEY (jobPostId)      REFERENCES jobPosts(id)       ON DELETE CASCADE,
  FOREIGN KEY (sectionTitleId) REFERENCES jobSectionTitles(id)
) ENGINE=InnoDB;

CREATE TABLE jobSkills (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId       INT NOT NULL,
  skillKeyId      INT NOT NULL,
  importanceLevel TINYINT UNSIGNED NULL,   -- 1 = Required, 2 = Preferred
  UNIQUE (jobPostId, skillKeyId),
  FOREIGN KEY (jobPostId)  REFERENCES jobPosts(id)  ON DELETE CASCADE,
  FOREIGN KEY (skillKeyId) REFERENCES skillKeys(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE applications (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  jobPostId INT          NOT NULL,
  name      VARCHAR(100) NOT NULL,
  email     VARCHAR(255) NOT NULL,
  phone     VARCHAR(30)  NULL,
  birthDate DATE         NULL,
  cvPath    VARCHAR(500) NULL,
  appliedAt DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status    VARCHAR(30)  NOT NULL DEFAULT 'pending',
  FOREIGN KEY (jobPostId) REFERENCES jobPosts(id) ON DELETE CASCADE
) ENGINE=InnoDB;
