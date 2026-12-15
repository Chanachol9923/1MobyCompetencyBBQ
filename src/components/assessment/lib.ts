/**
 * The client-side half of the 180° assessment.
 *
 * The data lives in Postgres and `src/server/assessment.ts` reads it; this
 * module carries only what a browser bundle needs — the shapes it receives, how
 * the steps are derived from them, and the labels and formats the hub and
 * the wizard share.
 *
 * Everything here is pure. Nothing reads a database, a store or a session, so
 * the hub (a server component) and the wizard (a client one) can share it and
 * cannot disagree about what a step or a status is.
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
