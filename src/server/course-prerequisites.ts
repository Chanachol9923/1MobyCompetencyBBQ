import "server-only";
import { db } from "@/lib/db";
import { pathOf } from "@/lib/course-path";

/**
 * The lock of the learning path (owner, 2026-12-18): the courses of one
 * competency at one level are taken one after another (`src/lib/course-path.ts`),
 * so a course stays locked for a learner until every published course before it
 * on its path is completed (`Enrollment.completedAt`). Nor can a level be
 * skipped (owner, 2026-12-19): the courses of the lower levels of that competency
 * come first too, except the levels the learner already has by their latest
 * official score. Someone at level 1 who is expected at 3 takes level 2, then
 * level 3; someone at 2 goes straight to level 3. This replaced the list of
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
  /** the level it belongs to */
  level: number;
  progress: number;
  complete: boolean;
};

/** Where a course stands for one learner. */
export type CourseLock = {
  /** every published course that comes before it, met or not: the lower levels, then its own path */
  required: RequiredCourse[];
  /** the required courses not completed yet; empty when the course is open */
  missing: RequiredCourse[];
  locked: boolean;
};

type Link = {
  courseId: string;
  competencyId: string;
  /** the level of the course that waits */
  level: number;
  requires: { id: string; slug: string; titleEn: string; titleTh: string | null; level: number; chapters: number };
};

const PATH_FIELDS = { id: true, competencyId: true, level: true, pathOrder: true, titleEn: true } as const;

/** What comes before each of these courses (all of them when no ids): the published courses of the lower levels of its competency, then those before it on its path. */
async function loadLinks(courseIds?: string[]): Promise<Link[]> {
  if (courseIds && !courseIds.length) return [];
  const targets = await db.course.findMany({
    where: { ...(courseIds ? { id: { in: courseIds } } : {}), competencyId: { not: null }, level: { not: null }, status: { not: "ARCHIVED" } },
    select: PATH_FIELDS,
  });
  if (!targets.length) return [];
  const onPaths = await db.course.findMany({
    where: { status: { not: "ARCHIVED" }, level: { not: null }, competencyId: { in: [...new Set(targets.map((c) => c.competencyId!))] } },
    select: { ...PATH_FIELDS, status: true, slug: true, titleTh: true, _count: { select: { chapters: true } } },
  });
  return targets.flatMap((c) => {
    const path = pathOf(onPaths, c.competencyId, c.level);
    const at = path.findIndex((x) => x.id === c.id);
    const lower = [1, 2, 3].filter((l) => l < c.level!).flatMap((l) => pathOf(onPaths, c.competencyId, l));
    return [...lower, ...path.slice(0, Math.max(0, at))]
      // one without a chapter cannot be finished either
      .filter((b) => b.status === "PUBLISHED" && b._count.chapters > 0)
      .map((b) => ({
        courseId: c.id,
        competencyId: c.competencyId!,
        level: c.level!,
        requires: { id: b.id, slug: b.slug, titleEn: b.titleEn, titleTh: b.titleTh, level: b.level!, chapters: b._count.chapters },
      }));
  });
}

/** The level this person has on each competency, by their latest submitted supervisor review. */
async function officialLevels(employeeId: string): Promise<Map<string, number>> {
  const review = await db.assessment.findFirst({
    where: { subjectId: employeeId, mode: "SUPERVISOR", submittedAt: { not: null } },
    orderBy: { submittedAt: "desc" },
    select: { scores: { select: { competencyId: true, score: true } } },
  });
  return new Map(review?.scores.map((s) => [s.competencyId, s.score]) ?? []);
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
  const [levels, enrolments, pre] = await Promise.all([
    officialLevels(employeeId),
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
      // a level they have already is not gone over again
      .filter((l) => l.courseId === courseId && (l.requires.level === l.level || l.requires.level > (levels.get(l.competencyId) ?? 0)))
      .map(({ requires: r }): RequiredCourse => {
        const e = enrolled.get(r.id);
        const complete = Boolean(e?.completedAt);
        const progress = complete
          ? 100
          : e && r.chapters > 0
            ? Math.min(99, Math.round((e._count.chapters / r.chapters) * 100))
            : 0;
        return { id: r.id, slug: r.slug, titleEn: r.titleEn, titleTh: r.titleTh, level: r.level, progress, complete };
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

/**
 * Every course → the ids of the published courses before it on its own path.
 * The lower levels are left out: which of them someone needs depends on their
 * score, and the assignment already covers every level from there up.
 */
export async function getAllPrerequisiteIds(): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const l of await loadLinks()) if (l.requires.level === l.level) out.set(l.courseId, [...(out.get(l.courseId) ?? []), l.requires.id]);
  return out;
}
