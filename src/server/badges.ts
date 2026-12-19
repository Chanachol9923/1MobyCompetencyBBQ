import "server-only";
import { db } from "@/lib/db";
import type { PinnedBadge } from "@/components/profile/BadgeMedal";
import type { BadgeCard, BadgeSourceValue, LiveCounters } from "@/app/(app)/badges/types";
import { dateToDay, dayNumber, pointMilestones, streakFromDays, type Milestone, type StreakState } from "@/lib/streak";
import { getActiveCycle } from "@/server/competency";
import { getFedDays } from "@/server/streaks";
import { measure } from "@/server/badge-facts";
import { progressOf, readRule, ruleOf } from "@/lib/badge-rule";
import { getBadgePay, getPointRules } from "@/server/point-rules";
import type { PointRules } from "@/lib/point-rules";

/**
 * Badges: what each one asks for, how far a person is, and handing one over.
 *
 * A badge is either granted by an administrator (`manual`) or measured: its
 * `source` names a counter and it is earned when the counter reaches `target`.
 * A `perCycle` badge counts only what happened in the current assessment cycle
 * and can be earned again in the next one; any other is earned once, for good.
 *
 * Getting a badge always goes through `awardBadge`, which writes the badge and
 * its points together, so a badge can never be shown without having been paid.
 */

export type AwardedBadge = PinnedBadge & { points: number };

const BADGE_SOURCES: BadgeSourceValue[] = [
  "courses",
  "certificates",
  "assessments",
  "paths",
  "streak",
  "manual",
];

const asSource = (value: string): BadgeSourceValue =>
  (BADGE_SOURCES as string[]).includes(value) ? (value as BadgeSourceValue) : "manual";

type Cycle = { id: string; key: string; startsAt: Date } | null;

/** Which of a person's copies of a badge counts as holding it now. */
export function holdsNow(
  badge: { perCycle: boolean },
  rows: { cycleKey: string; earnedAt: Date }[],
  cycle: Cycle,
) {
  if (!badge.perCycle) return rows[0] ?? null;
  if (!cycle) return null;
  return (
    rows.find((r) => r.cycleKey === cycle.key) ??
    // earned this cycle, before an administrator made the badge a recurring one
    rows.find((r) => r.cycleKey === "" && r.earnedAt >= cycle.startsAt) ??
    null
  );
}

/** Give a badge and its points, once. Null when the person already has it. */
export async function awardBadge(
  employeeId: string,
  badge: AwardedBadge & { id: string },
  cycleKey: string,
): Promise<AwardedBadge | null> {
  return db.$transaction(async (tx) => {
    // the primary key decides a race; only the request that wrote the row pays
    const made = await tx.employeeBadge.createMany({
      data: [{ employeeId, badgeId: badge.id, cycleKey }],
      skipDuplicates: true,
    });
    if (made.count === 0) return null;
    if (badge.points > 0) {
      await tx.pointLedger.create({
        data: {
          employeeId,
          delta: badge.points,
          reason: `Badge — ${badge.nameEn}`,
          refType: "badge",
          refId: badge.id,
        },
      });
    }
    const nameTh = badge.nameTh ?? badge.nameEn;
    await tx.notification.create({
      data: {
        employeeId,
        kind: "REWARD",
        channel: "IN_APP",
        titleEn: `You earned a badge — ${badge.nameEn}`,
        titleTh: `คุณได้รับเหรียญตรา — ${nameTh}`,
        bodyEn: `${badge.points ? `+${badge.points} points. ` : ""}You can pin it beside your name on the Achievements page.`,
        bodyTh: `${badge.points ? `+${badge.points} คะแนน ` : ""}นำไปแปะข้างชื่อได้ที่หน้าความสำเร็จ`,
        // the key is how the bell knows which medal to draw
        href: `/badges?badge=${encodeURIComponent(badge.key)}#badges`,
      },
    });
    return {
      key: badge.key,
      nameEn: badge.nameEn,
      nameTh: badge.nameTh,
      tone: badge.tone,
      points: badge.points,
    };
  });
}

/** Everything the measured badges count, over all time or since a moment. */
async function countersFor(employeeId: string, cycle: Cycle) {
  const since = cycle?.startsAt;
  const selfDone = { subjectId: employeeId, mode: "SELF" as const, submittedAt: { not: null } };
  const [
    courses,
    coursesNow,
    certificates,
    certificatesNow,
    assessments,
    assessmentsNow,
    paths,
    pathsNow,
    fed,
  ] = await Promise.all([
    db.enrollment.count({ where: { employeeId, completedAt: { not: null } } }),
    since ? db.enrollment.count({ where: { employeeId, completedAt: { gte: since } } }) : 0,
    db.certificate.count({ where: { employeeId } }),
    since ? db.certificate.count({ where: { employeeId, issuedAt: { gte: since } } }) : 0,
    // the person's own self assessments — a review they wrote about someone
    // else is not one
    db.assessment.count({ where: selfDone }),
    cycle ? db.assessment.count({ where: { ...selfDone, cycleId: cycle.id } }) : 0,
    db.pathCompletion.count({ where: { employeeId } }),
    since ? db.pathCompletion.count({ where: { employeeId, completedAt: { gte: since } } }) : 0,
    getFedDays(employeeId),
  ]);
  const streak = streakFromDays(fed, dayNumber());
  // days of the run that fall inside this cycle
  const daysNow = since ? Math.max(0, Math.min(streak.days, dayNumber() - dateToDay(since) + 1)) : 0;
  return {
    streak,
    ever: { courses, certificates, assessments, paths, streak: streak.days },
    now: {
      courses: coursesNow,
      certificates: certificatesNow,
      assessments: assessmentsNow,
      paths: pathsNow,
      streak: daysNow,
    },
  };
}

/**
 * Hand over every measured badge this person has reached and does not hold,
 * then say how they stand on all of them.
 *
 * Called after anything that moves a counter, and when the Achievements page or the dashboard opens,
 * which catches up on a badge an administrator has only just added.
 */
export async function settleBadges(employeeId: string): Promise<{
  badges: BadgeCard[];
  counters: LiveCounters;
  streak: StreakState;
  track: Milestone[];
  awarded: AwardedBadge[];
}> {
  const [cycle, pay] = await Promise.all([getActiveCycle(), getBadgePay()]);
  const [badges, held, counts, pathsAvailable] = await Promise.all([
    db.badge.findMany({
      where: { active: true },
      orderBy: [{ points: "desc" }, { nameEn: "asc" }],
      select: {
        id: true,
        key: true,
        nameEn: true,
        nameTh: true,
        requirementEn: true,
        requirementTh: true,
        tone: true,
        icon: true,
        design: true,
        points: true,
        source: true,
        target: true,
        rule: true,
        perCycle: true,
      },
    }),
    db.employeeBadge.findMany({
      where: { employeeId },
      orderBy: { earnedAt: "desc" },
      select: { badgeId: true, earnedAt: true, cycleKey: true },
    }),
    countersFor(employeeId, cycle),
    db.learningPath.count({ where: { status: "PUBLISHED" } }),
  ]);

  const awarded: AwardedBadge[] = [];
  const cards: BadgeCard[] = [];
  // a badge that asks for another badge is weighed after the others, so a
  // tier earned just now counts for the next one up
  const asksBadge = (b: (typeof badges)[number]) => ruleOf(b)?.any.some((w) => w.some((c) => c.m === "badge" || c.m === "badgeCount")) ?? false;
  const ordered = [...badges].sort((a, b) => Number(asksBadge(a)) - Number(asksBadge(b)));
  for (const b of ordered) {
    const source = asSource(b.source);
    const rows = held.filter((h) => h.badgeId === b.id);
    const rule = ruleOf(b);
    const win = b.perCycle ? (cycle ? { id: cycle.id, startsAt: cycle.startsAt } : null) : null;
    // an every-cycle badge with no cycle running cannot be earned
    const live = rule && (cycle || !b.perCycle) ? rule : null;
    const values = live
      ? await Promise.all(
          live.any.map((way) =>
            Promise.all(way.map((c) => measure(employeeId, c, win, b.perCycle ? counts.now.streak : counts.ever.streak))),
          ),
        )
      : [];
    const progress = live ? progressOf(live, values) : null;
    const current = progress ? progress.current : null;
    const target = progress ? progress.target : null;
    let mine = holdsNow(b, rows, cycle);
    let times = rows.length;
    // the cycles an every-cycle badge was earned in, newest first
    const cycles = rows.map((r) => r.cycleKey).filter(Boolean);
    if (!mine && progress?.met) {
      const given = await awardBadge(employeeId, { ...b, points: pay(b) }, b.perCycle ? cycle!.key : "");
      if (given) awarded.push(given);
      mine = { cycleKey: b.perCycle ? cycle!.key : "", earnedAt: new Date() };
      times += 1;
      if (b.perCycle) cycles.unshift(cycle!.key);
    }
    cards.push({
      id: b.id,
      key: b.key,
      nameEn: b.nameEn,
      nameTh: b.nameTh,
      requirementEn: b.requirementEn,
      requirementTh: b.requirementTh,
      tone: b.tone,
      icon: b.icon,
      design: b.design,
      // what it pays today, which is what this person would get
      points: pay(b),
      source,
      target,
      perCycle: b.perCycle,
      earned: mine !== null,
      earnedAt: mine?.earnedAt.toISOString() ?? null,
      times,
      cycles: [...new Set(cycles)],
      current,
    });
  }

  // what can be pinned leads, then what is closest to being earned
  const share = (b: BadgeCard) => (b.current !== null && b.target ? b.current / b.target : -1);
  cards.sort(
    (a, b) =>
      Number(b.earned) - Number(a.earned) ||
      Number(b.times > 0) - Number(a.times > 0) ||
      share(b) - share(a) ||
      (a.target ?? 0) - (b.target ?? 0),
  );

  return {
    badges: cards,
    counters: {
      coursesCompleted: counts.ever.courses,
      certificatesEarned: counts.ever.certificates,
      assessmentsSubmitted: counts.ever.assessments,
      pathsFinished: counts.ever.paths,
      pathsAvailable,
    },
    streak: counts.streak,
    track: streakTrack(counts.streak.days, cards, await getPointRules()),
    awarded,
  };
}

/** Whether the person meets a badge's rule right now. */
export async function hasReached(
  employeeId: string,
  badge: { source: string; target: number | null; rule?: unknown; perCycle: boolean },
) {
  const rule = ruleOf(badge);
  const cycle = await getActiveCycle();
  if (!rule || (badge.perCycle && !cycle)) return false;
  const win = badge.perCycle && cycle ? { id: cycle.id, startsAt: cycle.startsAt } : null;
  const counts = await countersFor(employeeId, cycle);
  const streak = badge.perCycle ? counts.now.streak : counts.ever.streak;
  const values = await Promise.all(rule.any.map((way) => Promise.all(way.map((c) => measure(employeeId, c, win, streak)))));
  return progressOf(rule, values).met;
}

/** How many people in active employment would meet a rule today (read only, for the badge editor). */
export async function ruleReachCount(raw: unknown, perCycle: boolean) {
  const rule = readRule(raw);
  const cycle = await getActiveCycle();
  if (!rule || (perCycle && !cycle)) return 0;
  const win = perCycle && cycle ? { id: cycle.id, startsAt: cycle.startsAt } : null;
  const wantsStreak = rule.any.some((w) => w.some((c) => c.m === "streak"));
  const people = await db.employee.findMany({ where: { active: true }, select: { id: true } });
  let n = 0;
  for (const p of people) {
    let streak = 0;
    if (wantsStreak) {
      const counts = await countersFor(p.id, cycle);
      streak = perCycle ? counts.now.streak : counts.ever.streak;
    }
    const values = await Promise.all(rule.any.map((way) => Promise.all(way.map((c) => measure(p.id, c, win, streak)))));
    if (progressOf(rule, values).met) n++;
  }
  return n;
}

/** `settleBadges` for the end of another action, which it must never fail. */
export async function settleBadgesQuietly(employeeId: string): Promise<AwardedBadge[]> {
  try {
    return (await settleBadges(employeeId)).awarded;
  } catch (err) {
    console.error("badge award failed", err);
    return [];
  }
}

/** The point milestones and the streak badges as one line of stops. */
function streakTrack(days: number, cards: BadgeCard[], rules: PointRules): Milestone[] {
  const stops: Milestone[] = pointMilestones(days, rules).map((m) => ({
    ...m,
    badge: null,
    done: days >= m.day,
  }));
  for (const b of cards) {
    if (b.source !== "streak" || b.target === null) continue;
    stops.push({
      // a badge counted per cycle is reached that many days into the cycle,
      // which for a run that began before it is later than day `target`
      day: b.earned ? b.target : days + (b.target - (b.current ?? 0)),
      points: b.earned && days < b.target ? 0 : b.points,
      badge: { key: b.key, nameEn: b.nameEn, nameTh: b.nameTh, tone: b.tone, icon: b.icon, design: b.design },
      done: b.earned,
    });
  }
  return stops.sort((a, b) => a.day - b.day);
}
