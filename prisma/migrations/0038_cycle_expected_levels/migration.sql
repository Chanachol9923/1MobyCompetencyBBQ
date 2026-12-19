-- Expected levels belong to an assessment cycle (owner, 2026-12-19): each cycle
-- keeps its own, set before it starts and locked from its first day, so a
-- change for the next cycle never rewrites the results of one that has run.
-- Adds a table and copies today's levels into every cycle that exists, so
-- nobody's result changes. "ExpectedLevel" stays, as the levels the first
-- cycle starts from. Nothing that exists is touched.
CREATE TABLE "CycleExpectedLevel" (
    "cycleId" TEXT NOT NULL,
    "jobRoleId" TEXT NOT NULL,
    "competencyId" TEXT NOT NULL,
    "level" INTEGER,

    CONSTRAINT "CycleExpectedLevel_pkey" PRIMARY KEY ("cycleId", "jobRoleId", "competencyId"),
    CONSTRAINT "CycleExpectedLevel_level_check" CHECK ("level" IS NULL OR "level" BETWEEN 1 AND 4)
);

CREATE INDEX "CycleExpectedLevel_jobRoleId_idx" ON "CycleExpectedLevel"("jobRoleId");
CREATE INDEX "CycleExpectedLevel_competencyId_idx" ON "CycleExpectedLevel"("competencyId");

ALTER TABLE "CycleExpectedLevel" ADD CONSTRAINT "CycleExpectedLevel_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "AssessmentCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CycleExpectedLevel" ADD CONSTRAINT "CycleExpectedLevel_jobRoleId_fkey" FOREIGN KEY ("jobRoleId") REFERENCES "JobRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CycleExpectedLevel" ADD CONSTRAINT "CycleExpectedLevel_competencyId_fkey" FOREIGN KEY ("competencyId") REFERENCES "Competency"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "CycleExpectedLevel" ("cycleId", "jobRoleId", "competencyId", "level")
SELECT c."id", e."jobRoleId", e."competencyId", e."level"
FROM "AssessmentCycle" c CROSS JOIN "ExpectedLevel" e;

-- the app reaches it through the server only
ALTER TABLE "CycleExpectedLevel" ENABLE ROW LEVEL SECURITY;
