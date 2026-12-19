-- What earns a badge (owner, 2026-12-19): ways to earn it, each a few
-- conditions; read by `readRule` in src/lib/badge-rule.ts. Empty falls back to
-- the old `source` and `target`. Every badge is earned by itself now.
ALTER TABLE "Badge" ADD COLUMN "rule" JSONB;
ALTER TABLE "Badge" ADD CONSTRAINT "Badge_rule_shape"
  CHECK ("rule" IS NULL OR (jsonb_typeof("rule") = 'object' AND length("rule"::text) <= 4000));
