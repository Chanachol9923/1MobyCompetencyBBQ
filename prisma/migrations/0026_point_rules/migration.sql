-- What each thing pays, so an administrator can change it without a deploy.
-- Only adds. The amounts are the ones the code paid until now; points already
-- on the ledger are not touched, here or when an amount changes later.
CREATE TABLE "PointRule" (
  "key" TEXT NOT NULL,
  "points" INTEGER NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PointRule_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "PointRule_points_check" CHECK ("points" BETWEEN 0 AND 1000)
);

ALTER TABLE "PointRule" ENABLE ROW LEVEL SECURITY;

INSERT INTO "PointRule" ("key", "points") VALUES
  ('chapter', 10),
  ('preTest', 5),
  ('postTest', 20),
  ('document', 10),
  ('idpGoal', 20),
  ('streakDay', 1),
  ('streak3', 5),
  ('streak14', 30),
  ('streak60', 80),
  ('streak180', 150),
  ('streakLong', 100);
