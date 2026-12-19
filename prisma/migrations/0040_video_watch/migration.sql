-- How far each person has watched each uploaded video (owner, 2026-12-20): a
-- video cannot be skipped, only moved about in up to where it was watched, and
-- it is finished at its end. Adds one table; nothing else is touched.

CREATE TABLE "VideoWatch" (
  "employeeId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "mediaUrl" TEXT NOT NULL,
  "durationSec" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "reachedSec" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "lastSec" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VideoWatch_pkey" PRIMARY KEY ("employeeId", "itemId"),
  CONSTRAINT "VideoWatch_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VideoWatch_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ChapterItem"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "VideoWatch_itemId_idx" ON "VideoWatch"("itemId");

-- reached only through the app's own server, like every other table
ALTER TABLE "VideoWatch" ENABLE ROW LEVEL SECURITY;
