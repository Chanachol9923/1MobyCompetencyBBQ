-- A chapter becomes a box that holds its content (owner, 2026-12-19): any number
-- of videos and documents, all alike, each with a name, a length and progress of
-- its own. Adds two tables and copies what is there into them; nothing is
-- changed or deleted. The old columns of "Chapter" (kind, body, pages, media)
-- are no longer read and stay until a later migration drops them.

CREATE TABLE "ChapterItem" (
  "id" TEXT NOT NULL,
  "chapterId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "kind" "ChapterKind" NOT NULL DEFAULT 'VIDEO',
  "titleEn" TEXT NOT NULL,
  "titleTh" TEXT,
  "bodyEn" TEXT,
  "bodyTh" TEXT,
  "minutes" INTEGER NOT NULL DEFAULT 0,
  "pages" INTEGER,
  "mediaUrl" TEXT,
  "mediaBytes" INTEGER,
  CONSTRAINT "ChapterItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChapterItem_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ChapterItem_chapterId_sortOrder_idx" ON "ChapterItem"("chapterId", "sortOrder");
CREATE INDEX "ChapterItem_mediaUrl_idx" ON "ChapterItem"("mediaUrl");

CREATE TABLE "ItemProgress" (
  "enrollmentId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ItemProgress_pkey" PRIMARY KEY ("enrollmentId", "itemId"),
  CONSTRAINT "ItemProgress_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ItemProgress_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ChapterItem"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ItemProgress_itemId_idx" ON "ItemProgress"("itemId");

-- reached only through the app's own server, like every other table
ALTER TABLE "ChapterItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ItemProgress" ENABLE ROW LEVEL SECURITY;

-- what each chapter holds today is its first piece of content
INSERT INTO "ChapterItem" ("id", "chapterId", "sortOrder", "kind", "titleEn", "titleTh", "bodyEn", "bodyTh", "minutes", "pages", "mediaUrl", "mediaBytes")
SELECT c."id" || '-1', c."id", 0, (CASE WHEN c."kind" = 'VIDEO' THEN 'VIDEO' ELSE 'PDF' END)::"ChapterKind",
       c."titleEn", c."titleTh", c."bodyEn", c."bodyTh", c."minutes", c."pages", c."mediaUrl", c."mediaBytes"
FROM "Chapter" c;

-- and the further parts some chapters were given follow it
INSERT INTO "ChapterItem" ("id", "chapterId", "sortOrder", "kind", "titleEn", "minutes", "mediaUrl", "mediaBytes")
SELECT f."id", f."chapterId", f."sortOrder" + 1, (CASE WHEN f."name" ILIKE '%.pdf' THEN 'PDF' ELSE 'VIDEO' END)::"ChapterKind",
       regexp_replace(f."name", '\.[A-Za-z0-9]+$', ''), 0, f."url", f."bytes"
FROM "ChapterFile" f
WHERE f."inLesson";

-- a chapter someone has finished is finished in all it holds
INSERT INTO "ItemProgress" ("enrollmentId", "itemId", "completedAt")
SELECT p."enrollmentId", i."id", p."completedAt"
FROM "ChapterProgress" p
JOIN "ChapterItem" i ON i."chapterId" = p."chapterId";
