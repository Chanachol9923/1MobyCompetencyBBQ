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

/**
 * A chapter is watched or read. "PDF" is a document: an uploaded PDF, or text
 * written here. There used to be a third kind, an article; the rows that still
 * say so in the database are read as documents (`chapterKind`).
 */
export type ChapterKind = "VIDEO" | "PDF";

export const CHAPTER_KINDS: ChapterKind[] = ["VIDEO", "PDF"];

export const chapterKind = (stored: ChapterKind | "ARTICLE"): ChapterKind => (stored === "VIDEO" ? "VIDEO" : "PDF");

export const CHAPTER_KIND_LABEL: Record<ChapterKind, { en: string; th: string }> = {
  VIDEO: { en: "Video", th: "วิดีโอ" },
  PDF: { en: "Document", th: "เอกสาร" },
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

/** Reasons written on the point ledger, so an award can be recognised again. */
export const POINT_REASON = {
  chapter: "Completed a course chapter",
  preTest: "Took a course pre-test",
  postTest: "Passed a course post-test",
  path: "Completed a learning path",
  chest: "Opened a chest on a training journey",
  planChest: "Opened a chest in the development plan",
  planKeep: "Cleared a stronghold in the development plan",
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
  /** the journey and the course the chest stands after: `chestRef` */
  chest: "PathChest",
  planChest: "PlanChest",
  planKeep: "PlanKeep",
  document: "Document",
  idpGoal: "IdpGoal",
} as const;

/** What an administrator may upload, and how big. */
export const MEDIA_LIMITS = {
  video: { types: ["video/mp4", "video/webm", "video/quicktime"], maxMB: 200 },
  pdf: { types: ["application/pdf"], maxMB: 50 },
  image: { types: ["image/jpeg", "image/png", "image/webp"], maxMB: 5 },
  /** something to take away from a chapter; the types are in FILE_TYPES */
  file: { types: [] as readonly string[], maxMB: 50 },
  /** a short is a short: anything longer belongs in a course chapter */
  shortMaxSeconds: 180,
} as const;

export type MediaKind = keyof Pick<typeof MEDIA_LIMITS, "video" | "pdf" | "image" | "file">;

/* --------------------------------------------------- files to take away */

/** A file a learner can take away from a chapter. */
export type LessonFile = {
  name: string;
  url: string;
  bytes: number;
  /** a further part of the lesson (a video or a PDF) after the chapter's own, not only a file to take away */
  inLesson?: boolean;
};

export const MAX_CHAPTER_FILES = 20;

/**
 * What may be given away with a chapter, by the end of its name: a computer
 * without Office reports no type at all for a .docx. PowerPoint is left out on
 * purpose: slides are PDFs, which learners can open and write on.
 */
export const FILE_TYPES: Record<string, { mime: string; label: string; tone: string }> = {
  pdf: { mime: "application/pdf", label: "PDF", tone: "#d93025" },
  doc: { mime: "application/msword", label: "DOC", tone: "#1a5dc8" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", label: "DOC", tone: "#1a5dc8" },
  xls: { mime: "application/vnd.ms-excel", label: "XLS", tone: "#137a43" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", label: "XLS", tone: "#137a43" },
  csv: { mime: "text/csv", label: "CSV", tone: "#137a43" },
  txt: { mime: "text/plain", label: "TXT", tone: "#566072" },
  png: { mime: "image/png", label: "IMG", tone: "#7a3fb5" },
  jpg: { mime: "image/jpeg", label: "IMG", tone: "#7a3fb5" },
  jpeg: { mime: "image/jpeg", label: "IMG", tone: "#7a3fb5" },
  zip: { mime: "application/zip", label: "ZIP", tone: "#566072" },
};

/** The kind a name ends in, or null when it is not one that can be given away. */
export const fileType = (name: string) => FILE_TYPES[name.split(".").pop()?.toLowerCase() ?? ""] ?? null;

/* ----------------------------------------------------------- default cover */

/** Courses seeded before covers existed still render a gradient. */
export const FALLBACK_COVER = "from-[#006bff] to-[#0b1b3f]";

/** A course cover is a gradient (two class names) or the address of a picture. */
export const isPicture = (cover: string | null | undefined): cover is string =>
  Boolean(cover?.startsWith("https://"));

/** The gradient, for `bg-gradient-to-*`; a picture leaves the house one behind it. */
export const coverClass = (cover: string | null | undefined) =>
  !cover || isPicture(cover) ? FALLBACK_COVER : cover;

/** The picture, when there is one, for the places large enough to show it. */
export const coverPicture = (cover: string | null | undefined) =>
  isPicture(cover)
    ? { backgroundImage: `url(${JSON.stringify(cover)})`, backgroundSize: "cover", backgroundPosition: "center" }
    : undefined;
