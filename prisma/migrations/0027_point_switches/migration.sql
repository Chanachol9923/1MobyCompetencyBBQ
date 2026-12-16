-- Each way of earning points can be switched off and on again without losing
-- its amount. Only adds; everything starts switched on, as it is today. The
-- keys 'badge' and 'selfAssessment' carry no amount of their own: they switch
-- the points that badges hold.
ALTER TABLE "PointRule" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "LearningPath" ADD COLUMN "projectPointsOn" BOOLEAN NOT NULL DEFAULT true;

INSERT INTO "PointRule" ("key", "points") VALUES
  ('badge', 0),
  ('selfAssessment', 0)
ON CONFLICT ("key") DO NOTHING;
