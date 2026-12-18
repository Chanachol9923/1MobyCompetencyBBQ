import "server-only";
import { db } from "@/lib/db";
import { pathOf } from "@/lib/course-path";

/**
 * The lock of the learning path (owner, 2026-12-18): the courses of one
 * competency at one level are taken one after another (`src/lib/course-path.ts`),
 * so a course stays locked for a learner until every published course before it
 * on its path is completed (`Enrollment.completedAt`). This replaced the list of
 * "courses to finish first" an administrator named per course; that table
 * (`CoursePrerequisite`) is no longer read. Three rules:
 *
 *   - **The server decides.** Every action that moves a course forward (a
 *     chapter, a test paper) asks `unmetPrerequisites` first; the lock on the
 *     card and the course page only explains what the server will refuse.
 *   - **Nobody is locked out mid-course.** Someone who already has progress in
 *     the course — a pre-test, a chapter, a completion — carries on, even if
 *     the order was changed after they started.
 *   - **Only courses one can take count.** A course before it that is not
 *     published cannot be finished, so it never holds anything locked.
 */

/** A course another one requires, with this learner's progress in it. */
export type RequiredCourse = {
  id: string;
  slug: string;
  titleEn: string;
  titleTh: string | null;
  progress: number;
  complete: boolean;
};

/** Where a course stands for one learner. */
export type CourseLock = {
  /** every published course before it on its path, met or not, in path order */
  required: RequiredCourse[];
  /** the required courses not completed yet; empty when the course is open */
  missing: RequiredCourse[];
  locked: boolean;
};

type Link = {
  courseId: string;
  requires: { id: string; slug: string; titleEn: string; titleTh: string | null; chapters: number };
};

const PATH_FIELDS = { id: true, competencyId: true, level: true, pathOrder: true, titleEn: true } as const;

/** What each of these courses (all of them when no ids) requires: the published courses before it on its path. */
async function loadLinks(courseIds?: string[]): Promise<Link[]> {
  if (courseIds && !courseIds.length) return [];
  const targets = await db.course.findMany({
    where: { ...(courseIds ? { id: { in: courseIds } } : {}), competencyId: { not: null }, level: { not: null }, status: { not: "ARCHIVED" } },
    select: PATH_FIELDS,
  });
  if (!targets.length) return [];
  const groups = [...new Map(targets.map((c) => [`${c.competencyId}:${c.level}`, { competencyId: c.competencyId, level: c.level }])).values()];
  const onPaths = await db.course.findMany({
    where: { status: { not: "ARCHIVED" }, OR: groups },
    select: { ...PATH_FIELDS, status: true, slug: true, titleTh: true, _count: { select: { chapters: true } } },
  });
  return targets.flatMap((c) => {
    const path = pathOf(onPaths, c.competencyId, c.level);
    const at = path.findIndex((x) => x.id === c.id);
    return path
      .slice(0, Math.max(0, at))
      .filter((b) => b.status === "PUBLISHED")
      .map((b) => ({
        courseId: c.id,
        requires: { id: b.id, slug: b.slug, titleEn: b.titleEn, titleTh: b.titleTh, chapters: b._count.chapters },
      }));
  });
}

/**
 * Where each of these courses stands for one learner. A course with no
 * prerequisites is absent from the map — absent means open.
 */
export async function getCourseLocks(
  employeeId: string,
  courseIds?: string[],
): Promise<Map<string, CourseLock>> {
  const links = await loadLinks(courseIds);
  const out = new Map<string, CourseLock>();
  if (!links.length) return out;

  const targets = [...new Set(links.map((l) => l.courseId))];
  const requiredIds = [...new Set(links.map((l) => l.requires.id))];
  const [enrolments, pre] = await Promise.all([
    db.enrollment.findMany({
      where: { employeeId, courseId: { in: [...new Set([...targets, ...requiredIds])] } },
      select: { courseId: true, completedAt: true, _count: { select: { chapters: true } } },
    }),
    db.testResult.findMany({
      where: { employeeId, courseId: { in: targets }, kind: "PRE" },
      select: { courseId: true },
    }),
  ]);
  const enrolled = new Map(enrolments.map((e) => [e.courseId, e]));
  const startedPre = new Set(pre.map((p) => p.courseId));

  for (const courseId of targets) {
    const required = links
      .filter((l) => l.courseId === courseId)
      .map(({ requires: r }): RequiredCourse => {
        const e = enrolled.get(r.id);
        const complete = Boolean(e?.completedAt);
        const progress = complete
          ? 100
          : e && r.chapters > 0
            ? Math.min(99, Math.round((e._count.chapters / r.chapters) * 100))
            : 0;
        return { id: r.id, slug: r.slug, titleEn: r.titleEn, titleTh: r.titleTh, progress, complete };
      });
    const own = enrolled.get(courseId);
    // progress of one's own in this course keeps it open whatever was added since
    const started = Boolean(own?.completedAt) || (own?._count.chapters ?? 0) > 0 || startedPre.has(courseId);
    const missing = started ? [] : required.filter((r) => !r.complete);
    out.set(courseId, { required, missing, locked: missing.length > 0 });
  }
  return out;
}

/** What still stands between this learner and this course; empty = go ahead. */
export async function unmetPrerequisites(employeeId: string, courseId: string): Promise<RequiredCourse[]> {
  return (await getCourseLocks(employeeId, [courseId])).get(courseId)?.missing ?? [];
}

/* -------------------------------------------------------------- assignment */

/** Every course → the ids of the published courses before it on its path. */
export async function getAllPrerequisiteIds(): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const l of await loadLinks()) out.set(l.courseId, [...(out.get(l.courseId) ?? []), l.requires.id]);
  return out;
}
