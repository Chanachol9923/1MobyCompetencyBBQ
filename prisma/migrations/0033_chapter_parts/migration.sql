-- A chapter can hold several clips or documents (owner, 2026-12-18): a file of
-- the chapter marked "in the lesson" is played or read as a further part of it,
-- after the chapter's own video or PDF. Unmarked files stay files to take away.
-- Only adds a column with a default; nothing that exists changes meaning.
ALTER TABLE "ChapterFile" ADD COLUMN "inLesson" BOOLEAN NOT NULL DEFAULT false;
