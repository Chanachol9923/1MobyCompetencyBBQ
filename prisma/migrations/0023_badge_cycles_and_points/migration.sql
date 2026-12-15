-- Badges that can be earned again every assessment cycle, points for getting a
-- badge, and the badges on the learning-streak track. Nothing is deleted, and
-- the code that is live before this ships keeps working, so run it BEFORE the push.

-- ------------------------------------------------- once, or once per cycle
ALTER TABLE "Badge" ADD COLUMN "perCycle" BOOLEAN NOT NULL DEFAULT false;

-- '' for a badge earned once and kept; the cycle's key for one earned per cycle
ALTER TABLE "EmployeeBadge" ADD COLUMN "cycleKey" TEXT NOT NULL DEFAULT '';
ALTER TABLE "EmployeeBadge"
  DROP CONSTRAINT "EmployeeBadge_pkey",
  ADD CONSTRAINT "EmployeeBadge_pkey" PRIMARY KEY ("employeeId", "badgeId", "cycleKey");

-- ------------------------------------------------------- one-off points
-- Each of these pays out once, even if two requests race.
DROP INDEX IF EXISTS "PointLedger_award_once";
CREATE UNIQUE INDEX "PointLedger_award_once"
  ON "PointLedger" ("employeeId", "refType", "refId")
  WHERE "refType" IN ('Assessment', 'Course', 'CourseCertificate', 'LearningPath', 'Short', 'Document',
                      'Chapter', 'PreTest', 'IdpGoal', 'StreakDay', 'StreakMilestone');

-- ------------------------------------------------------- the badges themselves
-- Points only where none were set: an amount an administrator chose stays.
UPDATE "Badge" SET "points" = 30 WHERE "points" = 0 AND "key" = 'self-aware';
UPDATE "Badge" SET "points" = 50 WHERE "points" = 0 AND "key" <> 'self-aware';

-- a self assessment is done every cycle, so its badge comes round again too
UPDATE "Badge" SET "perCycle" = true WHERE "key" = 'self-aware';

-- the seeded colours were pale, six of them plain grey, and vanished at medal size
UPDATE "Badge" b SET "tone" = v.tone
FROM (VALUES
  ('code-master',       'from-[#7aa7ff] to-[#f0b27a]', 'from-[#2f6bff] to-[#e0772a]'),
  ('speed-demon',       'from-[#5b9bff] to-[#9ad0ff]', 'from-[#f59300] to-[#e8410f]'),
  ('team-player',       'from-[#6fb1ff] to-[#c9e2ff]', 'from-[#1f8fff] to-[#0052cc]'),
  ('learning-champion', 'from-[#8fc0ff] to-[#ffd9a8]', 'from-[#00a35a] to-[#006bff]'),
  ('mentor',            'from-[#7aa7ff] to-[#bcd8ff]', 'from-[#e8487f] to-[#a82a6b]'),
  ('innovation-leader', 'from-[#e6e6e6] to-[#f2f2f2]', 'from-[#e09400] to-[#b86a00]'),
  ('problem-solver',    'from-[#e6e6e6] to-[#f2f2f2]', 'from-[#0a9aa8] to-[#0b5f8a]'),
  ('architect',         'from-[#e6e6e6] to-[#f2f2f2]', 'from-[#7a5af8] to-[#4a2fc0]'),
  ('certified',         'from-[#e6e6e6] to-[#f2f2f2]', 'from-[#0b1b3f] to-[#006bff]'),
  ('path-finisher',     'from-[#e6e6e6] to-[#f2f2f2]', 'from-[#00a814] to-[#057a3c]'),
  ('self-aware',        'from-[#e6e6e6] to-[#f2f2f2]', 'from-[#8a4fe0] to-[#e0559b]')
) AS v("key", "old", "tone")
WHERE b."key" = v."key" AND b."tone" = v."old";

INSERT INTO "Badge" ("id", "key", "nameEn", "nameTh", "requirementEn", "requirementTh", "points", "tone", "source", "target", "active", "perCycle")
VALUES
  ('badge_streak_7',   'streak-7',   'One-Week Fire',    'ไฟหนึ่งสัปดาห์', 'Feed the fire 7 days in a row',   'เติมไฟต่อเนื่อง 7 วัน',   20,  'from-[#ffb02e] to-[#ff5a00]', 'streak', 7,   true, false),
  ('badge_streak_30',  'streak-30',  'One-Month Fire',   'ไฟหนึ่งเดือน',   'Feed the fire 30 days in a row',  'เติมไฟต่อเนื่อง 30 วัน',  50,  'from-[#ff7a1a] to-[#d81f4a]', 'streak', 30,  true, false),
  ('badge_streak_100', 'streak-100', 'Hundred-Day Fire', 'ไฟร้อยวัน',      'Feed the fire 100 days in a row', 'เติมไฟต่อเนื่อง 100 วัน', 100, 'from-[#e0337a] to-[#6a2fd0]', 'streak', 100, true, false),
  ('badge_streak_365', 'streak-365', 'Eternal Fire',     'ไฟนิรันดร์',     'Feed the fire 365 days in a row', 'เติมไฟต่อเนื่อง 365 วัน', 300, 'from-[#1c1e29] to-[#f59300]', 'streak', 365, true, false)
ON CONFLICT ("key") DO NOTHING;

-- ------------------------------------------------------------- no double pay
-- A self assessment used to pay its 30 points directly; now its badge does.
-- Whoever was already paid gets the badge here, so it cannot pay them again.
INSERT INTO "EmployeeBadge" ("employeeId", "badgeId", "cycleKey", "earnedAt")
SELECT DISTINCT ON (l."employeeId", c."key") l."employeeId", b."id", c."key", COALESCE(a."submittedAt", l."createdAt")
FROM "PointLedger" l
JOIN "Assessment" a ON a."id" = l."refId"
JOIN "AssessmentCycle" c ON c."id" = a."cycleId"
JOIN "Badge" b ON b."key" = 'self-aware'
WHERE l."refType" = 'Assessment' AND l."delta" > 0
ORDER BY l."employeeId", c."key", l."createdAt"
ON CONFLICT DO NOTHING;
