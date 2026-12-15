import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { getAssessedSet } from "@/server/assessed-competencies";
import { getAssignments } from "@/server/course-assignment";
import type { LearningReason } from "@/components/learning/media-types";

export type CourseRelevance = {
  /** why it is shown early; null when it is not about this person in particular */
  reason: LearningReason | null;
  order: number;
};

const ASSIGNED = 0;
const STARTED = 1;
const POSITION = 2;
const OTHER = 3;
const FINISHED = 4;

/**
 * How much each published course concerns this person, the same for courses,
 * shorts and journeys:
 *
 *   1. assigned to them and not finished, soonest due first
 *   2. started and not finished
 *   3. about a competency their position is assessed on
 *   4. everything else
 *   5. finished already
 */
export const getCourseRelevance = cache(async (employeeId: string): Promise<Map<string, CourseRelevance>> => {
  const [courses, enrollments, assignments, assessed] = await Promise.all([
    db.course.findMany({ where: { status: "PUBLISHED" }, select: { id: true, competencyId: true } }),
    db.enrollment.findMany({
      where: { employeeId },
      select: { courseId: true, completedAt: true, _count: { select: { chapters: true } } },
    }),
    getAssignments(employeeId),
    getAssessedSet(employeeId),
  ]);
  const enrolled = new Map(enrollments.map((e) => [e.courseId, e]));
  // the place of each assignment by due date, as a fraction inside its step
  const byDue = [...assignments.values()].sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map((a) => a.courseId);

  return new Map(
    courses.map((c): [string, CourseRelevance] => {
      const mine = enrolled.get(c.id);
      if (mine?.completedAt) return [c.id, { reason: null, order: FINISHED }];
      const due = byDue.indexOf(c.id);
      if (due >= 0) return [c.id, { reason: "assigned", order: ASSIGNED + due / byDue.length }];
      // opening a course enrols them, so only a finished chapter counts as started
      if (mine?._count.chapters) return [c.id, { reason: "started", order: STARTED }];
      if (c.competencyId && assessed.has(c.competencyId)) return [c.id, { reason: "position", order: POSITION }];
      return [c.id, { reason: null, order: OTHER }];
    }),
  );
});

/** The order of a course, or of something with no course. */
export const orderOf = (relevance: Map<string, CourseRelevance>, courseId: string | null | undefined) =>
  (courseId ? relevance.get(courseId)?.order : undefined) ?? OTHER;
