"use server";

import { db } from "@/lib/db";
import { getViewer } from "@/server/session";
import { getFedDays } from "@/server/streaks";
import { checkInKind, dayNumber, dayToDate, streakFromDays, type CheckInResult, type StreakState } from "@/lib/streak";

/**
 * Feed today's fire. Called when the person opens the LMS (other pages only
 * peek). The first call of the day on any device records the day and gets
 * back what happened — continued, part of the ice melted, thawed, turned to
 * stone and restarted, or first ever — so the screen can play it. A repeat
 * call is harmless and returns kind null.
 */
export async function checkInStreak(): Promise<CheckInResult | null> {
  const viewer = await getViewer();
  if (!viewer?.employeeId || viewer.status !== "ACTIVE") return null;
  const employeeId = viewer.employeeId;

  const today = dayNumber();
  const fed = await getFedDays(employeeId);
  const before = streakFromDays(fed.filter((d) => d !== today), today);

  if (fed.includes(today)) {
    return { kind: null, before, after: streakFromDays(fed, today) };
  }

  // the primary key makes a second tab racing us fail instead of double-feeding
  const inserted = await db.loginDay
    .create({ data: { employeeId, day: dayToDate(today) } })
    .then(() => true)
    .catch(() => false);
  const after = streakFromDays([...fed, today], today);
  return { kind: inserted ? checkInKind(before, after) : null, before, after };
}

/** Today's streak without feeding it, for the menu badge on other pages. */
export async function peekStreak(): Promise<StreakState | null> {
  const viewer = await getViewer();
  if (!viewer?.employeeId || viewer.status !== "ACTIVE") return null;
  return streakFromDays(await getFedDays(viewer.employeeId), dayNumber());
}
