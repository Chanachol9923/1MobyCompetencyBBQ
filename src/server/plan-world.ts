import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { POINT_REF, type CourseCategory } from "@/components/learning/model";
import { getAllPrerequisiteIds } from "@/server/course-prerequisites";
import { getIdpView, type IdpGoalView } from "@/server/learning";
import { loadRecord, USABLE_COURSE, walk, WALK_COURSE, type JourneyChest, type PathStepView } from "@/server/journeys";

/**
 * The development plan as a world to conquer: a biome for each competency
 * group, a stronghold for each competency, and inside it the way through the
 * courses its goals ask for.
 *
 * Nothing about it is stored except the points paid. Where a person stands is
 * worked out from what they finished, by the same code as a training journey.
 */

export type KeepState =
  /** the supervisor has not scored it yet */
  | "fog"
  /** at or above the expected level: nothing to do here */
  | "held"
  /** below it, and there is no course for it yet */
  | "sealed"
  /** there is a way in and nobody has taken it */
  | "ready"
  | "battle"
  | "cleared";

export type Keep = {
  key: string;
  competencyId: string;
  group: CourseCategory;
  nameEn: string;
  nameTh: string | null;
  expected: number | null;
  manager: number | null;
  state: KeepState;
  /** 0–100 of everything there is to do inside */
  percent: number;
  /** stops passed, and how many there are */
  done: number;
  total: number;
  /** the nearest due date of a goal not finished, yyyy-mm-dd */
  dueDate: string | null;
  /** a chest inside that can be opened now */
  chestWaiting: boolean;
  goalIds: string[];
  /** what is inside, in the order it is walked: for a look without going in */
  courses: {
    id: string;
    titleEn: string;
    titleTh: string | null;
    cover: string | null;
    done: number;
    total: number;
    locked: boolean;
  }[];
  /** every course of this competency the person has finished, latest first:
   *  what was learned here, also where there is nothing left to do */
  learned: { id: string; titleEn: string; titleTh: string | null; cover: string | null; level: number | null; on: string }[];
  /** goals without a course: coaching, work on the job */
  tasks: number;
  /** points still to be had inside */
  ahead: number;
};

export type KeepInside = {
  keep: Keep;
  goals: IdpGoalView[];
  steps: PathStepView[];
  /** the big chest at the end */
  hoard: JourneyChest;
  /** points collected in here, and those still to be had */
  collected: number;
  ahead: number;
};

/** The same order, except that a course never stands before one it needs. */
function neededFirst<T extends { id: string }>(courses: T[], needs: Map<string, string[]> | null): T[] {
  const left = [...courses];
  const out: T[] = [];
  while (left.length) {
    const free = left.findIndex((c) => !needs?.get(c.id)?.some((id) => left.some((x) => x.id === id)));
    out.push(...left.splice(Math.max(0, free), 1));
  }
  return out;
}

/** The big chest pays once for every level the plan brings a competency to. */
const hoardRef = (competencyId: string, goals: IdpGoalView[]) =>
  `${competencyId}:${Math.max(...goals.map((g) => g.toLevel))}`;

export const getPlanWorld = cache(async (employeeId: string) => {
  const view = await getIdpView(employeeId);
  const { goals, competencies } = view;

  const ids = [...new Set([...competencies.map((c) => c.competencyId), ...goals.map((g) => g.competencyId)])];
  const courseIds = [...new Set(goals.map((g) => g.courseId).filter((id): id is string => Boolean(id)))];
  const [dictionary, courses, needs, finished] = await Promise.all([
    db.competency.findMany({
      where: { id: { in: ids } },
      select: { id: true, key: true, group: true, nameEn: true, nameTh: true, sortOrder: true },
    }),
    courseIds.length
      ? db.course.findMany({
          where: { id: { in: courseIds }, ...USABLE_COURSE },
          select: { ...WALK_COURSE, level: true, pathOrder: true },
        })
      : [],
    getAllPrerequisiteIds(),
    db.enrollment.findMany({
      where: { employeeId, completedAt: { not: null }, course: { competencyId: { in: ids } } },
      orderBy: { completedAt: "desc" },
      select: { completedAt: true, course: { select: { id: true, competencyId: true, titleEn: true, titleTh: true, cover: true, level: true } } },
    }),
  ]);
  const goalsOf = (id: string) => goals.filter((g) => g.competencyId === id);
  const chestRef = (competencyId: string, courseId: string) => `${competencyId}:${courseId}`;
  const rec = await loadRecord(employeeId, courses, [
    {
      refType: POINT_REF.planChest,
      refId: { in: goals.flatMap((g) => (g.courseId ? [chestRef(g.competencyId, g.courseId)] : [])) },
    },
    { refType: POINT_REF.planKeep, refId: { in: ids.filter((id) => goalsOf(id).length).map((id) => hoardRef(id, goalsOf(id))) } },
  ]);

  const insides = dictionary
    .sort((a, b) => a.sortOrder - b.sortOrder || a.nameEn.localeCompare(b.nameEn))
    .map((c): KeepInside => {
      const mine = goalsOf(c.id);
      const standing = competencies.find((x) => x.competencyId === c.id);
      const dueOf = (courseId: string) => mine.find((g) => g.courseId === courseId)!.dueDate;
      const legs = neededFirst(
        courses
        .filter((x) => mine.some((g) => g.courseId === x.id))
        // the lower level first, as the courses build on each other, then the order of the level's path
        .sort(
          (a, b) =>
            (a.level ?? 9) - (b.level ?? 9) ||
            (a.pathOrder ?? 99) - (b.pathOrder ?? 99) ||
            dueOf(a.id).localeCompare(dueOf(b.id)) ||
            a.titleEn.localeCompare(b.titleEn),
        ),
        needs,
      ).map((course) => ({
          course,
          chestPoints: rec.rules.planChest,
          chest: { refType: POINT_REF.planChest, refId: chestRef(c.id, course.id) },
          chestBeforeTest: true,
        }));
      const way = walk(rec, legs, true);

      // what a supervisor set without a course: coaching, work on the job
      const tasks = mine.filter((g) => !legs.some((l) => l.course.id === g.courseId));
      const stops = way.steps.flatMap((s) => s.stops);
      const total = stops.length + tasks.length;
      const done = stops.filter((s) => s.state === "done").length + tasks.filter((g) => g.complete).length;
      const part = tasks.reduce((n, g) => n + (g.complete ? 0 : g.progress / 100), 0);
      const cleared = total > 0 && done === total;

      const state: KeepState = mine.length
        ? cleared
          ? "cleared"
          : done || part
            ? "battle"
            : "ready"
        : !standing || standing.manager === null
          ? "fog"
          : standing.manager >= standing.expected
            ? "held"
            : "sealed";

      const paid = mine.length ? rec.paid.get(`${POINT_REF.planKeep}:${hoardRef(c.id, mine)}`) : undefined;
      const hoard: JourneyChest =
        paid !== undefined
          ? { points: paid, state: "opened" }
          : { points: rec.rules.planKeep, state: cleared ? "ready" : "locked" };
      const left = mine.filter((g) => !g.complete).map((g) => g.dueDate).sort();

      const ahead = way.ahead + (hoard.state === "opened" ? 0 : hoard.points);

      return {
        keep: {
          key: c.key,
          competencyId: c.id,
          group: c.group,
          nameEn: c.nameEn,
          nameTh: c.nameTh,
          expected: standing?.expected ?? null,
          manager: standing?.manager ?? null,
          state,
          percent: cleared ? 100 : total ? Math.min(99, Math.round(((done + part) / total) * 100)) : 0,
          done,
          total,
          dueDate: cleared ? null : (left[0] ?? null),
          chestWaiting:
            way.steps.some((s) => s.chest?.state === "ready") || (hoard.state === "ready" && hoard.points > 0),
          goalIds: mine.map((g) => g.id),
          courses: way.steps.map((s) => ({
            id: s.courseId,
            titleEn: s.titleEn,
            titleTh: s.titleTh,
            cover: s.cover,
            done: s.stops.filter((n) => n.state === "done").length,
            total: s.stops.length,
            locked: s.state === "locked",
          })),
          learned: finished
            .filter((x) => x.course.competencyId === c.id)
            .map(({ completedAt, course }) => ({
              id: course.id,
              titleEn: course.titleEn,
              titleTh: course.titleTh,
              cover: course.cover,
              level: course.level,
              on: completedAt!.toISOString().slice(0, 10),
            })),
          tasks: tasks.length,
          ahead,
        },
        goals: mine,
        steps: way.steps,
        hoard,
        collected: way.collected + (paid ?? 0),
        ahead,
      };
    });

  return { view, insides };
});

/** One stronghold from within; null when there is nothing to walk there. */
export async function getKeep(employeeId: string, key: string): Promise<KeepInside | null> {
  const { insides } = await getPlanWorld(employeeId);
  return insides.find((k) => k.keep.key === key && k.goals.length > 0) ?? null;
}

/** What the ledger calls a chest in here; `courseId` null is the big one. */
export const planChestRef = (inside: KeepInside, courseId: string | null) =>
  courseId
    ? { refType: POINT_REF.planChest, refId: `${inside.keep.competencyId}:${courseId}` }
    : { refType: POINT_REF.planKeep, refId: hoardRef(inside.keep.competencyId, inside.goals) };

/* ------------------------------------------------------- from inside a course */

type Named = { key: string; nameEn: string; nameTh: string | null };

/**
 * Which stronghold a course is part of taking, and what comes after it: so the
 * course page can go on to the next course, the next stronghold and the next
 * land without the learner having to find the way back to the map.
 */
export type Quest = Named & {
  /** this stronghold at this level; what "already celebrated" is remembered by */
  id: string;
  group: CourseCategory;
  /** which of the buildings it is */
  shape: number;
  state: KeepState;
  done: number;
  total: number;
  /** where this course stands among the ones inside */
  at: number;
  courses: number;
  /** courses of the trail already complete: each is one stop on it */
  coursesDone: number;
  chest: JourneyChest | null;
  hoard: JourneyChest;
  /** the next course to clear in here */
  next: { slug: string; titleEn: string; titleTh: string | null } | null;
  /** every stronghold of the land, and whether none is left to take */
  land: (Named & { state: KeepState })[];
  landWon: boolean;
  nextKeep: Named | null;
  nextLand: CourseCategory | null;
};

const LANDS: CourseCategory[] = ["CORE", "FUNCTIONAL", "MANAGERIAL"];
const toTake = (k: Keep) => k.state === "ready" || k.state === "battle";

function questOf(insides: KeepInside[], inside: KeepInside, courseId: string | null): Quest {
  const { keep, steps, hoard, goals } = inside;
  const named = (k: Keep): Named => ({ key: k.key, nameEn: k.nameEn, nameTh: k.nameTh });
  const land = insides.map((i) => i.keep).filter((k) => k.group === keep.group);
  const at = steps.findIndex((s) => s.courseId === courseId);
  const unfinished = (s: PathStepView) => s.courseId !== courseId && s.stops.some((n) => n.state !== "done");
  const next = steps.slice(at + 1).find(unfinished) ?? steps.find(unfinished);
  const turn = LANDS.indexOf(keep.group);
  return {
    ...named(keep),
    id: hoardRef(keep.competencyId, goals),
    group: keep.group,
    shape: land.findIndex((k) => k.key === keep.key),
    state: keep.state,
    done: keep.done,
    total: keep.total,
    at: Math.max(0, at),
    courses: steps.length,
    coursesDone: steps.filter((s) => s.state === "complete").length,
    chest: steps[at]?.chest ?? null,
    hoard,
    next: next ? { slug: next.slug, titleEn: next.titleEn, titleTh: next.titleTh } : null,
    land: land.map((k) => ({ ...named(k), state: k.state })),
    landWon: land.every((k) => k.state === "cleared" || k.state === "held"),
    nextKeep: ((k) => (k ? named(k) : null))(land.find((k) => k.key !== keep.key && toTake(k))),
    nextLand:
      [1, 2]
        .map((n) => LANDS[(turn + n) % LANDS.length]!)
        .find((g) => insides.some((i) => i.keep.group === g && toTake(i.keep))) ?? null,
  };
}

/** The quest a course belongs to; null when it is in nobody's plan here. */
export async function getCourseQuest(employeeId: string, courseId: string): Promise<Quest | null> {
  const { insides } = await getPlanWorld(employeeId);
  const homes = insides.filter((i) => i.steps.some((s) => s.courseId === courseId));
  const home = homes.find((i) => i.keep.state !== "cleared") ?? homes[0];
  return home ? questOf(insides, home, courseId) : null;
}

export async function getKeepQuest(employeeId: string, key: string): Promise<Quest | null> {
  const { insides } = await getPlanWorld(employeeId);
  const inside = insides.find((i) => i.keep.key === key && i.goals.length > 0);
  return inside ? questOf(insides, inside, null) : null;
}
