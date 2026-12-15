-- The one badge a person pins next to their name: on their dashboard, in the
-- menu and on the leaderboard. Additive, so run it BEFORE the code that reads it.

ALTER TABLE "Employee" ADD COLUMN "featuredBadgeId" TEXT;

ALTER TABLE "Employee"
  ADD CONSTRAINT "Employee_featuredBadgeId_fkey"
  FOREIGN KEY ("featuredBadgeId") REFERENCES "Badge"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Employee_featuredBadgeId_idx" ON "Employee"("featuredBadgeId");
