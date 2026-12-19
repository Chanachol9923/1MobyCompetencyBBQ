"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { completeItemAction, recordTestAction } from "@/app/(app)/lms/actions";
import { openPlanChestAction } from "@/app/(app)/idp/actions";
import { db } from "@/lib/db";
import { dayNumber, dayToDate, streakFromDays } from "@/lib/streak";
import { getCompetencyQuestions } from "@/server/assessment";
import { awardBadge } from "@/server/badges";
import { findCurrentCycle } from "@/server/current-cycle";
import { syncCourseAssignments } from "@/server/course-assignment";
import { answerSheet } from "@/server/course-test";
import { AS_COOKIE, getGod, goTo, lookAt, type Change } from "@/server/god";
import { getKeepQuest, getPlanWorld, type Quest } from "@/server/plan-world";
import { getViewer } from "@/server/session";
import type { FedFire } from "@/server/streak-actions";

/*
 * What the god mode panel can do. Every action first checks that the dev
 * account is behind the request, and acts on the person it stands in for.
 * Going forward uses the very actions a learner uses, so points, badges,
 * certificates and notifications come out exactly as they would for them.
 */

export type GodResult = { ok: true; note?: string } | { ok: false; error: string };

async function person(): Promise<string | null> {
  if (!(await getGod())) return null;
  return (await getViewer())?.employeeId ?? null;
}

/** Runs something done to the person, with a moment to go back to on either side. */
async function act(note: string, run: (employeeId: string) => Promise<string | void>): Promise<GodResult> {
  const id = await person();
  if (!id) return { ok: false, error: "no_person" };
  await lookAt(id);
  try {
    const said = await run(id);
    await lookAt(id, note);
    revalidatePath("/", "layout");
    return { ok: true, note: said || undefined };
  } catch (err) {
    await lookAt(id, note);
    revalidatePath("/", "layout");
    return { ok: false, error: err instanceof Error ? err.message : "failed" };
  }
}

/* --------------------------------------------------------------- who, and when */

export async function godActAs(userId: string | null): Promise<GodResult> {
  if (!(await getGod())) return { ok: false, error: "not_god" };
  const jar = await cookies();
  if (userId) jar.set(AS_COOKIE, userId, { httpOnly: true, sameSite: "lax", path: "/" });
  else jar.delete(AS_COOKIE);
  revalidatePath("/", "layout");
  return { ok: true };
}

export type GodUser = { id: string; name: string; role: string; isStaff: boolean };

export async function godUsers(): Promise<GodUser[]> {
  if (!(await getGod())) return [];
  const rows = await db.user.findMany({
    where: { status: "ACTIVE" },
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { nameEn: true } },
      employee: { select: { name: true, jobRole: { select: { name: true } }, _count: { select: { reports: true } } } },
    },
  });
  return rows
    .map((u) => ({
      id: u.id,
      name: u.employee?.name ?? u.name ?? u.email,
      role: u.employee ? `${u.employee.jobRole.name}${u.employee._count.reports ? ` · ${u.employee._count.reports} reports` : ""}` : (u.role?.nameEn ?? ""),
      isStaff: u.employee !== null,
    }))
    .sort((a, b) => Number(a.isStaff) - Number(b.isStaff) || a.name.localeCompare(b.name));
}

export type GodMoment = { at: number; change: Change[]; note: string | null };
export type GodHistory = { cursor: number; moments: GodMoment[] };

export async function godLook(): Promise<GodHistory | null> {
  const id = await person();
  if (!id) return null;
  const book = await lookAt(id);
  return { cursor: book.cursor, moments: book.moments.map(({ at, change, note }) => ({ at, change, note })) };
}

export async function godGoTo(index: number): Promise<GodResult> {
  const id = await person();
  if (!id) return { ok: false, error: "no_person" };
  const ok = await goTo(id, index);
  revalidatePath("/", "layout");
  return ok ? { ok: true } : { ok: false, error: "nothing_there" };
}

/* ------------------------------------------------------------------ the state */

export type GodCourse = {
  slug: string;
  titleEn: string;
  titleTh: string | null;
  done: number;
  total: number;
  pre: number | null;
  post: number | null;
  certificate: boolean;
  /** the stronghold of the plan it belongs to */
  keep: string | null;
};
export type GodKeep = { key: string; nameEn: string; nameTh: string | null; group: "CORE" | "FUNCTIONAL" | "MANAGERIAL"; state: string; done: number; total: number };
export type GodState = {
  courses: GodCourse[];
  keeps: GodKeep[];
  badges: { key: string; nameEn: string; nameTh: string | null; held: boolean }[];
  points: number;
  streak: { phase: string; days: number };
};

export async function godState(): Promise<GodState | null> {
  const id = await person();
  if (!id) return null;
  const [{ insides }, courses, badges, points, days] = await Promise.all([
    getPlanWorld(id),
    db.course.findMany({
      where: { status: "PUBLISHED" },
      select: {
        id: true,
        slug: true,
        titleEn: true,
        titleTh: true,
        _count: { select: { chapters: true } },
        enrollments: { where: { employeeId: id }, select: { _count: { select: { chapters: true } } } },
        testResults: { where: { employeeId: id }, select: { kind: true, score: true } },
        certificates: { where: { employeeId: id }, select: { id: true } },
      },
      orderBy: { titleEn: "asc" },
    }),
    db.badge.findMany({ where: { active: true }, orderBy: { nameEn: "asc" }, select: { key: true, nameEn: true, nameTh: true, holders: { where: { employeeId: id }, select: { badgeId: true } } } }),
    db.pointLedger.aggregate({ where: { employeeId: id }, _sum: { delta: true } }),
    db.loginDay.findMany({ where: { employeeId: id }, select: { day: true } }),
  ]);
  const home = new Map(insides.flatMap((i) => i.steps.map((s) => [s.courseId, i.keep.key] as const)));
  const streak = streakFromDays(days.map((d) => Math.round(d.day.getTime() / 86_400_000)), dayNumber());
  return {
    courses: courses.map((c) => ({
      slug: c.slug,
      titleEn: c.titleEn,
      titleTh: c.titleTh,
      done: c.enrollments[0]?._count.chapters ?? 0,
      total: c._count.chapters,
      pre: c.testResults.find((t) => t.kind === "PRE")?.score ?? null,
      post: c.testResults.find((t) => t.kind === "POST")?.score ?? null,
      certificate: c.certificates.length > 0,
      keep: home.get(c.id) ?? null,
    })),
    keeps: insides.map(({ keep: k }) => ({ key: k.key, nameEn: k.nameEn, nameTh: k.nameTh, group: k.group, state: k.state, done: k.done, total: k.total })),
    badges: badges.map((b) => ({ key: b.key, nameEn: b.nameEn, nameTh: b.nameTh, held: b.holders.length > 0 })),
    points: points._sum.delta ?? 0,
    streak: { phase: streak.phase, days: streak.days },
  };
}

/* -------------------------------------------------------------------- courses */

/** The right answers to the paper a test window has open; null for anyone but the dev account. */
export async function godAnswers(slug: string, kind: "PRE" | "POST"): Promise<number[] | null> {
  if (!(await getGod())) return null;
  const course = await db.course.findUnique({ where: { slug }, select: { id: true } });
  return course ? (await answerSheet(course.id, kind)).answers : null;
}

async function must<T extends { ok: boolean }>(res: T) {
  if (!res.ok) throw new Error((res as unknown as { error?: string }).error ?? "failed");
  return res;
}

async function takeTest(courseId: string, slug: string, kind: "PRE" | "POST") {
  const { key, answers } = await answerSheet(courseId, kind);
  await must(await recordTestAction({ slug, kind, paperKey: key, answers }));
}

/** Goes forward in a course: one stop, every chapter, or all the way to its certificate. */
async function forward(employeeId: string, slug: string, how: "step" | "chapters" | "pass"): Promise<string> {
  const course = await db.course.findUnique({
    where: { slug },
    select: { id: true, chapters: { orderBy: { sortOrder: "asc" }, select: { id: true, titleEn: true, items: { orderBy: { sortOrder: "asc" }, select: { id: true, titleEn: true, kind: true, mediaUrl: true } } } } },
  });
  if (!course) throw new Error("not_found");
  const [tests, progress, items] = await Promise.all([
    db.testResult.findMany({ where: { employeeId, courseId: course.id }, select: { kind: true, score: true } }),
    db.chapterProgress.findMany({ where: { enrollment: { employeeId, courseId: course.id } }, select: { chapterId: true } }),
    db.itemProgress.findMany({ where: { enrollment: { employeeId, courseId: course.id } }, select: { itemId: true } }),
  ]);
  const seen = new Set(items.map((i) => i.itemId));
  const done = new Set(progress.map((p) => p.chapterId));
  if (!done.size && !tests.some((t) => t.kind === "PRE")) {
    await takeTest(course.id, slug, "PRE");
    if (how === "step") return "Pre-test";
  }
  for (const c of course.chapters.filter((x) => !done.has(x.id))) {
    // one step is one piece of its content; the last of them closes the chapter
    const left = c.items.filter((i) => !seen.has(i.id));
    for (const i of left.length ? left : c.items.slice(0, 1)) {
      // a video only counts once it was played to its end
      if (i.kind === "VIDEO" && i.mediaUrl) {
        const all = { mediaUrl: i.mediaUrl, durationSec: 1, reachedSec: 1, lastSec: 0 };
        await db.videoWatch.upsert({
          where: { employeeId_itemId: { employeeId, itemId: i.id } },
          create: { employeeId, itemId: i.id, ...all },
          update: all,
        });
      }
      await must(await completeItemAction({ slug, itemId: i.id }));
      if (how === "step") return c.items.length > 1 ? i.titleEn : c.titleEn;
    }
  }
  if (how === "chapters") return "";
  if (how === "step" && tests.some((t) => t.kind === "POST" && t.score >= 70)) return "nothing left";
  await takeTest(course.id, slug, "POST");
  return "Post-test";
}

/** As if the person had never opened the course. */
async function forget(employeeId: string, slug: string) {
  const course = await db.course.findUnique({
    where: { slug },
    select: { id: true, competencyId: true, chapters: { select: { id: true } }, idpGoals: { where: { employeeId }, select: { id: true, competencyId: true } } },
  });
  if (!course) throw new Error("not_found");
  const lands = [course.competencyId, ...course.idpGoals.map((g) => g.competencyId)].filter((x): x is string => x !== null);
  await db.$transaction([
    db.enrollment.deleteMany({ where: { employeeId, courseId: course.id } }),
    db.videoWatch.deleteMany({ where: { employeeId, item: { chapter: { courseId: course.id } } } }),
    db.testResult.deleteMany({ where: { employeeId, courseId: course.id } }),
    db.certificate.deleteMany({ where: { employeeId, courseId: course.id } }),
    db.idpGoal.updateMany({ where: { id: { in: course.idpGoals.map((g) => g.id) } }, data: { completedAt: null, manualProgress: 0 } }),
    // what it paid goes too, or it would pay nothing the next time
    db.pointLedger.deleteMany({
      where: {
        employeeId,
        OR: [
          { refId: { in: [course.id, ...course.chapters.map((c) => c.id), ...course.idpGoals.map((g) => g.id)] } },
          { refId: { endsWith: `:${course.id}` } },
          ...lands.map((l) => ({ refType: "PlanKeep", refId: { startsWith: `${l}:` } })),
        ],
      },
    }),
  ]);
}

export async function godCourse(slug: string, how: "step" | "chapters" | "pass" | "reset"): Promise<GodResult> {
  return act(`${how} · ${slug}`, async (id) => (how === "reset" ? void (await forget(id, slug)) : forward(id, slug, how)));
}

/** A whole stronghold at once. `last` leaves its final post-test, to see it fall with one's own eyes. */
export async function godKeep(key: string, how: "pass" | "last" | "reset"): Promise<GodResult> {
  return act(`${how} · ${key}`, async (id) => {
    const inside = (await getPlanWorld(id)).insides.find((i) => i.keep.key === key);
    if (!inside) throw new Error("not_found");
    if (how === "reset") {
      for (const s of inside.steps) await forget(id, s.slug);
      return;
    }
    for (const [i, s] of inside.steps.entries()) {
      const final = how === "last" && i === inside.steps.length - 1;
      // taken already: its last course is gone over again
      if (final) await forget(id, s.slug);
      await forward(id, s.slug, final ? "chapters" : "pass");
      // a chest that cannot be opened yet is simply left standing
      if (!final && s.chest) await openPlanChestAction({ key, courseId: s.courseId }).catch(() => null);
    }
  });
}

/* ----------------------------------------------------- fire, points and badges */

/** A run of `run` days that ended `missed` days before yesterday. Today is not fed, so its scene plays on the next page. */
export async function godStreak(run: number, missed: number): Promise<GodResult> {
  return act(`fire ${run} · missed ${missed}`, async (employeeId) => {
    const last = dayNumber() - 1 - missed;
    await db.$transaction([
      db.loginDay.deleteMany({ where: { employeeId } }),
      db.pointLedger.deleteMany({ where: { employeeId, refType: { in: ["StreakDay", "StreakMilestone"] } } }),
      db.loginDay.createMany({ data: Array.from({ length: run }, (_, i) => ({ employeeId, day: dayToDate(last - i) })) }),
    ]);
  });
}

export async function godPoints(delta: number): Promise<GodResult> {
  return act(`points ${delta}`, async (employeeId) => {
    await db.pointLedger.create({ data: { employeeId, delta: Math.trunc(delta), reason: "God mode" } });
  });
}

export async function godBadge(key: string, on: boolean): Promise<GodResult> {
  return act(`badge ${on ? "+" : "-"} ${key}`, async (employeeId) => {
    const b = await db.badge.findUnique({ where: { key } });
    if (!b) throw new Error("not_found");
    if (!on) {
      await db.badgePin.deleteMany({ where: { employeeId, badgeId: b.id } });
      await db.employeeBadge.deleteMany({ where: { employeeId, badgeId: b.id } });
      return;
    }
    const cycle = b.perCycle ? await findCurrentCycle() : null;
    await awardBadge(employeeId, b, cycle?.key ?? "");
  });
}

/* ----------------------------------------------------------------- assessment */

/** The person's assessment of this cycle: none, or every competency at one score by both sides. */
export async function godAssess(score: 1 | 2 | 3 | 4 | null): Promise<GodResult> {
  return act(score ? `assessed at ${score}` : "not assessed", async (subjectId) => {
    const cycle = await findCurrentCycle();
    if (!cycle) throw new Error("no_cycle");
    await db.assessment.deleteMany({ where: { cycleId: cycle.id, subjectId } });
    if (score) {
      const [questions, me] = await Promise.all([
        getCompetencyQuestions(subjectId),
        db.employee.findUnique({ where: { id: subjectId }, select: { managerId: true } }),
      ]);
      const sides = [{ reviewerId: subjectId, mode: "SELF" as const }, ...(me?.managerId ? [{ reviewerId: me.managerId, mode: "SUPERVISOR" as const }] : [])];
      for (const side of sides) {
        await db.assessment.create({
          data: {
            cycleId: cycle.id,
            subjectId,
            ...side,
            submittedAt: new Date(),
            scores: { create: questions.map((q) => ({ competencyId: q.id, score })) },
          },
        });
      }
    }
    await syncCourseAssignments([subjectId]);
  });
}

/* --------------------------------------------------------------------- scenes */

/** A stronghold (or the whole land) as it would look when it falls, for playing the scene without changing anything. */
export async function godQuest(group: GodKeep["group"], whole: boolean): Promise<Quest | null> {
  const id = await person();
  if (!id) return null;
  const all = (await getPlanWorld(id)).insides.filter((i) => i.keep.group === group);
  const keep = all.find((i) => i.goals.length)?.keep;
  const quest = keep ? await getKeepQuest(id, keep.key) : null;
  if (!quest) return null;
  return {
    ...quest,
    state: "cleared",
    done: quest.total,
    hoard: { points: quest.hoard.points || 50, state: "ready" } as Quest["hoard"],
    land: quest.land.map((k) => (whole || k.key === quest.key ? { ...k, state: "cleared" } : k)),
    landWon: whole,
    nextLand: quest.nextLand ?? (group === "CORE" ? "FUNCTIONAL" : "CORE"),
  };
}

/** What the fire's scene would be given, for each way a day can go. */
export async function godFire(kind: NonNullable<FedFire["kind"]>): Promise<FedFire | null> {
  if (!(await getGod())) return null;
  const today = dayNumber();
  const [run, missed] = { continue: [6, 0], first: [0, 0], thaw: [12, 1], "thaw-step": [12, 2], stone: [12, 5] }[kind] as [number, number];
  const days = Array.from({ length: run }, (_, i) => today - 1 - missed - i);
  return {
    kind,
    before: streakFromDays(days, today),
    after: streakFromDays([...days, today], today),
    prize: { dayPoints: 1, milestones: [], next: null },
    badges: [],
  };
}
