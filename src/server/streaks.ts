import "server-only";
import { db } from "@/lib/db";
import { EMPTY_STREAK, dateToDay, dayNumber, dayToDate, streakFromDays, type StreakState } from "@/lib/streak";

/**
 * Login streaks for a set of people, from their `LoginDay` rows. The rules
 * (fire / frozen / stone) live in src/lib/streak.ts.
 */

// far enough back for a run of eight years: the milestones never run out
const LOOKBACK_DAYS = 3000;

export async function getStreaks(employeeIds: string[]): Promise<Map<string, StreakState>> {
  const out = new Map<string, StreakState>();
  if (!employeeIds.length) return out;
  const today = dayNumber();
  const rows = await db.loginDay.findMany({
    where: { employeeId: { in: employeeIds }, day: { gte: dayToDate(today - LOOKBACK_DAYS) } },
    select: { employeeId: true, day: true },
  });
  const byPerson = new Map<string, number[]>();
  for (const r of rows) {
    const list = byPerson.get(r.employeeId) ?? [];
    list.push(dateToDay(r.day));
    byPerson.set(r.employeeId, list);
  }
  for (const id of employeeIds) {
    const days = byPerson.get(id);
    out.set(id, days ? streakFromDays(days, today) : EMPTY_STREAK);
  }
  return out;
}

export async function getFedDays(employeeId: string): Promise<number[]> {
  const rows = await db.loginDay.findMany({
    where: { employeeId, day: { gte: dayToDate(dayNumber() - LOOKBACK_DAYS) } },
    select: { day: true },
  });
  return rows.map((r) => dateToDay(r.day));
}
