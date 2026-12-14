import "server-only";
import { db } from "@/lib/db";
import { SPENDING_REF_TYPES } from "@/server/competency";

/**
 * Learning streaks, the way Duolingo and other habit apps keep people coming
 * back: a day counts when the person learned something — finished a chapter or
 * earned points — and the streak is how many days in a row that has happened.
 *
 * Like those apps, a streak is not lost the moment the day turns: until today
 * ends it still shows yesterday's run, flagged `today: false` so the screen can
 * say "learn today to keep it". Days are counted in Bangkok time.
 */
export type Streak = {
  /** consecutive active days, ending today or yesterday; 0 when broken */
  days: number;
  /** today already counts */
  today: boolean;
  /** the last seven days, oldest first, today last */
  week: boolean[];
};

const DAY_MS = 86_400_000;
const BANGKOK_MS = 7 * 3_600_000; // UTC+7, no daylight saving
const dayOf = (d: Date) => Math.floor((d.getTime() + BANGKOK_MS) / DAY_MS);

export const NO_STREAK: Streak = { days: 0, today: false, week: [false, false, false, false, false, false, false] };

export async function getStreaks(employeeIds: string[]): Promise<Map<string, Streak>> {
  const out = new Map<string, Streak>();
  if (!employeeIds.length) return out;

  // a year back is plenty: nobody's streak here is longer than the system is old
  const since = new Date(Date.now() - 400 * DAY_MS);
  const [points, chapters] = await Promise.all([
    db.pointLedger.findMany({
      where: {
        employeeId: { in: employeeIds },
        createdAt: { gte: since },
        delta: { gt: 0 },
        OR: [{ refType: null }, { refType: { notIn: SPENDING_REF_TYPES } }],
      },
      select: { employeeId: true, createdAt: true },
    }),
    db.chapterProgress.findMany({
      where: { completedAt: { gte: since }, enrollment: { employeeId: { in: employeeIds } } },
      select: { completedAt: true, enrollment: { select: { employeeId: true } } },
    }),
  ]);

  const days = new Map<string, Set<number>>();
  const mark = (id: string, at: Date) => {
    const set = days.get(id) ?? new Set<number>();
    set.add(dayOf(at));
    days.set(id, set);
  };
  for (const p of points) mark(p.employeeId, p.createdAt);
  for (const c of chapters) mark(c.enrollment.employeeId, c.completedAt);

  const today = dayOf(new Date());
  for (const id of employeeIds) {
    const set = days.get(id);
    if (!set) {
      out.set(id, NO_STREAK);
      continue;
    }
    const doneToday = set.has(today);
    let cursor = doneToday ? today : today - 1;
    let run = 0;
    while (set.has(cursor)) {
      run++;
      cursor--;
    }
    out.set(id, {
      days: run,
      today: doneToday,
      week: Array.from({ length: 7 }, (_, i) => set.has(today - 6 + i)),
    });
  }
  return out;
}
