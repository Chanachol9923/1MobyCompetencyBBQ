-- A badge an administrator puts together from a base, a ribbon and an icon
-- (owner, 2026-12-19). Small JSON read by `readDesign` in src/lib/badge-design.ts;
-- empty keeps the plain medal.
ALTER TABLE "Badge" ADD COLUMN "design" JSONB;
ALTER TABLE "Badge" ADD CONSTRAINT "Badge_design_shape"
  CHECK ("design" IS NULL OR (jsonb_typeof("design") = 'object' AND length("design"::text) <= 1000));
