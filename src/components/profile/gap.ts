/**
 * The client-side half of the gap engine.
 *
 * The maths itself lives on the server in `src/server/competency.ts` — this
 * module carries only what a browser bundle needs: the row shapes it receives,
 * the wording of a verdict, and the formatting helpers the charts share.
 * Nothing here reads a database or a store; everything arrives as props.
 *
 * The two client rules from the requirement pack still hold, because the server
 * already applied them before the rows got here:
 *   1. a competency the career role has no expected level for is absent — it is
 *      never a zero and never a radar spoke;
 *   2. gap = supervisor score − expected level.
 */

import type { GapRow as ServerGapRow, GapVerdict } from "@/server/competency";
import { BIOMES } from "@/components/idp/biomes";

// `import type` is erased at compile time, so importing the shape of a
// server-only module costs the client bundle nothing.
export type { GapVerdict };

/** A server gap row plus the Thai competency name, picked by `lang`. */
export type GapRow = ServerGapRow & { nameTh: string | null };

/* ---------------------------------------------------------------- groups */

export type CompetencyGroup = "CORE" | "FUNCTIONAL" | "MANAGERIAL";

/** A category's colour, the same as its island on the IDP (owner, 2026-12-19: one colour per category across the site). */
export const groupColor = (g: CompetencyGroup): string => BIOMES[g].main;

export const COMPETENCY_GROUPS: CompetencyGroup[] = [
  "CORE",
  "FUNCTIONAL",
  "MANAGERIAL",
];

/** Reuses the shared dictionary rather than a second copy of the wording. */
export const groupDictKey = (g: CompetencyGroup) =>
  `group.${g.toLowerCase()}` as const;

/* --------------------------------------------------------------- verdicts */

/** Mirrors `VERDICT_LABEL` in `src/server/competency.ts`, which a client bundle
 *  cannot import because that module is server-only. */
export const VERDICT_LABEL: Record<GapVerdict, { en: string; th: string }> = {
  strength: { en: "Strength", th: "จุดแข็ง" },
  standard: { en: "Competency Fit", th: "ตรงตามมาตรฐาน" },
  development: { en: "Development", th: "ควรพัฒนา" },
  critical: { en: "Critical", th: "ต้องพัฒนาเร่งด่วน" },
};

export const VERDICT_ORDER: GapVerdict[] = [
  "strength",
  "standard",
  "development",
  "critical",
];

export function verdictFor(gap: number): GapVerdict {
  if (gap > 0) return "strength";
  if (gap === 0) return "standard";
  // scores are whole numbers, so one level short is the first step below the standard
  if (gap >= -1) return "development";
  return "critical";
}

export type VerdictCounts = Record<GapVerdict, number>;

export function verdictCounts(rows: { verdict: GapVerdict }[]): VerdictCounts {
  const counts: VerdictCounts = {
    strength: 0,
    standard: 0,
    development: 0,
    critical: 0,
  };
  rows.forEach((r) => (counts[r.verdict] += 1));
  return counts;
}

/* ----------------------------------------------------------------- tallies */

export type GroupTally = {
  group: CompetencyGroup;
  /** competencies assessed in the group */
  total: number;
  /** of those, how many have a score */
  scored: number;
  /** of those, how many are at or above their expected level */
  met: number;
};

/**
 * How a set of results is summed up. A score belongs to one competency and is
 * never averaged or added to another; the only thing counted is how many
 * competencies are on target, group by group.
 */
export function tallyByGroup(
  rows: { group: CompetencyGroup; expected: number; score: number | null }[],
): GroupTally[] {
  return COMPETENCY_GROUPS.flatMap((group) => {
    const own = rows.filter((r) => r.group === group);
    if (!own.length) return [];
    return [
      {
        group,
        total: own.length,
        scored: own.filter((r) => r.score !== null).length,
        met: own.filter((r) => r.score !== null && r.score >= r.expected).length,
      },
    ];
  });
}

/* -------------------------------------------------------------- language */

export type Lang = "en" | "th";

/** English is the fallback whenever a Thai column is empty. */
export function pick(lang: Lang, en: string, th?: string | null) {
  return lang === "th" && th ? th : en;
}

export function nameOf(
  row: { nameEn: string; nameTh?: string | null },
  lang: Lang,
) {
  return pick(lang, row.nameEn, row.nameTh);
}

export function definitionOf(
  row: { definitionEn?: string | null; definitionTh?: string | null },
  lang: Lang,
) {
  return (
    (lang === "th" ? row.definitionTh : row.definitionEn) ??
    row.definitionEn ??
    undefined
  );
}

/* ------------------------------------------------------------ formatting */

/** "+1" / "0" / "-2" — signed. Scores are whole levels, so a gap is too. */
export const formatGap = (gap: number) => (gap > 0 ? `+${gap}` : String(gap));

/** Radar spokes — expectation against the official score. */
export function toRadarData(rows: GapRow[], lang: Lang) {
  return rows.map((r) => ({
    skill: nameOf(r, lang),
    expectation: r.expected,
    actual: r.score ?? 0,
  }));
}

/* ------------------------------------------------------- aggregate shape */

/**
 * One competency over a scope of people, as counts of people. The server builds
 * these with a single aggregate query — the browser only sorts and renders.
 */
export type AggRow = {
  competencyId: string;
  nameEn: string;
  nameTh: string | null;
  group: CompetencyGroup;
  /** how many people scored 1, 2, 3 and 4 */
  levels: [number, number, number, number];
  /** the expected level depends on the career role, so a scope can span a range */
  expectedMin: number;
  expectedMax: number;
  /** how many people in scope are assessed on it, and how many have a score */
  assessedCount: number;
  scoredCount: number;
  /** people below, at and above their own expected level */
  belowCount: number;
  metCount: number;
  aboveCount: number;
  /** the score and self score, only when the scope is a single person */
  score: number | null;
  self: number | null;
  /** the highest scorer in scope, for the "who is good at what" read */
  topName: string | null;
  topScore: number | null;
};

/** One person rolled up over the same scope. */
export type ScopePerson = {
  employeeId: string;
  name: string;
  position: string | null;
  jobRole: string;
  department: string | null;
  /** competencies below their expected level */
  belowCount: number;
  worstNameEn: string | null;
  worstNameTh: string | null;
  worstGap: number | null;
};
