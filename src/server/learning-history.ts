import "server-only";
import { db } from "@/lib/db";
import { courseProgress } from "@/server/learning";
import type { HistoryItem } from "@/components/learning/history-types";

/**
 * Everything one person has studied, latest first: courses they have really
 * started (a chapter finished or a test taken; opening one is not enough),
 * shorts they watched to the end, and learning paths they finished.
 */
export async function getLearningHistory(employeeId: string): Promise<HistoryItem[]> {
  const [enrollments, tests, certificates, shorts, paths] = await Promise.all([
    db.enrollment.findMany({
      where: { employeeId },
      select: {
        courseId: true,
        startedAt: true,
        completedAt: true,
        course: {
          select: {
            slug: true,
            titleEn: true,
            titleTh: true,
            cover: true,
            status: true,
            _count: { select: { chapters: true } },
          },
        },
        chapters: { select: { completedAt: true } },
      },
    }),
    db.testResult.findMany({
      where: { employeeId },
      select: { courseId: true, kind: true, score: true, takenAt: true },
    }),
    db.certificate.findMany({
      where: { employeeId },
      select: { courseId: true, pathId: true },
    }),
    db.shortView.findMany({
      where: { employeeId, completedAt: { not: null } },
      select: {
        completedAt: true,
        short: { select: { id: true, titleEn: true, titleTh: true, posterUrl: true, status: true, course: { select: { titleEn: true, titleTh: true, status: true } } } },
      },
    }),
    db.pathCompletion.findMany({
      where: { employeeId },
      select: {
        completedAt: true,
        path: {
          select: {
            id: true,
            slug: true,
            titleEn: true,
            titleTh: true,
            cover: true,
            status: true,
            _count: { select: { steps: true } },
          },
        },
      },
    }),
  ]);

  const certified = new Set(certificates.flatMap((c) => [c.courseId, c.pathId]).filter(Boolean));
  const items: HistoryItem[] = [];

  for (const e of enrollments) {
    const taken = tests.filter((t) => t.courseId === e.courseId);
    if (!e.completedAt && !e.chapters.length && !taken.length) continue;
    const total = e.course._count.chapters;
    const last = Math.max(
      e.startedAt.getTime(),
      e.completedAt?.getTime() ?? 0,
      ...e.chapters.map((c) => c.completedAt.getTime()),
      ...taken.map((t) => t.takenAt.getTime()),
    );
    items.push({
      id: `course-${e.courseId}`,
      type: "course",
      titleEn: e.course.titleEn,
      titleTh: e.course.titleTh,
      partOf: null,
      cover: e.course.cover,
      poster: null,
      // one taken off the catalogue stays in the history, without a link
      href: e.course.status === "PUBLISHED" ? `/lms/${e.course.slug}` : null,
      progress: courseProgress(e.chapters.length, total, e.completedAt),
      // chapters added after they finished are not counted against them
      done: e.completedAt ? total : e.chapters.length,
      total,
      preScore: taken.find((t) => t.kind === "PRE")?.score ?? null,
      postScore: taken.find((t) => t.kind === "POST")?.score ?? null,
      startedAt: e.startedAt.toISOString(),
      completedAt: e.completedAt?.toISOString() ?? null,
      lastAt: new Date(last).toISOString(),
      certificate: certified.has(e.courseId),
    });
  }

  for (const v of shorts) {
    const at = v.completedAt!.toISOString();
    items.push({
      id: `short-${v.short.id}`,
      type: "short",
      titleEn: v.short.titleEn,
      titleTh: v.short.titleTh,
      partOf: v.short.course ? { titleEn: v.short.course.titleEn, titleTh: v.short.course.titleTh } : null,
      cover: null,
      poster: v.short.posterUrl,
      href: v.short.status === "PUBLISHED" && (v.short.course?.status ?? "PUBLISHED") === "PUBLISHED" ? `/lms/shorts?s=${v.short.id}` : null,
      progress: 100,
      done: 0,
      total: 0,
      preScore: null,
      postScore: null,
      startedAt: null,
      completedAt: at,
      lastAt: at,
      certificate: false,
    });
  }

  for (const p of paths) {
    const at = p.completedAt.toISOString();
    items.push({
      id: `path-${p.path.id}`,
      type: "path",
      titleEn: p.path.titleEn,
      titleTh: p.path.titleTh,
      partOf: null,
      cover: p.path.cover,
      poster: null,
      href: p.path.status === "PUBLISHED" ? `/lms/path/${p.path.slug}` : null,
      progress: 100,
      done: p.path._count.steps,
      total: p.path._count.steps,
      preScore: null,
      postScore: null,
      startedAt: null,
      completedAt: at,
      lastAt: at,
      certificate: certified.has(p.path.id),
    });
  }

  return items.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}
