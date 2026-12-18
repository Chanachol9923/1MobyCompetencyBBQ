import "server-only";
import { db } from "@/lib/db";
import { getAssessedSets, loadAssessmentRules } from "@/server/assessed-competencies";
import { getAllPrerequisiteIds } from "@/server/course-prerequisites";

/**
 * Courses assigned from the assessment ("คอร์ส auto assign ตามคะแนนที่ถูกประเมิน").
 *
 * The inputs are the supervisor's scores (the official result), the levels the
 * person is expected to reach (their assessed set: `assessed-competencies.ts`,
 * career role and job position) and each
 * course's own level — the competency level it brings a learner up to. For
 * every competency where the score is below what the position expects, the
 * published courses on that competency whose level sits between the two are
 * assigned: a 2 against an expected 3 gets the level-3 course; a 1 against an
 * expected 3 gets the level-2 and the level-3 ones, in that order. A gap with no
 * course at those levels gets the nearest course above the score instead, and
 * every course an assigned one requires (and the learner has not finished) is
 * assigned with it, so nothing in the plan is locked.
 *
 * It is recomputed whenever an input changes, so it never drifts: when a gap
 * closes, an assignment nobody has started is withdrawn; one already started
 * stays, because taking it away mid-way would be worse than finishing it.
 */

type Desired = { courseId: string; competencyId: string; score: number; expected: number };

/** Recompute for these people, or for everyone when no ids are given. */
export async function syncCourseAssignments(employeeIds?: string[]): Promise<{ added: number; removed: number }> {
  const people = await db.employee.findMany({
    where: { active: true, ...(employeeIds ? { id: { in: employeeIds } } : {}) },
    select: { id: true, jobRoleId: true, positionId: true },
  });
  if (!people.length) return { added: 0, removed: 0 };
  const ids = people.map((p) => p.id);

  const [reviews, rules, courses, existing, started, prerequisites] = await Promise.all([
    // the latest submitted supervisor review of each person, whatever the cycle
    db.assessment.findMany({
      where: { mode: "SUPERVISOR", submittedAt: { not: null }, subjectId: { in: ids } },
      orderBy: { submittedAt: "desc" },
      select: { subjectId: true, cycleId: true, scores: { select: { competencyId: true, score: true } } },
    }),
    // read fresh, never from a render cache: this runs right after the rules change
    loadAssessmentRules(),
    db.course.findMany({
      where: { status: "PUBLISHED", level: { not: null }, competencyId: { not: null } },
      // the lower level first, and within a level the order of its path
      orderBy: [{ level: "asc" }, { pathOrder: { sort: "asc", nulls: "last" } }, { titleEn: "asc" }],
      select: { id: true, slug: true, competencyId: true, level: true },
    }),
    db.courseAssignment.findMany({
      where: { employeeId: { in: ids } },
      select: { id: true, employeeId: true, courseId: true, score: true, expected: true },
    }),
    // a course someone has begun is theirs to finish
    db.enrollment.findMany({
      where: { employeeId: { in: ids }, OR: [{ completedAt: { not: null } }, { chapters: { some: {} } }] },
      select: { employeeId: true, courseId: true, completedAt: true },
    }),
    // null until migration 0018: then nothing is locked, so nothing is pulled in
    getAllPrerequisiteIds(),
  ]);

  const latestReview = new Map<string, (typeof reviews)[number]>();
  for (const r of reviews) if (!latestReview.has(r.subjectId)) latestReview.set(r.subjectId, r);
  const expectedOf = await getAssessedSets(people, rules);
  const startedKey = new Set(started.map((s) => `${s.employeeId}:${s.courseId}`));
  const completedKey = new Set(
    started.filter((s) => s.completedAt).map((s) => `${s.employeeId}:${s.courseId}`),
  );
  const courseById = new Map(courses.map((c) => [c.id, c]));

  let added = 0;
  let removed = 0;
  const notify: { employeeId: string; count: number; href: string }[] = [];

  for (const person of people) {
    const review = latestReview.get(person.id);
    // no official result yet: nothing to assign from, and nothing is withdrawn
    if (!review) continue;
    const expects = expectedOf.get(person.id) ?? new Map<string, number>();

    const desired = new Map<string, Desired>();
    const scoreOf = new Map(review.scores.map((s) => [s.competencyId, s.score]));
    for (const { competencyId, score } of review.scores) {
      const target = expects.get(competencyId);
      if (target === undefined || score >= target) continue;
      const onIt = courses.filter((c) => c.competencyId === competencyId && c.level! > score);
      const inRange = onIt.filter((c) => c.level! <= target);
      // a gap with no course at exactly those levels still gets the nearest one
      // above the score, rather than nothing at all
      for (const c of inRange.length ? inRange : onIt.slice(0, 1)) {
        desired.set(c.id, { courseId: c.id, competencyId, score, expected: target });
      }
    }

    // a course stays locked until the courses it requires are done, so those
    // are assigned too — otherwise the plan holds a course nobody can open
    const queue = [...desired.values()];
    while (prerequisites && queue.length) {
      const d = queue.shift()!;
      for (const reqId of prerequisites.get(d.courseId) ?? []) {
        const req = courseById.get(reqId);
        if (!req || desired.has(reqId) || completedKey.has(`${person.id}:${reqId}`)) continue;
        // filed under its own competency's gap when there is one, otherwise
        // under the gap of the course that needs it (an assignment is always a gap)
        const ownScore = scoreOf.get(req.competencyId!);
        const ownTarget = expects.get(req.competencyId!);
        const ownGap = ownScore !== undefined && ownTarget !== undefined && ownScore < ownTarget;
        const pre: Desired = ownGap
          ? { courseId: reqId, competencyId: req.competencyId!, score: ownScore, expected: ownTarget }
          : { courseId: reqId, competencyId: d.competencyId, score: d.score, expected: d.expected };
        desired.set(reqId, pre);
        queue.push(pre);
      }
    }

    const theirs = existing.filter((e) => e.employeeId === person.id);
    const withdraw = theirs.filter((e) => !desired.has(e.courseId) && !startedKey.has(`${person.id}:${e.courseId}`));
    const create = [...desired.values()].filter((d) => !theirs.some((e) => e.courseId === d.courseId));
    const refresh = theirs.filter((e) => {
      const d = desired.get(e.courseId);
      return d && (d.score !== e.score || d.expected !== e.expected);
    });

    if (!withdraw.length && !create.length && !refresh.length) continue;
    await db.$transaction([
      ...(withdraw.length ? [db.courseAssignment.deleteMany({ where: { id: { in: withdraw.map((w) => w.id) } } })] : []),
      ...(create.length
        ? [
            db.courseAssignment.createMany({
              data: create.map((d) => ({ ...d, employeeId: person.id, cycleId: review.cycleId })),
              skipDuplicates: true,
            }),
          ]
        : []),
      ...refresh.map((e) => {
        const d = desired.get(e.courseId)!;
        // `select` keeps the returned row to columns that exist before 0016;
        // the due date stays what it was when the course was first assigned
        return db.courseAssignment.update({
          where: { id: e.id },
          data: { score: d.score, expected: d.expected },
          select: { id: true },
        });
      }),
    ]);
    added += create.length;
    removed += withdraw.length;
    if (create.length) notify.push({
      employeeId: person.id,
      count: create.length,
      // a single one is opened itself, several as the list they are in
      href: create.length === 1 ? `/lms/${courseById.get(create[0]!.courseId)!.slug}` : "/lms#assigned",
    });
  }

  // every assignment is also a goal in the plan, kept in step here
  await syncAssignedGoals(ids);

  if (notify.length) {
    await db.notification.createMany({
      data: notify.map((n) => ({
        employeeId: n.employeeId,
        kind: "LMS" as const,
        channel: "IN_APP" as const,
        titleEn: "New courses assigned to you",
        titleTh: "มีคอร์สที่ได้รับมอบหมายใหม่",
        bodyEn: `${n.count} course(s) from your assessment result, to close the gap to your position's expected level. Please finish within ${ASSIGNMENT_DUE_DAYS} days.`,
        bodyTh: `${n.count} คอร์สจากผลการประเมินของคุณ เพื่อปิดช่องว่างให้ถึงระดับที่ตำแหน่งของคุณคาดหวัง กรุณาเรียนให้จบภายใน ${ASSIGNMENT_DUE_DAYS} วัน`,
        href: n.href,
      })),
    });
  }
  return { added, removed };
}

/**
 * The stamp on a goal the system made from an assignment. Such a goal has no
 * author (`createdById` null) and exactly this remark, which is how the IDP
 * labels it and how the sync tells it from a goal somebody wrote. A manager
 * who edits it re-stamps the remark, and from then on it is theirs.
 */
export const ASSESSMENT_GOAL_REMARK = "Assigned from your assessment";

/** Whether a goal is one `syncAssignedGoals` made and still looks after. */
export const isAssessmentGoal = (g: { createdById: string | null; remark: string | null }) =>
  g.createdById === null && g.remark === ASSESSMENT_GOAL_REMARK;

/**
 * "คอร์สที่ assign ให้ควรมาอยู่ใน IDP เลย auto": each assigned course appears
 * in the person's development plan as a goal nobody had to write — the
 * assignment's competency, from its score to its expected level, the course
 * as the activity, from the day it was assigned to its due date. Being a real
 * `IdpGoal`, its progress, points, notifications and the manager's Team
 * Profile all come from the code that already handles goals.
 *
 *   - A course that already backs a goal of theirs (a manager's, their own) is
 *     already in the plan, so no second goal is made for it.
 *   - When the assignment goes, its goal goes too — unless it has progress or
 *     evidence, which are never thrown away.
 *   - A new score or expected level moves the goal's levels with it.
 *
 * Safe to run again at any time: it only ever converges on the assignments.
 */
export async function syncAssignedGoals(
  employeeIds?: string[],
): Promise<{ created: number; removed: number; updated: number }> {
  const where = employeeIds ? { employeeId: { in: employeeIds } } : {};
  const [assignments, goals] = await Promise.all([
    db.courseAssignment.findMany({
      where,
      select: {
        id: true,
        employeeId: true,
        courseId: true,
        competencyId: true,
        score: true,
        expected: true,
        createdAt: true,
      },
    }),
    db.idpGoal.findMany({
      where: { ...where, courseId: { not: null } },
      select: {
        id: true,
        employeeId: true,
        courseId: true,
        createdById: true,
        remark: true,
        fromLevel: true,
        toLevel: true,
        completedAt: true,
        _count: { select: { evidence: true } },
      },
    }),
  ]);

  const key = (employeeId: string, courseId: string) => `${employeeId}:${courseId}`;
  const assigned = new Map(assignments.map((a) => [key(a.employeeId, a.courseId), a]));
  const goalFor = new Map<string, (typeof goals)[number]>();
  for (const g of goals) {
    const k = key(g.employeeId, g.courseId!);
    // an author's goal on the course wins over a system one in the lookup
    if (!goalFor.has(k) || !isAssessmentGoal(g)) goalFor.set(k, g);
  }

  const missing = assignments.filter((a) => !goalFor.has(key(a.employeeId, a.courseId)));
  const due = await dueDatesOf(missing);

  const orphans = goals.filter((g) => isAssessmentGoal(g) && !assigned.has(key(g.employeeId, g.courseId!)));
  // progress is a chapter row or a completion on that course
  const started = orphans.length
    ? await db.enrollment.findMany({
        where: {
          OR: orphans.map((g) => ({ employeeId: g.employeeId, courseId: g.courseId! })),
          AND: [{ OR: [{ completedAt: { not: null } }, { chapters: { some: {} } }] }],
        },
        select: { employeeId: true, courseId: true },
      })
    : [];
  const startedKey = new Set(started.map((s) => key(s.employeeId, s.courseId)));
  const removable = orphans.filter(
    (g) => !g.completedAt && g._count.evidence === 0 && !startedKey.has(key(g.employeeId, g.courseId!)),
  );

  const moved = goals.flatMap((g) => {
    const a = isAssessmentGoal(g) ? assigned.get(key(g.employeeId, g.courseId!)) : undefined;
    return a && !g.completedAt && (a.score !== g.fromLevel || a.expected !== g.toLevel)
      ? [{ id: g.id, fromLevel: a.score, toLevel: a.expected }]
      : [];
  });

  if (!missing.length && !removable.length && !moved.length) return { created: 0, removed: 0, updated: 0 };
  await db.$transaction([
    ...(missing.length
      ? [
          db.idpGoal.createMany({
            data: missing.map((a) => ({
              employeeId: a.employeeId,
              competencyId: a.competencyId,
              courseId: a.courseId,
              fromLevel: a.score,
              toLevel: a.expected,
              activity: "ONLINE_COURSE" as const,
              startDate: a.createdAt,
              dueDate: due.get(a.id)!,
              remark: ASSESSMENT_GOAL_REMARK,
              createdById: null,
            })),
          }),
        ]
      : []),
    ...(removable.length ? [db.idpGoal.deleteMany({ where: { id: { in: removable.map((g) => g.id) } } })] : []),
    ...moved.map((m) =>
      db.idpGoal.update({ where: { id: m.id }, data: { fromLevel: m.fromLevel, toLevel: m.toLevel }, select: { id: true } }),
    ),
  ]);
  return { created: missing.length, removed: removable.length, updated: moved.length };
}

export type AssignedCourse = {
  courseId: string;
  competencyId: string;
  competencyNameEn: string;
  competencyNameTh: string | null;
  score: number;
  expected: number;
  assignedAt: string;
  /** when it should be finished (ISO) */
  dueAt: string;
  /** decided on the server, so both renders of the page agree */
  overdue: boolean;
};

/** An assignment is due this long after it was made. */
export const ASSIGNMENT_DUE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whether `CourseAssignment.dueAt` exists yet (migration 0016), asked once
 * rather than per query; an absence is re-checked after a minute.
 */
let dueColumnSeen: { exists: boolean; at: number } | null = null;
async function dueColumnExists(): Promise<boolean> {
  if (dueColumnSeen && (dueColumnSeen.exists || Date.now() - dueColumnSeen.at < 60_000)) {
    return dueColumnSeen.exists;
  }
  const rows = await db.$queryRaw<{ exists: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'CourseAssignment' AND column_name = 'dueAt'
    ) AS "exists"`;
  dueColumnSeen = { exists: Boolean(rows[0]?.exists), at: Date.now() };
  return dueColumnSeen.exists;
}

/**
 * The due date of each assignment, by id. Read with raw SQL so the typed
 * queries never name a column the database may not have yet; without it the
 * date is the rule itself, `createdAt` + 30 days — the same value 0016 stores.
 */
export async function dueDatesOf(
  rows: { id: string; createdAt: Date }[],
): Promise<Map<string, Date>> {
  const out = new Map<string, Date>();
  for (const r of rows) {
    out.set(r.id, new Date(r.createdAt.getTime() + ASSIGNMENT_DUE_DAYS * DAY_MS));
  }
  if (!rows.length || !(await dueColumnExists())) return out;
  const stored = await db.$queryRaw<{ id: string; dueAt: Date }[]>`
    SELECT "id", "dueAt" FROM "CourseAssignment" WHERE "id" = ANY(${rows.map((r) => r.id)})`;
  for (const s of stored) out.set(s.id, s.dueAt);
  return out;
}

/** What one person has been assigned, by course. */
export async function getAssignments(employeeId: string): Promise<Map<string, AssignedCourse>> {
  const rows = await db.courseAssignment.findMany({
    where: { employeeId },
    select: {
      id: true,
      courseId: true,
      competencyId: true,
      score: true,
      expected: true,
      createdAt: true,
      competency: { select: { nameEn: true, nameTh: true } },
    },
  });
  const due = await dueDatesOf(rows);
  const now = Date.now();
  return new Map(
    rows.map((r) => {
      const dueAt = due.get(r.id)!;
      return [
        r.courseId,
        {
          courseId: r.courseId,
          competencyId: r.competencyId,
          competencyNameEn: r.competency.nameEn,
          competencyNameTh: r.competency.nameTh,
          score: r.score,
          expected: r.expected,
          assignedAt: r.createdAt.toISOString(),
          dueAt: dueAt.toISOString(),
          overdue: dueAt.getTime() < now,
        },
      ];
    }),
  );
}
