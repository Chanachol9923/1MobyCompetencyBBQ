-- A person's own whiteboards: what they draw and write beside a lesson or on
-- top of one of its files. Only adds two tables.
CREATE TABLE "Whiteboard" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "courseId" TEXT,
  -- what it is about: lesson:<chapter id> or file:<address>
  "key" TEXT NOT NULL,
  "titleEn" TEXT NOT NULL,
  "titleTh" TEXT,
  "paper" TEXT NOT NULL DEFAULT 'dots',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Whiteboard_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Whiteboard_paper_check" CHECK ("paper" IN ('dots', 'grid', 'lines', 'plain'))
);
CREATE UNIQUE INDEX "Whiteboard_employeeId_key_key" ON "Whiteboard"("employeeId", "key");
CREATE INDEX "Whiteboard_courseId_idx" ON "Whiteboard"("courseId");

CREATE TABLE "WhiteboardPage" (
  "boardId" TEXT NOT NULL,
  "page" INTEGER NOT NULL,
  "items" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WhiteboardPage_pkey" PRIMARY KEY ("boardId", "page"),
  CONSTRAINT "WhiteboardPage_page_check" CHECK ("page" BETWEEN 1 AND 200)
);

ALTER TABLE "Whiteboard" ADD CONSTRAINT "Whiteboard_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- the notes outlive the course they were taken in
ALTER TABLE "Whiteboard" ADD CONSTRAINT "Whiteboard_courseId_fkey"
  FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "WhiteboardPage" ADD CONSTRAINT "WhiteboardPage_boardId_fkey"
  FOREIGN KEY ("boardId") REFERENCES "Whiteboard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Whiteboard" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WhiteboardPage" ENABLE ROW LEVEL SECURITY;
