-- Align group 1 tables with the intended schema.
-- Safe to run more than once.
-- - Removes the packagePlans reference table (not used; labels live in code).
-- - Restores planList to DATE dates, INT packageLvl, no notifiedMilestone.
-- - Removes the default from locations.title.

USE jobPortal;

DELIMITER //

DROP PROCEDURE IF EXISTS align_group1_tables//

CREATE PROCEDURE align_group1_tables()
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'packagePlans'
  ) THEN
    DROP TABLE packagePlans;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'planList'
      AND COLUMN_NAME = 'notifiedMilestone'
  ) THEN
    ALTER TABLE planList DROP COLUMN notifiedMilestone;
  END IF;

  -- Convert old JSON-style labels before changing packageLvl to INT.
  UPDATE planList
  SET packageLvl = CASE CAST(packageLvl AS CHAR)
    WHEN 'Plan 1' THEN 30
    WHEN 'plan1'  THEN 30
    WHEN 'Plan 2' THEN 90
    WHEN 'plan2'  THEN 90
    WHEN 'Plan 3' THEN 180
    WHEN 'plan3'  THEN 180
    WHEN 'Plan 4' THEN 360
    WHEN 'plan4'  THEN 360
    ELSE packageLvl
  END
  WHERE CAST(packageLvl AS CHAR) IN (
    'Plan 1', 'plan1', 'Plan 2', 'plan2',
    'Plan 3', 'plan3', 'Plan 4', 'plan4'
  );

  ALTER TABLE planList
    MODIFY COLUMN startDate DATE NOT NULL,
    MODIFY COLUMN endDate DATE NOT NULL,
    MODIFY COLUMN packageLvl INT NOT NULL;

  IF EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'locations'
      AND COLUMN_NAME = 'title'
      AND COLUMN_DEFAULT IS NOT NULL
  ) THEN
    ALTER TABLE locations MODIFY COLUMN title VARCHAR(100) NOT NULL;
  END IF;
END//

CALL align_group1_tables()//

DROP PROCEDURE IF EXISTS align_group1_tables//

DELIMITER ;
