-- DESTRUCTIVE: removes the weighting of the competency groups for good.
-- Each competency keeps its own whole score and nothing is combined into a
-- total, so nothing reads these columns any more.
--
-- Deploy the code that stopped reading them FIRST, then run this: the version
-- before it selects these columns and would fail without them.

ALTER TABLE "AssessmentCycle"
  DROP CONSTRAINT "AssessmentCycle_weights_range",
  DROP CONSTRAINT "AssessmentCycle_weights_total",
  DROP COLUMN "weightKpi",
  DROP COLUMN "weightCore",
  DROP COLUMN "weightFunctional",
  DROP COLUMN "weightManagerial";
