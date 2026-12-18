-- An administrator can pick a badge's picture (owner, 2026-12-19).
-- Empty keeps the picture each badge has by its key, so nothing changes until one is picked.
ALTER TABLE "Badge" ADD COLUMN "icon" TEXT;
ALTER TABLE "Badge" ADD CONSTRAINT "Badge_icon_len" CHECK ("icon" IS NULL OR char_length("icon") BETWEEN 1 AND 40);
