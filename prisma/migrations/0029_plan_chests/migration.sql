-- The plan (IDP) is now a map: every competency is a stronghold, and inside it
-- a chest stands before each course's post-test and a big one at the end.
-- What they pay is an administrator's to change, like the other rules. Only adds.
INSERT INTO "PointRule" ("key", "points") VALUES
  ('planChest', 10),
  ('planKeep', 50)
ON CONFLICT ("key") DO NOTHING;

-- each is opened once, even if two requests race
DROP INDEX IF EXISTS "PointLedger_award_once";
CREATE UNIQUE INDEX "PointLedger_award_once"
  ON "PointLedger" ("employeeId", "refType", "refId")
  WHERE "refType" IN ('Assessment', 'Course', 'CourseCertificate', 'LearningPath', 'Short', 'Document',
                      'Chapter', 'PreTest', 'IdpGoal', 'StreakDay', 'StreakMilestone', 'PathChest',
                      'PlanChest', 'PlanKeep');
