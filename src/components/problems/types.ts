/**
 * Shapes exchanged between the problem-report screens and `src/server/problems.ts`,
 * kept here because a "use server" module may only export async functions.
 */

export type ProblemCategoryValue = "BUG" | "DATA" | "ACCESS" | "SUGGESTION" | "OTHER";
export type ProblemStatusValue = "OPEN" | "IN_PROGRESS" | "FIXED";

export const PROBLEM_CATEGORIES: ProblemCategoryValue[] = ["BUG", "DATA", "ACCESS", "SUGGESTION", "OTHER"];

export const CATEGORY_LABEL: Record<ProblemCategoryValue, { en: string; th: string; hintEn: string; hintTh: string }> = {
  BUG: {
    en: "Something is broken",
    th: "มีบางอย่างใช้ไม่ได้",
    hintEn: "An error, a button that does nothing, a page that won't load",
    hintTh: "ขึ้นข้อผิดพลาด กดปุ่มไม่ได้ หรือหน้าโหลดไม่ขึ้น",
  },
  DATA: {
    en: "Information is wrong",
    th: "ข้อมูลไม่ถูกต้อง",
    hintEn: "A score, a name, points or a course that isn't right",
    hintTh: "เช่น ผลประเมิน ชื่อ คะแนนสะสม หรือคอร์สผิด",
  },
  ACCESS: {
    en: "I can't get to something",
    th: "เข้าบางหน้าไม่ได้",
    hintEn: "A page or feature you should be able to use",
    hintTh: "หน้าหรือปุ่มที่คุณควรใช้ได้แต่ใช้ไม่ได้",
  },
  SUGGESTION: {
    en: "Suggestion",
    th: "ข้อเสนอแนะ",
    hintEn: "Something that would make the system better",
    hintTh: "อยากให้ระบบดีขึ้นตรงไหน",
  },
  OTHER: { en: "Other", th: "อื่น ๆ", hintEn: "Anything else", hintTh: "เรื่องอื่น ๆ" },
};

export const STATUS_LABEL: Record<ProblemStatusValue, { en: string; th: string }> = {
  OPEN: { en: "Unclaimed", th: "ยังไม่มีคนรับเรื่อง" },
  IN_PROGRESS: { en: "In progress", th: "กำลังดำเนินการ" },
  FIXED: { en: "Fixed", th: "แก้ไขแล้ว" },
};

/** at most this many screenshots on a report, and evidence images on a fix */
export const MAX_IMAGES = 4;

export type ProblemPerson = { userId: string; name: string; email: string };

export type ProblemClaimRow = ProblemPerson & {
  /** ISO timestamp */
  claimedAt: string;
};

export type ProblemRow = {
  id: string;
  number: number;
  category: ProblemCategoryValue;
  title: string;
  description: string;
  pageUrl: string | null;
  userAgent: string | null;
  attachments: string[];
  status: ProblemStatusValue;
  reporter: ProblemPerson;
  claims: ProblemClaimRow[];
  resolutionNote: string | null;
  resolutionImages: string[];
  resolvedBy: ProblemPerson | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ProblemsAdminData = {
  problems: ProblemRow[];
  counts: Record<ProblemStatusValue, number>;
  /** the signed-in admin, so the screen knows which claims are theirs */
  me: string;
};

/** A report as the person who sent it sees it. */
export type MyProblemRow = Omit<ProblemRow, "claims" | "reporter" | "userAgent"> & {
  /** who is on it, by name only */
  handlers: string[];
};

export type ProblemResult =
  | { ok: true; message: { en: string; th: string }; number?: number }
  | { ok: false; error: { en: string; th: string } };
