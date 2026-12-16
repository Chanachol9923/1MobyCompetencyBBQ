import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { EarnPointsData } from "@/components/reward/EarnPoints";
import { DEFAULT_POINT_RULES, POINT_RULE_KEYS, type PointRules } from "@/lib/point-rules";

/** What everything pays right now. Every award and every screen reads it here. */
export const getPointRules = cache(async (): Promise<PointRules> => {
  const rows = await db.pointRule.findMany({ select: { key: true, points: true } });
  const set = new Map(rows.map((r) => [r.key, r.points]));
  const rules = { ...DEFAULT_POINT_RULES };
  for (const key of POINT_RULE_KEYS) rules[key] = set.get(key) ?? rules[key];
  return rules;
});

const range = (points: number[]) => {
  const paying = points.filter((p) => p > 0);
  return paying.length ? { min: Math.min(...paying), max: Math.max(...paying) } : { min: 0, max: 0 };
};

/** What badges pay today; the self assessment is paid through its own badge. */
export async function getBadgePoints() {
  const badges = await db.badge.findMany({
    where: { active: true, points: { gt: 0 } },
    select: { points: true, source: true },
  });
  return {
    ...range(badges.map((b) => b.points)),
    selfAssessment: Math.max(0, ...badges.filter((b) => b.source === "assessments").map((b) => b.points)),
  };
}

/** Everything the "how to earn points" list shows. */
export async function getEarnPoints(): Promise<EarnPointsData> {
  const [rules, badges, paths] = await Promise.all([
    getPointRules(),
    getBadgePoints(),
    db.learningPath.findMany({ where: { status: "PUBLISHED" }, select: { projectPoints: true } }),
  ]);
  return { rules, badges, paths: range(paths.map((p) => p.projectPoints)) };
}
