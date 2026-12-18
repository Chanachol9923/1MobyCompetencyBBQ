-- The order of the courses of one competency at one level (owner, 2026-12-18):
-- 1, 2, 3 are taken one after another; a course is locked until the ones
-- before it on its path are complete. Null means it is not on a path.
-- Only adds a column; nothing that exists is touched.
ALTER TABLE "Course" ADD COLUMN "pathOrder" INTEGER;
ALTER TABLE "Course" ADD CONSTRAINT "Course_pathOrder_check" CHECK ("pathOrder" IS NULL OR "pathOrder" >= 1);
CREATE INDEX "Course_competencyId_level_pathOrder_idx" ON "Course"("competencyId", "level", "pathOrder");
