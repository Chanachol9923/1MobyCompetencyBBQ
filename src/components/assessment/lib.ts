/**
 * The client-side half of the 180° assessment.
 *
 * The data lives in Postgres and `src/server/assessment.ts` reads it; this
 * module carries only what a browser bundle needs — the shapes it receives, how
 * the steps are derived from them, and the overall score the wizard has
 * to recompute on every click without a round trip.
 *
 * Everything here is pure. Nothing reads a database, a store or a session, so
 * the hub (a server component) and the wizard (a client one) can share it and
 * cannot disagree about what a step, a total or a status is.
 */

import type {
  AssessmentStatus,
  CompetencyGroup,
  CompetencyQuestion,
  CycleSummary,
  LevelDetail,
  Mode,
} from "@/server/assessment";

// `import type` is erased at compile time, so naming a server-only module
// costs the client bundle nothing.
export type {
  AssessmentStatus,
  CompetencyGroup,
  CompetencyQuestion,
  CycleSummary,
  LevelDetail,
  Mode,
};

/* -------------------------------------------------------------------- mode */

export const MODES: Mode[] = ["self", "supervisor"];

export const isMode = (value: string): value is Mode =>
  value === "self" || value === "supervisor";

/** DICT key for the mode name. */
export const MODE_KEY: Record<Mode, string> = {
  self: "mode.self",
  supervisor: "mode.supervisor",
};

/* ------------------------------------------------------------------ groups */

export const GROUP_ORDER: CompetencyGroup[] = [
  "CORE",
  "FUNCTIONAL",
  "MANAGERIAL",
];

/** Reuses the shared vocabulary rather than a second copy of the wording. */
export const groupDictKey = (group: CompetencyGroup) =>
  `group.${group.toLowerCase()}`;

/* ------------------------------------------------------------------- steps */

export type StepKey = CompetencyGroup | "complete";

export function stepDictKey(step: StepKey): string {
  if (step === "complete") return "label.complete";
  return groupDictKey(step);
}

/**
 * Steps come from the *target's* career role, through the competencies the
 * server already filtered to the ones that role is assessed on. An Executive
 * has no Managerial step at all, because none of the managerial competencies
 * carry an expected level for that role.
 */
export function stepsFor(competencies: { group: CompetencyGroup }[]): StepKey[] {
  const groups = GROUP_ORDER.filter((g) =>
    competencies.some((c) => c.group === g),
  );
  return [...groups, "complete"];
}

/* ------------------------------------------------------------------ levels */

const EXAMPLE_MARK = "ตัวอย่าง:";

/**
 * The Thai behaviour text is a bullet list followed by a `ตัวอย่าง:` worked
 * example. Split the two so the example can sit behind its own disclosure.
 */
export function parseBehavior(raw: string | null): {
  bullets: string[];
  example: string;
} {
  const text = (raw ?? "").replace(/\\n/g, "\n").replace(/\r/g, "").trim();
  const at = text.indexOf(EXAMPLE_MARK);
  const head = at >= 0 ? text.slice(0, at) : text;
  const example = at >= 0 ? text.slice(at + EXAMPLE_MARK.length).trim() : "";
  const bullets = head
    .split("\n")
    .map((line) => line.replace(/^[-•\s]+/, "").trim())
    .filter(Boolean);
  return { bullets, example };
}

/**
 * The workbook has no English per-level copy — `CompetencyLevel.descEn` is null
 * for every row. These are faithful renderings of the Thai scale so an English
 * reader sees the same four steps rather than four blanks.
 */
export const LEVEL_DESC_EN: Record<number, string> = {
  4: "Far exceeds expectations and can serve as a role model.",
  3: "Consistently meets the defined standard.",
  2: "Falls below the standard in some areas and needs development.",
  1: "Performs far below the standard and needs urgent improvement.",
};

/* ------------------------------------------------------------------ scores */

const mean = (xs: number[]) =>
  xs.length ? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2)) : null;

export type GroupSummary = {
  group: CompetencyGroup;
  /** competencies of this group the career role is assessed on */
  count: number;
  /** means over the ones rated so far; null until one is */
  score: number | null;
  expected: number | null;
};

export type ScoreSummary = {
  groups: GroupSummary[];
  count: number;
  rated: number;
  sum: number;
  /** 1–4 */
  total: number | null;
  expected: number | null;
  gap: number | null;
};

/**
 * Overall score = the plain average of every competency rated, out of 4. Each
 * one counts the same — the same figure the dashboard, the team profile and the
 * admin staff table show.
 *
 * The expected level is averaged over the same competencies, so a half-finished
 * assessment is compared like with like.
 */
export function summarizeScores(
  competencies: { id: string; group: CompetencyGroup; expected: number }[],
  scores: Record<string, number | undefined>,
): ScoreSummary {
  const ratedIn = (list: typeof competencies) => list.filter((c) => Boolean(scores[c.id]));
  const scoreOf = (list: typeof competencies) => mean(list.map((c) => scores[c.id]!));
  const expectedOf = (list: typeof competencies) => mean(list.map((c) => c.expected));

  const rated = ratedIn(competencies);
  const total = scoreOf(rated);
  const expected = expectedOf(rated);

  return {
    groups: GROUP_ORDER.flatMap((group) => {
      const all = competencies.filter((c) => c.group === group);
      if (!all.length) return [];
      const done = ratedIn(all);
      return [{ group, count: all.length, score: scoreOf(done), expected: expectedOf(done) }];
    }),
    count: competencies.length,
    rated: rated.length,
    sum: rated.reduce((a, c) => a + scores[c.id]!, 0),
    total,
    expected,
    gap: total === null || expected === null ? null : Number((total - expected).toFixed(2)),
  };
}

/* ---------------------------------------------------------------- progress */

export const STATUS_DICT_KEY: Record<AssessmentStatus, string> = {
  "not-started": "status.notStarted",
  "in-progress": "status.inProgress",
  submitted: "status.submitted",
};

export function percentOf(answered: number, required: number): number {
  return required ? Math.round((answered / required) * 100) : 0;
}

/* ----------------------------------------------------------------- routing */

export const runHref = (mode: Mode, targetId: string) =>
  `/assessment/${mode}/${targetId}`;

/* ------------------------------------------------------------------ format */

export function formatDateTime(iso: string, lang: "en" | "th") {
  try {
    return new Date(iso).toLocaleString(lang === "th" ? "th-TH" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function formatDate(iso: string, lang: "en" | "th") {
  try {
    return new Date(iso).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", {
      dateStyle: "medium",
    });
  } catch {
    return iso;
  }
}

export function signed(n: number) {
  return n > 0 ? `+${n}` : `${n}`;
}

/** English is the fallback whenever a Thai column is empty. */
export function pick(lang: "en" | "th", en: string, th?: string | null) {
  return lang === "th" && th ? th : en;
}
