import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCourseLocks } from "@/server/course-prerequisites";
import { courseProgress, type PlayerCertificate } from "@/server/learning";
import { getPointRules } from "@/server/point-rules";
import { chapterKind, PASS_MARK, POINT_REF, type ChapterKind, type CourseCategory } from "@/components/learning/model";

/**
 * The walk through courses that the IDP's trails are drawn from: courses in
 * order, each one a section of stops (pre-test, chapters, post-test), with a
 * chest after some of them. Training journeys themselves were taken out
 * (owner, 2026-12-18); their tables stay, unread, until a migration drops them.
 *
 * Where a person stands is worked out from what they finished on every read,
 * never stored, so it cannot drift from the courses themselves.
 */

export type StepState = "locked" | "available" | "in-progress" | "complete";

/** A round stop on the way. Exactly one on a journey is "current". */
export type JourneyStop = {
  id: string;
  kind: "PRE" | ChapterKind | "POST";
  /** null for the tests, which are named by the screen */
  titleEn: string | null;
  titleTh: string | null;
  minutes: number;
  /** what it still pays; 0 once it is done or when it pays nothing */
  points: number;
  state: "done" | "current" | "open" | "locked";
};

export type JourneyChest = {
  points: number;
  state: "locked" | "ready" | "opened";
  /** it stands before the post-test, not after it */
  beforeTest?: boolean;
};

export type PathStepView = {
  courseId: string;
  slug: string;
  titleEn: string;
  titleTh: string | null;
  category: CourseCategory;
  hours: number;
  cover: string | null;
  progress: number;
  state: StepState;
  /** courses it requires that are not finished yet, whatever the order here */
  missing: { slug: string; titleEn: string; titleTh: string | null }[];
  stops: JourneyStop[];
  chest: JourneyChest | null;
};

export type PathView = {
  id: string;
  slug: string;
  titleEn: string;
  titleTh: string | null;
  descriptionEn: string | null;
  descriptionTh: string | null;
  targetLevel: string | null;
  audience: string | null;
  cover: string | null;
  /** without a project the journey ends with its certificate */
  project: {
    titleEn: string;
    titleTh: string | null;
    briefEn: string | null;
    briefTh: string | null;
    deliverableEn: string | null;
    deliverableTh: string | null;
  } | null;
  /** what finishing the journey pays */
  finalPoints: number;
  finalState: StepState;
  steps: PathStepView[];
  /** what this person submitted, once the project is in */
  deliverable: string | null;
  certificate: PlayerCertificate | null;
  /** points collected along this journey, and what is still lying on it */
  collected: number;
  ahead: number;
  done: number;
  total: number;
  complete: boolean;
};

/** A chest belongs to a course on a journey, so moving it about pays nobody twice. */
export const chestRef = (pathId: string, courseId: string) => `${pathId}:${courseId}`;

/** A course nobody can open or finish would block everything behind it. */
export const USABLE_COURSE = { status: "PUBLISHED", chapters: { some: {} } } as const;

/** What the way through a course is drawn from. */
export const WALK_COURSE = {
  id: true,
  slug: true,
  titleEn: true,
  titleTh: true,
  category: true,
  hours: true,
  cover: true,
  chapters: {
    orderBy: { sortOrder: "asc" },
    select: { id: true, titleEn: true, titleTh: true, minutes: true, items: { orderBy: { sortOrder: "asc" }, select: { kind: true } } },
  },
} as const satisfies Prisma.CourseSelect;
export type WalkCourse = Prisma.CourseGetPayload<{ select: typeof WALK_COURSE }>;

/** A course on the way, and the chest after it with what the ledger calls it. */
export type Leg = {
  course: WalkCourse;
  chestPoints: number;
  chest: { refType: string; refId: string };
  /** it stands before the post-test, not after it */
  chestBeforeTest?: boolean;
};

/** Everything a person has done in these courses, in a handful of queries. */
export async function loadRecord(
  employeeId: string,
  courses: WalkCourse[],
  alsoPaid: { refType: string; refId: { in: string[] } }[] = [],
) {
  const courseIds = [...new Set(courses.map((c) => c.id))];
  const chapterIds = courses.flatMap((c) => c.chapters.map((ch) => ch.id));
  const [rules, locks, enrolments, tests, certificates, ledger] = await Promise.all([
    getPointRules(),
    getCourseLocks(employeeId, courseIds),
    db.enrollment.findMany({
      where: { employeeId, courseId: { in: courseIds } },
      select: { courseId: true, completedAt: true, chapters: { select: { chapterId: true } } },
    }),
    db.testResult.findMany({
      where: { employeeId, courseId: { in: courseIds } },
      select: { courseId: true, kind: true, score: true },
    }),
    db.certificate.findMany({
      where: { employeeId, courseId: { in: courseIds } },
      select: { courseId: true },
    }),
    db.pointLedger.findMany({
      where: {
        employeeId,
        OR: [
          { refType: POINT_REF.chapter, refId: { in: chapterIds } },
          { refType: { in: [POINT_REF.preTest, POINT_REF.postTest] }, refId: { in: courseIds } },
          ...alsoPaid,
        ],
      },
      select: { refType: true, refId: true, delta: true },
    }),
  ]);
  return {
    rules,
    locks,
    enrolmentOf: new Map(enrolments.map((e) => [e.courseId, e])),
    score: new Map(tests.map((t) => [`${t.kind}:${t.courseId}`, t.score])),
    certified: new Set(certificates.map((c) => c.courseId)),
    paid: new Map(ledger.map((l) => [`${l.refType}:${l.refId}`, l.delta])),
  };
}
export type LearnerRecord = Awaited<ReturnType<typeof loadRecord>>;

/**
 * The way through some courses, one after the other, as far as this person has
 * come. A course opens when the ones before it are finished; `begunStaysOpen`
 * lets one already started be carried on out of turn.
 */
export function walk(rec: LearnerRecord, legs: Leg[], begunStaysOpen = false) {
  let reached = true;
  let cleared = true;
  let found = false;
  let collected = 0;
  let ahead = 0;
  /** a stop's points: collected already, or still lying there */
  const worth = (refType: string, refId: string, points: number) => {
    const got = rec.paid.get(`${refType}:${refId}`);
    if (got !== undefined) collected += got;
    return got === undefined ? points : 0;
  };

  const steps = legs.map(({ course: c, chestPoints, chest: chestAt, chestBeforeTest = false }): PathStepView => {
    const mine = rec.enrolmentOf.get(c.id);
    const finished = new Set(mine?.chapters.map((ch) => ch.chapterId));
    const missing = rec.locks.get(c.id)?.locked ? rec.locks.get(c.id)!.missing : [];
    const progress = courseProgress(finished.size, c.chapters.length, mine?.completedAt ?? null);
    const complete = progress >= 100;
    // someone part-way through from before the pre-test was required carries on
    const began = rec.score.has(`PRE:${c.id}`) || finished.size > 0 || complete;
    const open = (reached || (begunStaysOpen && began)) && !missing.length;
    const passed = rec.certified.has(c.id) || (rec.score.get(`POST:${c.id}`) ?? 0) >= PASS_MARK;

    const stop = (
      base: Pick<JourneyStop, "id" | "kind" | "titleEn" | "titleTh" | "minutes">,
      done: boolean,
      ready: boolean,
      points: number,
    ): JourneyStop => {
      const left = done ? 0 : points;
      ahead += left;
      let state: JourneyStop["state"] = done ? "done" : ready ? "open" : "locked";
      if (state === "open" && !found) {
        found = true;
        state = "current";
      }
      return { ...base, points: left, state };
    };
    const test = (kind: "PRE" | "POST") => ({ id: `${kind}:${c.id}`, kind, titleEn: null, titleTh: null, minutes: 0 });

    const stops = [
      stop(test("PRE"), began, open, worth(POINT_REF.preTest, c.id, rec.rules.preTest)),
      ...c.chapters.map((ch, i) =>
        stop(
          { id: ch.id, kind: chapterKind(ch.items[0]?.kind ?? "VIDEO"), titleEn: ch.titleEn, titleTh: ch.titleTh, minutes: ch.minutes },
          finished.has(ch.id),
          // chapters open one after another
          open && began && c.chapters.slice(0, i).every((b) => finished.has(b.id)),
          worth(POINT_REF.chapter, ch.id, rec.rules.chapter),
        ),
      ),
      stop(test("POST"), passed, open && complete, worth(POINT_REF.postTest, c.id, rec.rules.postTest)),
    ];

    const state: StepState = complete ? "complete" : !open ? "locked" : began ? "in-progress" : "available";
    reached = reached && complete;
    cleared = cleared && complete && passed;

    const opened = rec.paid.get(`${chestAt.refType}:${chestAt.refId}`);
    let chest: JourneyChest | null = null;
    if (opened !== undefined) {
      collected += opened;
      chest = { points: opened, state: "opened", beforeTest: chestBeforeTest };
    } else if (chestPoints > 0) {
      ahead += chestPoints;
      const ready = chestBeforeTest ? open && complete : reached && passed;
      chest = { points: chestPoints, state: ready ? "ready" : "locked", beforeTest: chestBeforeTest };
    }

    return {
      courseId: c.id,
      slug: c.slug,
      titleEn: c.titleEn,
      titleTh: c.titleTh,
      category: c.category,
      hours: c.hours,
      cover: c.cover,
      progress,
      state,
      missing: missing.map((m) => ({ slug: m.slug, titleEn: m.titleEn, titleTh: m.titleTh })),
      stops,
      chest,
    };
  });
  return { steps, collected, ahead, reached, cleared };
}
