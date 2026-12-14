-- A position sits on one career role ("Senior Software Engineer" is a Senior,
-- "Software Engineering Manager" a Manager). The admin form then fills the
-- career role from the position, and an employee can no longer be a Director
-- in an Expertise position. Nullable: a position nobody has placed yet accepts
-- any role, as before. Additive only - no row is deleted or changed except the
-- new column being filled in.

ALTER TABLE "Position" ADD COLUMN "jobRoleId" TEXT;

ALTER TABLE "Position" ADD CONSTRAINT "Position_jobRoleId_fkey" FOREIGN KEY ("jobRoleId") REFERENCES "JobRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Position_jobRoleId_idx" ON "Position"("jobRoleId");

-- Fill it in from the title, most specific word first; a title that names no
-- level ("Software Engineer") is the entry level. Same rule as
-- `careerRoleKeyOfTitle` in src/lib/org-rules.ts, which the seed uses.
UPDATE "Position" p
SET "jobRoleId" = r."id"
FROM "JobRole" r
WHERE p."jobRoleId" IS NULL
  AND r."key" = CASE
    WHEN p."name" ~* '(chief|\mceo\M|\mcto\M|\mcoo\M|\mcfo\M|c[- ]?suite)' THEN 'c-suite'
    WHEN p."name" ~* 'director' THEN 'director'
    WHEN p."name" ~* 'manager' THEN 'manager'
    WHEN p."name" ~* 'specialist[- ]?lead' THEN 'specialist-lead'
    WHEN p."name" ~* '(team[- ]?lead|\mlead\M)' THEN 'team-lead'
    WHEN p."name" ~* 'expert' THEN 'expertise'
    WHEN p."name" ~* 'specialist' THEN 'specialist'
    WHEN p."name" ~* 'senior' THEN 'senior'
    ELSE 'executive'
  END;
