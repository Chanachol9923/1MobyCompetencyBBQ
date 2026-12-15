/**
 * The vocabulary the LMS shares between the server and the browser.
 *
 * `src/server/learning.ts` is `server-only`, so a client component can import
 * its *types* but never its values. Anything both halves need at runtime — the
 * content-type labels, the pass mark, the points a flow awards — lives here
 * instead, in a module with no server imports and no `"use client"`.
 *
 * The enum spellings are Prisma's, not the old demo store's: a chapter kind is
 * `VIDEO`, not `"video"`, so nothing has to translate casing on the way out of
 * a query.
 */

export type Lang = "en" | "th";

/** English is the fallback whenever a Thai column is empty. */
export function pick(lang: Lang, en: string, th?: string | null): string {
  return lang === "th" && th ? th : en;
}

/** Same rule for a column that may be missing in both languages. */
export function pickMaybe(
  lang: Lang,
  en: string | null,
  th?: string | null,
): string | null {
  if (lang === "th" && th) return th;
  return en;
}

/* ------------------------------------------------------------ content type */

export type ChapterKind = "VIDEO" | "PDF" | "ARTICLE";

export const CHAPTER_KINDS: ChapterKind[] = ["VIDEO", "PDF", "ARTICLE"];

export const CHAPTER_KIND_LABEL: Record<ChapterKind, { en: string; th: string }> = {
  VIDEO: { en: "Video", th: "วิดีโอ" },
  PDF: { en: "PDF", th: "เอกสาร PDF" },
  ARTICLE: { en: "Article", th: "บทความ" },
};

/* ---------------------------------------------------------------- category */

export type CourseCategory = "CORE" | "FUNCTIONAL" | "MANAGERIAL";

export const COURSE_CATEGORIES: CourseCategory[] = [
  "CORE",
  "FUNCTIONAL",
  "MANAGERIAL",
];

/** Reuses the shared dictionary rather than a second copy of the wording. */
export const categoryDictKey = (c: CourseCategory) =>
  `group.${c.toLowerCase()}` as const;

/* ------------------------------------------------------------------ rules */

/** Pass mark for the post-test, in percent. */
export const PASS_MARK = 70;

/**
 * Points the LMS flows award, written to the ledger once each. A course of
 * three chapters is worth 55: the chapters, the pre-test and the post-test.
 * Shorts earn nothing — they are for browsing, not for scrolling after points.
 */
export const LMS_POINTS = {
  /** finishing one chapter of a course */
  chapter: 10,
  /** taking the pre-test, whatever the score */
  preTest: 5,
  /** passing the post-test, awarded with the certificate */
  postTest: 20,
  /** reading a document to the last page */
  document: 10,
  /** a development goal in the IDP reaching 100%, once per goal */
  idpGoal: 20,
} as const;

/** Reasons written on the point ledger, so an award can be recognised again. */
export const POINT_REASON = {
  chapter: "Completed a course chapter",
  preTest: "Took a course pre-test",
  postTest: "Passed a course post-test",
  path: "Completed a learning path",
  document: "Read a document",
  idpGoal: "Completed a development goal",
} as const;

/**
 * `refType` values on the ledger, which is how a double award is prevented.
 *
 * The convention is the model the award came from — `/assessment` writes
 * `refType: "Assessment"` against the assessment id (until its badge took over
 * paying), so finishing a chapter writes `"Chapter"` against the chapter id. The
 * two tests share a course id, so each has a type of its own.
 */
export const POINT_REF = {
  chapter: "Chapter",
  preTest: "PreTest",
  postTest: "CourseCertificate",
  path: "LearningPath",
  document: "Document",
  idpGoal: "IdpGoal",
} as const;

/** What an administrator may upload, and how big. */
export const MEDIA_LIMITS = {
  video: { types: ["video/mp4", "video/webm", "video/quicktime"], maxMB: 200 },
  pdf: { types: ["application/pdf"], maxMB: 50 },
  image: { types: ["image/jpeg", "image/png", "image/webp"], maxMB: 5 },
  /** a short is a short: anything longer belongs in a course chapter */
  shortMaxSeconds: 180,
} as const;

export type MediaKind = keyof Pick<typeof MEDIA_LIMITS, "video" | "pdf" | "image">;

/* ----------------------------------------------------------- default cover */

/** Courses seeded before covers existed still render a gradient. */
export const FALLBACK_COVER = "from-[#006bff] to-[#0b1b3f]";
