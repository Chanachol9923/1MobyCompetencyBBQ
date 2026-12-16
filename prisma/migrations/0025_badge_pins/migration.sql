-- Three badges beside a name instead of one, each in a place of its own.
-- Only adds: "Employee"."featuredBadgeId" stays, because the code that is live
-- until the next deploy still reads it.
CREATE TABLE "BadgePin" (
  "employeeId" TEXT NOT NULL,
  "slot" INTEGER NOT NULL,
  "badgeId" TEXT NOT NULL,
  CONSTRAINT "BadgePin_pkey" PRIMARY KEY ("employeeId", "slot"),
  CONSTRAINT "BadgePin_slot_check" CHECK ("slot" BETWEEN 1 AND 3)
);

CREATE UNIQUE INDEX "BadgePin_employeeId_badgeId_key" ON "BadgePin"("employeeId", "badgeId");
CREATE INDEX "BadgePin_badgeId_idx" ON "BadgePin"("badgeId");

ALTER TABLE "BadgePin" ADD CONSTRAINT "BadgePin_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BadgePin" ADD CONSTRAINT "BadgePin_badgeId_fkey"
  FOREIGN KEY ("badgeId") REFERENCES "Badge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BadgePin" ENABLE ROW LEVEL SECURITY;

-- what is pinned today takes the first place
INSERT INTO "BadgePin" ("employeeId", "slot", "badgeId")
SELECT "id", 1, "featuredBadgeId" FROM "Employee" WHERE "featuredBadgeId" IS NOT NULL;
