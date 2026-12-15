"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getViewer } from "@/server/session";
import { getFedDays } from "@/server/streaks";
import { settleBadges, type AwardedBadge } from "@/server/badges";
import {
  STREAK_DAY_POINTS,
  checkInKind,
  dayNumber,
  dayToDate,
  nextMilestone,
  pointMilestones,
  streakFromDays,
  type CheckInResult,
  type StreakPrize,
  type StreakState,
} from "@/lib/streak";

export type FedFire = CheckInResult & { prize: StreakPrize | null; badges: AwardedBadge[] };

/**
 * Feed today's fire. Called when the person opens Learning or
 * Achievements (other pages only peek). The first call of the day on any device records the day, pays the
 * day's point and any milestone it reached, and gets back what happened —
 * continued, part of the ice melted, thawed, turned to stone and restarted, or
 * first ever — so the screen can play it. A repeat call is harmless and
 * returns kind null.
 */
export async function checkInStreak(): Promise<FedFire | null> {
  const viewer = await getViewer();
  if (!viewer?.employeeId || viewer.status !== "ACTIVE") return null;
  const employeeId = viewer.employeeId;

  const today = dayNumber();
  const fed = await getFedDays(employeeId);
  const before = streakFromDays(fed.filter((d) => d !== today), today);

  if (fed.includes(today)) {
    return { kind: null, before, after: streakFromDays(fed, today), prize: null, badges: [] };
  }

  // the day and its point are one write; the primary key makes a second tab
  // racing us fail instead of feeding, or paying, twice
  const inserted = await db
    .$transaction([
      db.loginDay.create({ data: { employeeId, day: dayToDate(today) } }),
      db.pointLedger.create({
        data: {
          employeeId,
          delta: STREAK_DAY_POINTS,
          reason: "Fed the learning fire",
          refType: "StreakDay",
          refId: String(today),
        },
      }),
    ])
    .then(() => true)
    .catch(() => false);
  const after = streakFromDays([...fed, today], today);
  if (!inserted) return { kind: null, before, after, prize: null, badges: [] };

  let prize: StreakPrize = { dayPoints: STREAK_DAY_POINTS, milestones: [], next: null };
  let badges: AwardedBadge[] = [];
  try {
    // a thaw adds its repair days at once, so one day can pass a milestone
    // without landing on it
    const from = before.startDay === after.startDay ? before.days : 0;
    const reached = pointMilestones(after.days).filter((m) => m.day > from && m.day <= after.days);
    if (reached.length) {
      // keyed on the run, so a new fire earns them again but this one never does
      await db.pointLedger.createMany({
        data: reached.map((m) => ({
          employeeId,
          delta: m.points,
          reason: `Learning streak — ${m.day} days`,
          refType: "StreakMilestone",
          refId: `${after.startDay}:${m.day}`,
        })),
        skipDuplicates: true,
      });
    }
    const settled = await settleBadges(employeeId);
    badges = settled.awarded;
    prize = { ...prize, milestones: reached, next: nextMilestone(settled.track, after.days) };
  } catch (err) {
    // the fire is fed and paid for; a reward that failed must not hide that
    console.error("streak reward failed", err);
  }
  revalidatePath("/reward");
  return { kind: checkInKind(before, after), before, after, prize, badges };
}

/** Today's streak without feeding it, for the menu badge on other pages. */
export async function peekStreak(): Promise<StreakState | null> {
  const viewer = await getViewer();
  if (!viewer?.employeeId || viewer.status !== "ACTIVE") return null;
  return streakFromDays(await getFedDays(viewer.employeeId), dayNumber());
}
