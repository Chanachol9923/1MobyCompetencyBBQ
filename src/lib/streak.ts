/**
 * The learning streak, Duolingo style. Pure functions, safe on client and server.
 *
 * - Opening Learning or Achievements on a day "feeds the fire" for that day (a `LoginDay` row).
 *   Other pages do not.
 * - Missing 1 to `FREEZE_DAYS` days **freezes** the fire. It is repaired by
 *   feeding it as many days *in a row* as were missed (missed 2 → 2 days in a
 *   row). While frozen the number holds; when the ice is gone the repair days
 *   are added on. Missing a day again mid-repair re-freezes it (the missed
 *   days are added to what is left, at most `FREEZE_DAYS`) and the
 *   in-a-row count starts over.
 * - Missing more than `FREEZE_DAYS` days turns it to **stone**: the run is lost
 *   and the next feed starts again from 1.
 *
 * Days are whole Bangkok calendar days, numbered from the Unix epoch.
 */

import type { PointRuleKey, PointRules } from "@/lib/point-rules";

export const FREEZE_DAYS = 3;

const DAY_MS = 86_400_000;
const BANGKOK_MS = 7 * 3_600_000; // UTC+7, no daylight saving

/** The Bangkok calendar day of a moment, as a day number. */
export const dayNumber = (at: Date | number = Date.now()) =>
  Math.floor(((typeof at === "number" ? at : at.getTime()) + BANGKOK_MS) / DAY_MS);

/** A day number as the UTC-midnight Date a Postgres DATE column stores. */
export const dayToDate = (day: number) => new Date(day * DAY_MS);
/** A Postgres DATE (UTC midnight) back to a day number. */
export const dateToDay = (d: Date) => Math.round(d.getTime() / DAY_MS);

/**
 * - `lit`: fed today, no ice
 * - `thawing`: fed today, but the ice needs more days in a row
 * - `waiting`: fed yesterday, no ice; feed it today
 * - `frozen`: ice, and not fed today (missed days, or mid-repair waiting for today)
 * - `none`: no run — never started, or turned to stone (`lost` = how long it was)
 */
export type StreakPhase = "lit" | "thawing" | "waiting" | "frozen" | "none";

/** One of the last seven days: fed, missed while the fire was kept, or neither. */
export type WeekDay = "fire" | "ice" | "empty";

/** One day of the seven around today: the three before it, today, the three ahead. */
export type StreakDay = {
  /** the day number */
  day: number;
  state: WeekDay | "ahead";
  /** the streak numbers the day moves it past, `from` not included. A day ahead
   *  assumes the fire is fed on every day until then. */
  from: number;
  to: number;
};

/** Days shown on each side of today. */
export const AROUND = 3;

export type StreakState = {
  phase: StreakPhase;
  /** the streak number (held while frozen; 0 when none) */
  days: number;
  /** the ice to melt: days in a row needed, and done so far (null when none) */
  thaw: { need: number; done: number } | null;
  /** frozen: days missed in the latest gap */
  missed: number;
  /** none after stone: how long the lost run was */
  lost: number;
  /** the last seven days, oldest first, today last */
  week: WeekDay[];
  /** today in the middle of seven days, oldest first */
  around: StreakDay[];
  /** the day number the current run began on; null when there is none */
  startDay: number | null;
};

const EMPTY: Omit<StreakState, "around"> = {
  phase: "none",
  days: 0,
  thaw: null,
  missed: 0,
  lost: 0,
  week: ["empty", "empty", "empty", "empty", "empty", "empty", "empty"],
  startDay: null,
};

/** Walks the fed days in order, keeping what each one did to the number. */
function walk(days: number[]) {
  const steps = new Map<number, { from: number; to: number }>();
  let run = 0; // the streak number
  let need = 0; // ice: days in a row needed to melt it (0 = no ice)
  let done = 0; // ...and fed so far, in a row
  let start = days[0]; // first day of the current run
  let last = -Infinity;
  for (const d of days) {
    const before = run;
    const gap = d - last - 1; // days missed before this one
    if (run === 0 || gap > FREEZE_DAYS) {
      run = 1;
      need = done = 0;
      start = d;
    } else if (gap >= 1) {
      // (re)freeze: what is left of the ice plus the new gap, and today is day 1 of the repair
      need = Math.min(FREEZE_DAYS, need - done + gap);
      done = 1;
    } else if (need > 0) {
      done++;
    } else {
      run++;
    }
    if (need > 0 && done >= need) {
      run += need; // the ice is gone; the repair days count
      need = done = 0;
    }
    last = d;
    // a new run starts counting from nothing
    steps.set(d, { from: start === d ? 0 : before, to: run });
  }
  return { run, need, done, start, last, steps };
}

export function streakFromDays(fed: Iterable<number>, today = dayNumber()): StreakState {
  const days = [...new Set(fed)].filter((d) => d <= today).sort((a, b) => a - b);
  const fedSet = new Set(days);

  // the days ahead, if the fire is fed on each of them
  const ahead = Array.from({ length: AROUND + 1 }, (_, i) => today + i).filter((d) => !fedSet.has(d));
  const { steps } = walk([...days, ...ahead]);
  const around = (state: (day: number) => WeekDay): StreakDay[] =>
    Array.from({ length: AROUND * 2 + 1 }, (_, i) => {
      const day = today - AROUND + i;
      const step = steps.get(day) ?? { from: 0, to: 0 };
      return { day, state: day > today ? "ahead" : state(day), ...step };
    });
  if (!days.length) return { ...EMPTY, around: around(() => "empty") };

  const { run, need, done, start, last } = walk(days);
  const gapNow = today - last - 1; // days missed up to yesterday (-1 = fed today)
  const alive = gapNow <= FREEZE_DAYS;
  const stateOf = (d: number): WeekDay =>
    fedSet.has(d) ? "fire" : alive && d >= start && d < today ? "ice" : "empty";
  const week = Array.from({ length: 7 }, (_, i) => stateOf(today - 6 + i));
  const base = { days: run, lost: 0, week, around: around(stateOf), startDay: start };

  if (gapNow < 0) {
    return need > 0
      ? { ...base, phase: "thawing", thaw: { need, done }, missed: 0 }
      : { ...base, phase: "lit", thaw: null, missed: 0 };
  }
  if (gapNow === 0) {
    return need > 0
      ? { ...base, phase: "frozen", thaw: { need, done }, missed: 0 }
      : { ...base, phase: "waiting", thaw: null, missed: 0 };
  }
  if (alive) {
    // what the ice will ask for on return: what is left plus the new gap
    return { ...base, phase: "frozen", thaw: { need: Math.min(FREEZE_DAYS, need - done + gapNow), done: 0 }, missed: gapNow };
  }
  return { phase: "none", days: 0, thaw: null, missed: 0, lost: run, week, around: around(stateOf), startDay: null };
}

/**
 * What the first LMS visit of a day did to the fire, for the animation:
 * - `first`: the very first fed day
 * - `continue`: fed yesterday, one more day
 * - `thaw-step`: frozen; today melts part of the ice, more days needed
 * - `thaw`: frozen; today melts the last of it and the fire relights
 * - `stone`: had turned to stone; the old run is gone and a new one starts
 */
export type CheckInKind = "first" | "continue" | "thaw-step" | "thaw" | "stone";

export type CheckInResult = {
  /** null when today was already fed (no animation) */
  kind: CheckInKind | null;
  before: StreakState;
  after: StreakState;
};

export function checkInKind(before: StreakState, after: StreakState): CheckInKind {
  if (before.phase === "frozen") return after.phase === "thawing" ? "thaw-step" : "thaw";
  if (before.phase === "none") return before.lost > 0 ? "stone" : "first";
  return "continue";
}

/* --------------------------------------------------------------- rewards */

/**
 * The point rewards along a run. Badges sit between them (7, 30, 100 and 365
 * days): those are rows an administrator owns, `Badge.source = "streak"`. They
 * come close together at first and then further apart, each worth more.
 */
const POINT_MILESTONES: [day: number, rule: PointRuleKey][] = [
  [3, "streak3"],
  [14, "streak14"],
  [60, "streak60"],
  [180, "streak180"],
];
/** Past the first year there is one every hundred days, for as long as it burns. */
const LONG_RUN = { from: 500, every: 100 };

/**
 * The point milestones up to a day, always including the next one after it. One
 * set to pay nothing is not a milestone.
 */
export function pointMilestones(days: number, rules: PointRules): { day: number; points: number }[] {
  const out = POINT_MILESTONES.map(([day, rule]) => ({ day, points: rules[rule] }));
  for (let day = LONG_RUN.from; ; day += LONG_RUN.every) {
    out.push({ day, points: rules.streakLong });
    if (day > days) return out.filter((m) => m.points > 0);
  }
}

/** One stop on the streak track. */
export type Milestone = {
  day: number;
  /** what it pays; 0 for a badge already held, which pays only once */
  points: number;
  badge: { key: string; nameEn: string; nameTh: string | null; tone: string | null; icon?: string | null; design?: unknown } | null;
  /** passed in this run, or a badge already in the collection */
  done: boolean;
};

/** What feeding the fire today paid. */
export type StreakPrize = {
  dayPoints: number;
  milestones: { day: number; points: number }[];
  next: { left: number; points: number; badge: Milestone["badge"] } | null;
};

export function nextMilestone(track: Milestone[], days: number): StreakPrize["next"] {
  const m = track.find((x) => !x.done && x.day > days);
  return m ? { left: m.day - days, points: m.points, badge: m.badge } : null;
}
