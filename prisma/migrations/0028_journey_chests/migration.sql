-- A training journey can hold chests: one stands after a course and pays its
-- points once when the person has finished everything up to it. 0 means no
-- chest there. Only adds.
ALTER TABLE "LearningPathStep" ADD COLUMN "chestPoints" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "LearningPathStep" ADD CONSTRAINT "LearningPathStep_chestPoints_check"
  CHECK ("chestPoints" BETWEEN 0 AND 1000);

-- the journeys that exist get two each, after their second and fourth course
UPDATE "LearningPathStep" SET "chestPoints" = 20 WHERE "sortOrder" IN (1, 3);

-- a chest is opened once, even if two requests race
DROP INDEX IF EXISTS "PointLedger_award_once";
CREATE UNIQUE INDEX "PointLedger_award_once"
  ON "PointLedger" ("employeeId", "refType", "refId")
  WHERE "refType" IN ('Assessment', 'Course', 'CourseCertificate', 'LearningPath', 'Short', 'Document',
                      'Chapter', 'PreTest', 'IdpGoal', 'StreakDay', 'StreakMilestone', 'PathChest');
