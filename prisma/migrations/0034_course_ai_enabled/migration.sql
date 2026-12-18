-- Moby, the study assistant, can be switched off per course by an administrator (owner, 2026-12-19).
-- Every existing course keeps it on.
ALTER TABLE "Course" ADD COLUMN "aiEnabled" BOOLEAN NOT NULL DEFAULT true;
