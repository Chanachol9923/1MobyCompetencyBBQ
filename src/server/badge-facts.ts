import "server-only";
import { db } from "@/lib/db";
import type { Condition } from "@/lib/badge-rule";
import { getGapRows } from "@/server/competency";

/** The cycle a per-cycle badge counts in; null counts everything. */
export type Window = { id: string; startsAt: Date } | null;

/**
 * How far a person is on one condition of a badge's rule: the number it is
 * compared with. `streakDays` is the current run (within the cycle when it
 * counts per cycle), worked out once by the caller.
 */
export async function measure(
  employeeId: string,
  c: Condition,
  win: Window,
  streakDays: number,
): Promise<number> {
  const since = win?.startsAt;
  const cat = c.cat ? { category: c.cat } : undefined;
  switch (c.m) {
    case "course":
      return db.enrollment.count({
        where: { employeeId, courseId: c.course ?? "", completedAt: since ? { gte: since } : { not: null } },
      });
    case "courses":
      return db.enrollment.count({
        where: { employeeId, completedAt: since ? { gte: since } : { not: null }, ...(cat ? { course: cat } : {}) },
      });
    case "chapters":
      return db.chapterProgress.count({
        where: {
          enrollment: { employeeId },
          ...(since ? { completedAt: { gte: since } } : {}),
          ...(cat ? { chapter: { course: cat } } : {}),
        },
      });
    case "postTest": {
      const rows = await db.testResult.findMany({
        where: {
          employeeId,
          kind: "POST",
          score: { gte: c.score ?? 80 },
          ...(since ? { takenAt: { gte: since } } : {}),
          ...(cat ? { course: cat } : {}),
        },
        distinct: ["courseId"],
        select: { courseId: true },
      });
      return rows.length;
    }
    case "certificates":
      return db.certificate.count({
        where: { employeeId, ...(since ? { issuedAt: { gte: since } } : {}), ...(cat ? { course: cat } : {}) },
      });
    case "paths":
      return db.pathCompletion.count({ where: { employeeId, ...(since ? { completedAt: { gte: since } } : {}) } });
    case "assessments":
      // the person's own self assessments, not reviews they wrote of others
      return db.assessment.count({
        where: { subjectId: employeeId, mode: "SELF", submittedAt: { not: null }, ...(win ? { cycleId: win.id } : {}) },
      });
    case "onTarget": {
      const rows = await getGapRows(employeeId);
      return rows.filter((r) => r.score !== null && r.score >= r.expected && (!c.cat || r.group === c.cat)).length;
    }
    case "goals":
      return db.idpGoal.count({ where: { employeeId, completedAt: since ? { gte: since } : { not: null } } });
    case "streak":
      return streakDays;
    case "points": {
      const sum = await db.pointLedger.aggregate({
        where: { employeeId, delta: { gt: 0 }, ...(since ? { createdAt: { gte: since } } : {}) },
        _sum: { delta: true },
      });
      return sum._sum.delta ?? 0;
    }
    case "badge":
      return (await db.employeeBadge.count({ where: { employeeId, badge: { key: c.badge ?? "" } } })) > 0 ? 1 : 0;
  }
}
