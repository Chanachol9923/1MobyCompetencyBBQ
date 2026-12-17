import "server-only";
import type { CourseCategory } from "@prisma/client";
import { db } from "@/lib/db";

/** One course on one of the two small islands of the world map. */
export type IsleCourse = {
  slug: string;
  titleEn: string;
  titleTh: string | null;
  category: CourseCategory;
  /** chapters done out of all, as a whole percent; 100 once the course is complete */
  progress: number;
  complete: boolean;
};

export type SideIsles = {
  /** courses the person's manager put in their plan, every side together */
  fromManager: IsleCourse[];
  /** courses the person started of their own accord: nobody assigned them */
  ownChoice: IsleCourse[];
};

/**
 * The two small islands beside the sides of competencies on the map of the
 * plan (owner, 2026-12-18): what the manager assigned, and what the person
 * took up themselves. Read only, worked out from goals, assignments and
 * enrolments; nothing about them is stored.
 */
export async function getSideIsles(employeeId: string): Promise<SideIsles> {
  const [goals, assigned, enrolled] = await Promise.all([
    db.idpGoal.findMany({
      where: { employeeId, courseId: { not: null }, createdById: { not: null } },
      select: { courseId: true, createdById: true },
    }),
    db.courseAssignment.findMany({ where: { employeeId }, select: { courseId: true } }),
    db.enrollment.findMany({
      where: { employeeId },
      select: {
        courseId: true,
        completedAt: true,
        startedAt: true,
        _count: { select: { chapters: true } },
        course: { select: { slug: true, titleEn: true, titleTh: true, category: true, _count: { select: { chapters: true } } } },
      },
      orderBy: { startedAt: "desc" },
    }),
  ]);

  const byManager = new Set(goals.filter((g) => g.createdById !== employeeId).map((g) => g.courseId!));
  const planned = new Set([...goals.map((g) => g.courseId!), ...assigned.map((a) => a.courseId)]);
  const enrolledBy = new Map(enrolled.map((e) => [e.courseId, e]));

  const shape = (c: { slug: string; titleEn: string; titleTh: string | null; category: CourseCategory; _count: { chapters: number } }, e?: (typeof enrolled)[number]): IsleCourse => {
    const complete = Boolean(e?.completedAt);
    const all = c._count.chapters;
    const done = e?._count.chapters ?? 0;
    return {
      slug: c.slug,
      titleEn: c.titleEn,
      titleTh: c.titleTh,
      category: c.category,
      complete,
      progress: complete ? 100 : all ? Math.min(99, Math.round((done / all) * 100)) : 0,
    };
  };

  const managerCourses = byManager.size
    ? await db.course.findMany({
        where: { id: { in: [...byManager] } },
        select: { id: true, slug: true, titleEn: true, titleTh: true, category: true, _count: { select: { chapters: true } } },
      })
    : [];

  return {
    fromManager: managerCourses.map((c) => shape(c, enrolledBy.get(c.id))),
    ownChoice: enrolled.filter((e) => !planned.has(e.courseId)).map((e) => shape(e.course, e)),
  };
}
