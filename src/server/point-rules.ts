import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { EarnPointsData } from "@/components/reward/EarnPoints";
import {
  DEFAULT_POINT_RULES,
  POINT_RULE_KEYS,
  POINT_SWITCHES,
  type PointRules,
  type PointSwitches,
} from "@/lib/point-rules";

/** The amounts as set and what is switched on: for the administrator's screen. */
export const getPointSettings = cache(
  async (): Promise<{ amounts: PointRules; on: PointSwitches }> => {
    const rows = await db.pointRule.findMany({ select: { key: true, points: true, active: true } });
    const set = new Map(rows.map((r) => [r.key, r]));
    const amounts = { ...DEFAULT_POINT_RULES };
    for (const key of POINT_RULE_KEYS) amounts[key] = set.get(key)?.points ?? amounts[key];
    const on = Object.fromEntries(
      POINT_SWITCHES.map((key) => [key, set.get(key)?.active ?? true]),
    ) as PointSwitches;
    return { amounts, on };
  },
);

/**
 * What everything pays right now; something switched off pays 0. Every award
 * and every staff screen reads it here, so the two can never disagree.
 */
export const getPointRules = cache(async (): Promise<PointRules> => {
  const { amounts, on } = await getPointSettings();
  const rules = { ...amounts };
  for (const key of POINT_RULE_KEYS) if (!on[key]) rules[key] = 0;
  return rules;
});

type PaidBadge = { source: string; points: number };

/** What getting a badge pays right now. The self assessment pays through its own. */
export async function getBadgePay(): Promise<(badge: PaidBadge) => number> {
  const { on } = await getPointSettings();
  return (b) => ((b.source === "assessments" ? on.selfAssessment : on.badge) ? b.points : 0);
}

/** What finishing a journey's project pays right now. */
export const projectPay = (path: { projectPoints: number; projectPointsOn: boolean }) =>
  path.projectPointsOn ? path.projectPoints : 0;

const range = (points: number[]) => {
  const paying = points.filter((p) => p > 0);
  return paying.length ? { min: Math.min(...paying), max: Math.max(...paying) } : { min: 0, max: 0 };
};

/** What badges hold, whether or not they are switched on to pay it. */
export async function getBadgePoints() {
  const badges = await db.badge.findMany({
    where: { active: true, points: { gt: 0 } },
    select: { points: true, source: true },
  });
  const self = badges.filter((b) => b.source === "assessments");
  return {
    ...range(badges.filter((b) => b.source !== "assessments").map((b) => b.points)),
    selfAssessment: Math.max(0, ...self.map((b) => b.points)),
  };
}

/** What the chests on the journeys learners can see hold. */
export async function getChestPoints() {
  const chests = await db.learningPathStep.findMany({
    where: { chestPoints: { gt: 0 }, path: { status: "PUBLISHED" } },
    select: { chestPoints: true },
  });
  return range(chests.map((c) => c.chestPoints));
}

/** Everything the "how to earn points" list shows. */
export async function getEarnPoints(): Promise<EarnPointsData> {
  const [rules, { on }, badges, paths, chests] = await Promise.all([
    getPointRules(),
    getPointSettings(),
    getBadgePoints(),
    db.learningPath.findMany({
      where: { status: "PUBLISHED" },
      select: { projectPoints: true, projectPointsOn: true },
    }),
    getChestPoints(),
  ]);
  return {
    rules,
    badges: {
      ...(on.badge ? { min: badges.min, max: badges.max } : range([])),
      selfAssessment: on.selfAssessment ? badges.selfAssessment : 0,
    },
    paths: range(paths.map(projectPay)),
    chests,
  };
}
