-- Login streak: one row per employee per day they opened the system, counted
-- in Bangkok calendar days. The first page of the day records it (and shows
-- the fire animation); the streak, its "frozen" state after 1-3 missed days
-- and its reset after more are computed from these rows in the app
-- (src/lib/streak.ts). Additive only - nothing existing is changed.

CREATE TABLE "LoginDay" (
    "employeeId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginDay_pkey" PRIMARY KEY ("employeeId", "day")
);

ALTER TABLE "LoginDay" ADD CONSTRAINT "LoginDay_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- the app reaches it through the server only
ALTER TABLE "LoginDay" ENABLE ROW LEVEL SECURITY;
