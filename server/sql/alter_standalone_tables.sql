-- Align standalone tables with the intended schema (no MySQL JSON column types).
-- - Ensures companies.description exists as TEXT (not JSON).
-- - Drops JSON display-selection columns from an earlier draft if present.
-- - Ensures lookup indexes for OTP / registration-session email queries exist.
-- Safe to run more than once.

USE jobPortal;

DELIMITER //

DROP PROCEDURE IF EXISTS add_standalone_service_columns//

CREATE PROCEDURE add_standalone_service_columns()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'companies'
      AND COLUMN_NAME = 'description'
  ) THEN
    ALTER TABLE companies ADD COLUMN description TEXT NULL AFTER companyPhone;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'companies'
      AND COLUMN_NAME = 'displayImages'
  ) THEN
    ALTER TABLE companies DROP COLUMN displayImages;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'companies'
      AND COLUMN_NAME = 'displayLocationIds'
  ) THEN
    ALTER TABLE companies DROP COLUMN displayLocationIds;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'otps'
      AND INDEX_NAME = 'idxOtpsEmail'
  ) THEN
    ALTER TABLE otps ADD INDEX idxOtpsEmail (email);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'registerSessions'
      AND INDEX_NAME = 'idxRegisterSessionsEmail'
  ) THEN
    ALTER TABLE registerSessions ADD INDEX idxRegisterSessionsEmail (email);
  END IF;
END//

CALL add_standalone_service_columns()//

DROP PROCEDURE IF EXISTS add_standalone_service_columns//

DELIMITER ;
