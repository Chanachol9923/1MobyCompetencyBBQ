import { chapterFromRow, chapterPayload, isBlankChapter, type ChapterDraft } from "@/components/admin/studio/chapter-draft";
import type { AdminCourseRow, CompetencyGroupValue } from "@/components/admin/content-types";

export const COVERS = [
  "from-[#006bff] to-[#0b1b3f]",
  "from-[#f05123] to-[#faa21b]",
  "from-[#00b916] to-[#0b1b3f]",
  "from-[#006bff] to-[#00b916]",
  "from-[#1c1e29] to-[#006bff]",
];

/** What the course editor holds between two saves, details and chapters alike. */
export type CourseDraft = {
  titleEn: string;
  titleTh: string;
  descriptionEn: string;
  descriptionTh: string;
  /** "" until picked: a course without a competency has not really had one chosen */
  category: CompetencyGroupValue | "";
  competencyId: string;
  cover: string;
  glossary: string;
  /** Moby can be asked in this course */
  aiEnabled: boolean;
  level: string;
  /** the learning path of its competency and level in the order the
   *  administrator set, this course included; empty until it is changed */
  path: string[];
  chapters: ChapterDraft[];
};

export const draftOf = (c: AdminCourseRow): CourseDraft => ({
  titleEn: c.titleEn,
  titleTh: c.titleTh ?? "",
  descriptionEn: c.descriptionEn ?? "",
  descriptionTh: c.descriptionTh ?? "",
  category: c.competencyId ? c.category : "",
  competencyId: c.competencyId ?? "",
  cover: c.cover ?? COVERS[0]!,
  glossary: c.glossary.join(", "),
  aiEnabled: c.aiEnabled,
  level: c.level ? String(c.level) : "",
  path: [],
  chapters: c.chapters.map(chapterFromRow),
});

/** What `saveCourse` takes; also what tells whether anything was changed. */
export const payloadOf = (courseId: string, d: CourseDraft) => ({
  courseId,
  titleEn: d.titleEn,
  titleTh: d.titleTh,
  descriptionEn: d.descriptionEn,
  descriptionTh: d.descriptionTh,
  category: d.category || undefined,
  competencyId: d.competencyId,
  cover: d.cover,
  glossary: d.glossary,
  aiEnabled: d.aiEnabled,
  level: d.level,
  ...(d.path.length ? { path: d.path } : {}),
  chapters: d.chapters.filter((ch) => !isBlankChapter(ch)).map((ch, i) => chapterPayload(ch, i + 1)),
});

export const hasThai = (s: string) => /[฀-๿]/.test(s);

/**
 * Files dropped while a course is being created. The course must exist before
 * anything can be uploaded into it, so they wait here for its editor to open.
 */
let waiting: { courseId: string; files: File[] } | null = null;
export const leaveFiles = (courseId: string, files: File[]) => {
  waiting = files.length ? { courseId, files } : null;
};
export function takeFiles(courseId: string): File[] {
  if (waiting?.courseId !== courseId) return [];
  const { files } = waiting;
  waiting = null;
  return files;
}
