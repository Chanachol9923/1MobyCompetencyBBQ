-- A person works in one or more divisions of their department.
-- "Employee"."divisionId" stays as the first (primary) one, so reports,
-- announcements and team views that read it keep working unchanged.
-- Additive only: a new table, filled from the division each person has today.

CREATE TABLE "EmployeeDivision" (
    "employeeId" TEXT NOT NULL,
    "divisionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeDivision_pkey" PRIMARY KEY ("employeeId", "divisionId")
);

CREATE INDEX "EmployeeDivision_divisionId_idx" ON "EmployeeDivision"("divisionId");

ALTER TABLE "EmployeeDivision" ADD CONSTRAINT "EmployeeDivision_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeDivision" ADD CONSTRAINT "EmployeeDivision_divisionId_fkey"
    FOREIGN KEY ("divisionId") REFERENCES "Division"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EmployeeDivision" ENABLE ROW LEVEL SECURITY;

INSERT INTO "EmployeeDivision" ("employeeId", "divisionId")
SELECT "id", "divisionId" FROM "Employee" WHERE "divisionId" IS NOT NULL
ON CONFLICT DO NOTHING;
