import type { Watched } from "@/server/video-watch";
import { getAssignments, type AssignedCourse } from "@/server/course-assignment";
import { getCourseLocks, type CourseLock } from "@/server/course-prerequisites";
import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCompetencyDictionary, getGoalRows, type GoalRow } from "@/server/team";
import { getGapRows } from "@/server/competency";
import {
  chapterKind,
  type ChapterKind,
  type CourseCategory,
  type LessonFile,
} from "@/components/learning/model";

/**
 * Everything `/idp`, `/lms` and `/lms/[courseId]` read.
 *
 * Three rules shape the file:
 *
 *   - **Progress is derived, never stored.** A course is `ChapterProgress` rows
 *     over `Chapter` rows; a goal backed by a course is the same number, which
 *     is why the IDP calls `getGoalRows` in `server/team.ts` rather than
 *     computing a second version of it here.
 *   - **No query per row.** The catalogue is 39 courses and it costs three
 *     queries, not thirty-nine: one for the rows, one for this person's
 *     enrolments, one for the counts.
 *   - **Text is bilingual at the column level.** Every row carries `...En` and
 *     `...Th` and the browser picks by `lang` with an English fallback — the
 *     server has no language of its own.
 *
 * Writes live in the two `actions.ts` files next to the screens; the only
 * mutation here is `ensureEnrollment`, because "opening a course enrols you" is
 * part of reading the player.
 */

/* ------------------------------------------------------------- the one rule */

/**
 * The single definition of "how far through a course is this person".
 *
 * `completedAt` wins outright so a course finished before a chapter was added
 * does not silently drop below 100%.
 */
export function courseProgress(
  completedChapters: number,
  totalChapters: number,
  completedAt: Date | null,
): number {
  if (completedAt) return 100;
  if (totalChapters <= 0) return 0;
  const pct = Math.round((completedChapters / totalChapters) * 100);
  return Math.max(0, Math.min(100, pct));
}

/** enrolment rows keyed by course, as every screen below wants them. */
type EnrollmentFacts = {
  courseId: string;
  done: number;
  completedAt: Date | null;
};

async function enrollmentsFor(
  employeeId: string,
  courseIds?: string[],
): Promise<Map<string, EnrollmentFacts>> {
  const rows = await db.enrollment.findMany({
    where: {
      employeeId,
      ...(courseIds ? { courseId: { in: courseIds } } : {}),
    },
    select: {
      courseId: true,
      completedAt: true,
      _count: { select: { chapters: true } },
    },
  });
  return new Map(
    rows.map((r) => [
      r.courseId,
      { courseId: r.courseId, done: r._count.chapters, completedAt: r.completedAt },
    ]),
  );
}

/* ----------------------------------------------------------------- catalogue */

export type CatalogueCourse = {
  id: string;
  /** the route key — `/lms/[courseId]` matches `Course.slug` */
  slug: string;
  titleEn: string;
  titleTh: string | null;
  descriptionEn: string | null;
  descriptionTh: string | null;
  category: CourseCategory;
  hours: number;
  cover: string | null;
  chapterCount: number;
  /** the distinct content types inside the course, in a stable order */
  kinds: ChapterKind[];
  progress: number;
  enrolled: boolean;
  complete: boolean;
  /** the competency level (1-4) the course brings a learner up to */
  level: number | null;
  /** set when the course was assigned from this person's assessment */
  assigned: AssignedCourse | null;
  /** the courses it requires first; null when it requires none */
  lock: CourseLock | null;
};

export type CatalogueStats = {
  /** every published course, whatever the filters say */
  total: number;
  completed: number;
  inProgress: number;
  /** average progress across the whole catalogue, 0-100 */
  overall: number;
};

export type CatalogueFilters = {
  q: string;
  category: CourseCategory | "ALL";
  kind: ChapterKind | "ALL";
};

const KIND_ORDER: ChapterKind[] = ["VIDEO", "PDF"];

/**
 * The published catalogue, filtered in Postgres.
 *
 * The search box, the category tabs and the content-type chips are all part of
 * the `where` clause — a course the filters exclude is never sent to the
 * browser, which is both faster and the only way the counts can be trusted.
 */
export async function getCatalogue(
  employeeId: string,
  filters: CatalogueFilters,
): Promise<{ courses: CatalogueCourse[]; stats: CatalogueStats }> {
  const q = filters.q.trim();
  const where: Prisma.CourseWhereInput = {
    status: "PUBLISHED",
    ...(filters.category === "ALL" ? {} : { category: filters.category }),
    ...(filters.kind === "ALL"
      ? {}
      : { chapters: { some: { items: { some: { kind: filters.kind === "VIDEO" ? "VIDEO" : { not: "VIDEO" } } } } } }),
    ...(q
      ? {
          OR: [
            { titleEn: { contains: q, mode: "insensitive" } },
            { titleTh: { contains: q, mode: "insensitive" } },
            { descriptionEn: { contains: q, mode: "insensitive" } },
            { descriptionTh: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, enrolled, totalPublished, assignments, locks] = await Promise.all([
    db.course.findMany({
      where,
      orderBy: [{ category: "asc" }, { titleEn: "asc" }],
      select: {
        id: true,
        slug: true,
        titleEn: true,
        titleTh: true,
        descriptionEn: true,
        descriptionTh: true,
        category: true,
        hours: true,
        cover: true,
        level: true,
        // one join for the page, not one query per card
        chapters: { select: { items: { select: { kind: true } } } },
      },
    }),
    // every enrolment this person has in the published catalogue, so both the
    // cards and the headline counters read from the same three queries
    db.enrollment.findMany({
      where: { employeeId, course: { status: "PUBLISHED" } },
      select: {
        courseId: true,
        completedAt: true,
        _count: { select: { chapters: true } },
        course: { select: { _count: { select: { chapters: true } } } },
      },
    }),
    db.course.count({ where: { status: "PUBLISHED" } }),
    getAssignments(employeeId),
    getCourseLocks(employeeId),
  ]);

  const progressByCourse = new Map<string, number>();
  for (const e of enrolled) {
    progressByCourse.set(
      e.courseId,
      courseProgress(e._count.chapters, e.course._count.chapters, e.completedAt),
    );
  }

  const courses: CatalogueCourse[] = rows.map((c) => {
    const kinds = KIND_ORDER.filter((k) => c.chapters.some((ch) => ch.items.some((i) => chapterKind(i.kind) === k)));
    const progress = progressByCourse.get(c.id) ?? 0;
    return {
      id: c.id,
      slug: c.slug,
      titleEn: c.titleEn,
      titleTh: c.titleTh,
      descriptionEn: c.descriptionEn,
      descriptionTh: c.descriptionTh,
      category: c.category,
      hours: c.hours,
      cover: c.cover,
      chapterCount: c.chapters.length,
      kinds,
      progress,
      enrolled: progressByCourse.has(c.id),
      complete: progress >= 100,
      level: c.level,
      assigned: assignments.get(c.id) ?? null,
      lock: locks.get(c.id) ?? null,
    };
  });

  let completed = 0;
  let inProgress = 0;
  let sum = 0;
  for (const p of progressByCourse.values()) {
    sum += p;
    if (p >= 100) completed += 1;
    else if (p > 0) inProgress += 1;
  }

  return {
    courses,
    stats: {
      total: totalPublished,
      completed,
      inProgress,
      // averaged over the whole catalogue, so an untouched course counts as 0
      overall: totalPublished ? Math.round(sum / totalPublished) : 0,
    },
  };
}

/* -------------------------------------------------------------- the player */

/** One piece of a chapter's content: a video, a PDF or a written document. */
export type PlayerItem = {
  id: string;
  kind: ChapterKind;
  titleEn: string;
  titleTh: string | null;
  bodyEn: string | null;
  bodyTh: string | null;
  minutes: number;
  pages: number | null;
  /** the uploaded video or PDF; without one a video plays its built-in preview */
  mediaUrl: string | null;
  mediaBytes: number | null;
  /** the video's subtitles and summary, once they exist */
  transcript: ChapterTranscript | null;
  /** how far an uploaded video was watched; null before it was first opened */
  watch: Watched | null;
  done: boolean;
};

export type PlayerChapter = {
  id: string;
  sortOrder: number;
  titleEn: string;
  titleTh: string | null;
  summaryEn: string | null;
  summaryTh: string | null;
  bulletsEn: string[];
  bulletsTh: string[];
  /** all of its content together */
  minutes: number;
  /** what it holds, in order; numbered 1.1, 1.2, ... on screen */
  items: PlayerItem[];
  /** files to take away */
  files: LessonFile[];
  done: boolean;
};

export type ChapterTranscript = {
  id: string;
  status: "PENDING" | "PROCESSING" | "READY" | "FAILED";
  /** 0-100 while it is being made */
  percent: number;
  summaryTh: string | null;
  summaryEn: string | null;
  keyPointsTh: string[];
  keyPointsEn: string[];
  cues: { startMs: number; endMs: number; text: string }[];
};

export type PlayerCertificate = {
  id: string;
  code: string;
  score: number | null;
  issuedAt: string;
};

/** A goal of the *viewer's own* that this course is the activity for. */
export type LinkedGoal = {
  id: string;
  competencyNameEn: string;
  competencyNameTh: string | null;
  fromLevel: number;
  toLevel: number;
  complete: boolean;
};

export type PlayerView = {
  courseId: string;
  slug: string;
  titleEn: string;
  titleTh: string | null;
  descriptionEn: string | null;
  descriptionTh: string | null;
  category: CourseCategory;
  hours: number;
  cover: string | null;
  /** Moby can be asked here */
  aiEnabled: boolean;
  chapters: PlayerChapter[];
  progress: number;
  complete: boolean;
  preScore: number | null;
  postScore: number | null;
  certificate: PlayerCertificate | null;
  goals: LinkedGoal[];
  /** the courses it requires first; null when it requires none */
  lock: CourseLock | null;
  /** the person's own whiteboards in this course, by what they are about */
  boards: { key: string; updatedAt: string }[];
};

/**
 * Enrols this person if they are not enrolled already.
 *
 * Opening the player is the enrolment event, so the page calls this before it
 * reads — `@@unique([employeeId, courseId])` makes it idempotent and two tabs
 * opening at once cannot create two rows.
 */
export async function ensureEnrollment(
  employeeId: string,
  courseId: string,
): Promise<void> {
  await db.enrollment.upsert({
    where: { employeeId_courseId: { employeeId, courseId } },
    update: {},
    create: { employeeId, courseId },
  });
}

/** Resolves the route parameter — `/lms/[courseId]` carries `Course.slug`. */
export async function getCourseIdBySlug(slug: string): Promise<string | null> {
  if (!slug) return null;
  const course = await db.course.findUnique({
    where: { slug },
    select: { id: true, status: true },
  });
  if (!course || course.status !== "PUBLISHED") return null;
  return course.id;
}

export async function getPlayerView(
  employeeId: string,
  slug: string,
): Promise<PlayerView | null> {
  const course = await db.course.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      titleEn: true,
      titleTh: true,
      descriptionEn: true,
      descriptionTh: true,
      category: true,
      hours: true,
      cover: true,
      aiEnabled: true,
      status: true,
      chapters: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          sortOrder: true,
          titleEn: true,
          titleTh: true,
          summaryEn: true,
          summaryTh: true,
          bulletsEn: true,
          bulletsTh: true,
          minutes: true,
          items: {
            orderBy: { sortOrder: "asc" },
            select: { id: true, kind: true, titleEn: true, titleTh: true, bodyEn: true, bodyTh: true, minutes: true, pages: true, mediaUrl: true, mediaBytes: true },
          },
          files: { where: { inLesson: false }, orderBy: { sortOrder: "asc" }, select: { name: true, url: true, bytes: true } },
        },
      },
    },
  });
  if (!course || course.status !== "PUBLISHED") return null;

  const [enrollment, tests, certificate, goals, locks, boards, watches] = await Promise.all([
    db.enrollment.findUnique({
      where: { employeeId_courseId: { employeeId, courseId: course.id } },
      select: {
        completedAt: true,
        chapters: { select: { chapterId: true } },
        items: { select: { itemId: true } },
      },
    }),
    db.testResult.findMany({
      where: { employeeId, courseId: course.id },
      select: { kind: true, score: true },
    }),
    db.certificate.findFirst({
      where: { employeeId, courseId: course.id },
      orderBy: { issuedAt: "desc" },
      select: { id: true, code: true, score: true, issuedAt: true },
    }),
    // "the viewer's own goals this course backs" — never anybody else's
    db.idpGoal.findMany({
      where: { employeeId, courseId: course.id },
      select: {
        id: true,
        fromLevel: true,
        toLevel: true,
        completedAt: true,
        competency: { select: { nameEn: true, nameTh: true } },
      },
    }),
    getCourseLocks(employeeId, [course.id]),
    db.whiteboard.findMany({ where: { employeeId, courseId: course.id }, select: { key: true, updatedAt: true } }),
    db.videoWatch.findMany({
      where: { employeeId, item: { chapter: { courseId: course.id } } },
      select: { itemId: true, mediaUrl: true, reachedSec: true, lastSec: true, durationSec: true },
    }),
  ]);

  const done = new Set(enrollment?.chapters.map((c) => c.chapterId) ?? []);
  const seen = new Set(enrollment?.items.map((i) => i.itemId) ?? []);

  const watchOf = (i: { id: string; mediaUrl: string | null }): Watched | null => {
    // another file was put in its place since: it starts again
    const w = watches.find((x) => x.itemId === i.id && x.mediaUrl === i.mediaUrl);
    return w ? { reachedSec: w.reachedSec, lastSec: w.lastSec, durationSec: w.durationSec } : null;
  };

  // subtitles and summaries for the chapter videos, one query for the course
  const videoUrls = course.chapters.flatMap((c) => c.items).filter((i) => i.kind === "VIDEO" && i.mediaUrl).map((i) => i.mediaUrl!);
  const transcripts = videoUrls.length
    ? await db.mediaTranscript.findMany({
        where: { mediaUrl: { in: videoUrls } },
        select: {
          id: true,
          mediaUrl: true,
          status: true,
          durationSec: true,
          cursorSec: true,
          summaryTh: true,
          summaryEn: true,
          keyPointsTh: true,
          keyPointsEn: true,
          cues: { orderBy: { startMs: "asc" }, select: { startMs: true, endMs: true, text: true } },
        },
      })
    : [];
  // without the AI key nothing is being made, so a queued video says nothing
  const aiOn = Boolean(process.env.TYPHOON_API_KEY);
  const transcriptByUrl = new Map(
    transcripts.filter((t) => aiOn || t.status === "READY").map((t): [string, ChapterTranscript] => [
      t.mediaUrl,
      {
        id: t.id,
        status: t.status,
        percent:
          t.status === "READY" ? 100 : t.durationSec ? Math.min(99, Math.round((t.cursorSec / t.durationSec) * 100)) : 0,
        summaryTh: t.summaryTh,
        summaryEn: t.summaryEn,
        keyPointsTh: t.keyPointsTh,
        keyPointsEn: t.keyPointsEn,
        cues: t.status === "READY" ? t.cues : [],
      },
    ]),
  );

  const progress = courseProgress(
    done.size,
    course.chapters.length,
    enrollment?.completedAt ?? null,
  );

  return {
    courseId: course.id,
    slug: course.slug,
    titleEn: course.titleEn,
    titleTh: course.titleTh,
    descriptionEn: course.descriptionEn,
    descriptionTh: course.descriptionTh,
    category: course.category,
    hours: course.hours,
    cover: course.cover,
    aiEnabled: course.aiEnabled,
    chapters: course.chapters.map((ch) => ({
      ...ch,
      items: ch.items.map((i) => ({
        ...i,
        kind: chapterKind(i.kind),
        transcript: i.mediaUrl ? (transcriptByUrl.get(i.mediaUrl) ?? null) : null,
        watch: watchOf(i),
        // what was added to a chapter already finished does not open it again
        done: done.has(ch.id) || seen.has(i.id),
      })),
      done: done.has(ch.id),
    })),
    boards: boards.map((b) => ({ key: b.key, updatedAt: b.updatedAt.toISOString() })),
    progress,
    complete: progress >= 100,
    preScore: tests.find((t) => t.kind === "PRE")?.score ?? null,
    postScore: tests.find((t) => t.kind === "POST")?.score ?? null,
    certificate: certificate
      ? {
          id: certificate.id,
          code: certificate.code,
          score: certificate.score,
          issuedAt: certificate.issuedAt.toISOString(),
        }
      : null,
    goals: goals.map((g) => ({
      id: g.id,
      competencyNameEn: g.competency.nameEn,
      competencyNameTh: g.competency.nameTh,
      fromLevel: g.fromLevel,
      toLevel: g.toLevel,
      complete: g.completedAt !== null,
    })),
    lock: locks.get(course.id) ?? null,
  };
}

/* ---------------------------------------------------------------- the plan */

export type EvidenceKind = "CERTIFICATE" | "LINK" | "NOTE";

export type EvidenceItem = {
  id: string;
  kind: EvidenceKind;
  label: string;
  reference: string;
  createdAt: string;
  /** only for a CERTIFICATE whose row still exists */
  certificateScore: number | null;
  certificateCode: string | null;
};

/** One of the viewer's own certificates, for the evidence picker. */
export type CertificateOption = {
  id: string;
  courseId: string | null;
  titleEn: string;
  titleTh: string | null;
  score: number | null;
  code: string;
  issuedAt: string;
};

/** A course that builds the goal's competency, with this person's progress. */
export type GoalCourseOption = {
  id: string;
  slug: string;
  titleEn: string;
  titleTh: string | null;
  hours: number;
  chapterCount: number;
  progress: number;
  /** true for the course the manager actually put in the plan */
  inPlan: boolean;
  /** true when the assessment assigned it (a gap on this competency) */
  assigned: boolean;
};

export type IdpGoalView = GoalRow & {
  group: CourseCategory;
  evidence: EvidenceItem[];
  courses: GoalCourseOption[];
};

export type IdpView = {
  goals: IdpGoalView[];
  certificates: CertificateOption[];
  /** the competency groups this person's career role is assessed on */
  assessedGroups: CourseCategory[];
  /** the course this person studied most recently, for "pick up where you left off" */
  resume: ResumeCourse | null;
  /** every competency this person is assessed on (their position's functional
   *  set, their career role's expected levels), goal or not — one IDP row each */
  competencies: IdpCompetency[];
};

export type IdpCompetency = {
  competencyId: string;
  group: CourseCategory;
  nameEn: string;
  nameTh: string | null;
  expected: number;
  /** the supervisor's score, the official one; null until they review */
  manager: number | null;
  self: number | null;
};

export type ResumeCourse = {
  slug: string;
  titleEn: string;
  titleTh: string | null;
  /** the same gradient the catalogue card draws */
  cover: string | null;
  hours: number;
  chapterCount: number;
  doneCount: number;
  progress: number;
  complete: boolean;
  /** the first chapter in syllabus order not done yet; null once all are */
  next: { id: string; number: number; titleEn: string; titleTh: string | null } | null;
  /** its competency group, for the island's colours */
  category: CourseCategory;
};

/**
 * "Pick up where you left off": the course whose chapter this person finished
 * last (`ChapterProgress.completedAt`), preferring one they have not finished
 * yet; without any chapter, the course they opened last (`Enrollment.startedAt`).
 * Decided here, so every device shows the same course.
 */
export async function getResumeCourse(employeeId: string): Promise<ResumeCourse | null> {
  const published = { employeeId, course: { status: "PUBLISHED" as const } };
  const lastChapter = (unfinished: boolean) =>
    db.chapterProgress.findFirst({
      where: { enrollment: { ...published, ...(unfinished ? { completedAt: null } : {}) } },
      orderBy: { completedAt: "desc" },
      select: { enrollment: { select: { courseId: true } } },
    });
  const courseId =
    (await lastChapter(true))?.enrollment.courseId ??
    (
      await db.enrollment.findFirst({
        where: { ...published, completedAt: null },
        orderBy: { startedAt: "desc" },
        select: { courseId: true },
      })
    )?.courseId ??
    (await lastChapter(false))?.enrollment.courseId;
  if (!courseId) return null;

  const course = await db.course.findUnique({
    where: { id: courseId },
    select: {
      slug: true,
      titleEn: true,
      titleTh: true,
      cover: true,
      hours: true,
      category: true,
      chapters: { orderBy: { sortOrder: "asc" }, select: { id: true, titleEn: true, titleTh: true } },
      enrollments: {
        where: { employeeId },
        select: { completedAt: true, chapters: { select: { chapterId: true } } },
      },
    },
  });
  if (!course) return null;
  const enrollment = course.enrollments[0];
  const done = new Set(enrollment?.chapters.map((c) => c.chapterId) ?? []);
  const nextIndex = course.chapters.findIndex((c) => !done.has(c.id));
  const next = nextIndex >= 0 ? course.chapters[nextIndex]! : null;
  const progress = courseProgress(done.size, course.chapters.length, enrollment?.completedAt ?? null);
  return {
    slug: course.slug,
    titleEn: course.titleEn,
    titleTh: course.titleTh,
    cover: course.cover,
    hours: course.hours,
    chapterCount: course.chapters.length,
    doneCount: Math.min(done.size, course.chapters.length),
    progress,
    complete: progress >= 100,
    next: next ? { id: next.id, number: nextIndex + 1, titleEn: next.titleEn, titleTh: next.titleTh } : null,
    category: course.category,
  };
}

const GROUP_ORDER: CourseCategory[] = ["CORE", "FUNCTIONAL", "MANAGERIAL"];

/**
 * One person's development plan, ready to render.
 *
 * The percentages come straight from `getGoalRows` in `server/team.ts` — the
 * rule that a course-backed goal follows its chapter completions is written
 * once, there, and the Team Profile and this screen both read it. Everything
 * else on top (evidence, the certificate picker, the course pager) is a handful
 * of `in` queries whatever the plan size.
 */
export async function getIdpView(employeeId: string): Promise<IdpView> {
  const [goals, dict, gapRows, assignments, resume] = await Promise.all([
    getGoalRows(employeeId),
    getCompetencyDictionary(),
    getGapRows(employeeId),
    getAssignments(employeeId),
    getResumeCourse(employeeId),
  ]);

  const competencyIds = [...new Set(goals.map((g) => g.competencyId))];
  const goalIds = goals.map((g) => g.id);

  const [evidence, courses, certificates] = await Promise.all([
    goalIds.length
      ? db.goalEvidence.findMany({
          where: { goalId: { in: goalIds } },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            goalId: true,
            kind: true,
            label: true,
            reference: true,
            createdAt: true,
          },
        })
      : [],
    // every published course that builds one of these competencies, in one go
    competencyIds.length
      ? db.course.findMany({
          where: { status: "PUBLISHED", competencyId: { in: competencyIds } },
          orderBy: { titleEn: "asc" },
          select: {
            id: true,
            slug: true,
            titleEn: true,
            titleTh: true,
            hours: true,
            competencyId: true,
            _count: { select: { chapters: true } },
          },
        })
      : [],
    db.certificate.findMany({
      where: { employeeId },
      orderBy: { issuedAt: "desc" },
      select: {
        id: true,
        courseId: true,
        titleEn: true,
        titleTh: true,
        score: true,
        code: true,
        issuedAt: true,
      },
    }),
  ]);

  // the plan's own course may sit outside the competency's catalogue (a manager
  // can attach any course), so fold those ids in as well — still one query
  const planCourseIds = goals
    .map((g) => g.courseId)
    .filter((id): id is string => Boolean(id))
    .filter((id) => !courses.some((c) => c.id === id));
  const extraCourses = planCourseIds.length
    ? await db.course.findMany({
        where: { id: { in: [...new Set(planCourseIds)] } },
        select: {
          id: true,
          slug: true,
          titleEn: true,
          titleTh: true,
          hours: true,
          competencyId: true,
          _count: { select: { chapters: true } },
        },
      })
    : [];
  const allCourses = [...courses, ...extraCourses];

  const enrolments = await enrollmentsFor(
    employeeId,
    allCourses.map((c) => c.id),
  );
  const progressOf = (courseId: string, chapterCount: number) => {
    const e = enrolments.get(courseId);
    return e ? courseProgress(e.done, chapterCount, e.completedAt) : 0;
  };

  const certificateById = new Map(certificates.map((c) => [c.id, c]));
  const evidenceByGoal = new Map<string, EvidenceItem[]>();
  for (const e of evidence) {
    const cert =
      e.kind === "CERTIFICATE" ? certificateById.get(e.reference) : undefined;
    const list = evidenceByGoal.get(e.goalId) ?? [];
    list.push({
      id: e.id,
      kind: e.kind,
      label: e.label,
      reference: e.reference,
      createdAt: e.createdAt.toISOString(),
      certificateScore: cert?.score ?? null,
      certificateCode: cert?.code ?? null,
    });
    evidenceByGoal.set(e.goalId, list);
  }

  const goalViews: IdpGoalView[] = goals.map((g) => {
    const pool = allCourses.filter(
      (c) => c.competencyId === g.competencyId || c.id === g.courseId,
    );
    // the course in the plan leads the pager, then what the assessment
    // assigned, then the rest of the catalogue
    const ordered = [
      ...pool.filter((c) => c.id === g.courseId),
      ...pool.filter((c) => c.id !== g.courseId && assignments.has(c.id)),
      ...pool.filter((c) => c.id !== g.courseId && !assignments.has(c.id)),
    ];
    return {
      ...g,
      group: dict.get(g.competencyId)?.group ?? "CORE",
      evidence: evidenceByGoal.get(g.id) ?? [],
      courses: ordered.map((c) => ({
        id: c.id,
        slug: c.slug,
        titleEn: c.titleEn,
        titleTh: c.titleTh,
        hours: c.hours,
        chapterCount: c._count.chapters,
        progress: progressOf(c.id, c._count.chapters),
        inPlan: c.id === g.courseId,
        assigned: assignments.has(c.id),
      })),
    };
  });

  const assessed = new Set(gapRows.map((r) => r.group));
  for (const g of goalViews) assessed.add(g.group);

  return {
    goals: goalViews,
    certificates: certificates.map((c) => ({
      id: c.id,
      courseId: c.courseId,
      titleEn: c.titleEn,
      titleTh: c.titleTh,
      score: c.score,
      code: c.code,
      issuedAt: c.issuedAt.toISOString(),
    })),
    assessedGroups: GROUP_ORDER.filter((g) => assessed.has(g)),
    resume,
    competencies: gapRows.map((r) => ({
      competencyId: r.competencyId,
      group: r.group,
      nameEn: r.nameEn,
      nameTh: dict.get(r.competencyId)?.nameTh ?? null,
      expected: r.expected,
      manager: r.manager,
      self: r.self,
    })),
  };
}
