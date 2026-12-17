-- Files a learner can take away from a chapter: handouts, slides, templates.
-- Only adds a table; nothing that exists is touched.
CREATE TABLE "ChapterFile" (
  "id" TEXT NOT NULL,
  "chapterId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "name" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "bytes" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChapterFile_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ChapterFile_chapterId_sortOrder_idx" ON "ChapterFile"("chapterId", "sortOrder");

ALTER TABLE "ChapterFile" ADD CONSTRAINT "ChapterFile_chapterId_fkey"
  FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ChapterFile" ENABLE ROW LEVEL SECURITY;
