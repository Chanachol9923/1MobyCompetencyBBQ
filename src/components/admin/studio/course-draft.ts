import { chapterFromRow, chapterPayload, isBlankChapter, type ChapterDraft } from "@/components/admin/ChapterEditor";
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
  category: CompetencyGroupValue;
  competencyId: string;
  hours: string;
  cover: string;
  glossary: string;
  level: string;
  /** ids of the courses a learner completes before this one */
  prerequisites: string[];
  chapters: ChapterDraft[];
};

export const draftOf = (c: AdminCourseRow): CourseDraft => ({
  titleEn: c.titleEn,
  titleTh: c.titleTh ?? "",
  descriptionEn: c.descriptionEn ?? "",
  descriptionTh: c.descriptionTh ?? "",
  category: c.category,
  competencyId: c.competencyId ?? "",
  hours: String(c.hours),
  cover: c.cover ?? COVERS[0]!,
  glossary: c.glossary.join(", "),
  level: c.level ? String(c.level) : "",
  prerequisites: c.prerequisiteIds,
  chapters: c.chapters.map(chapterFromRow),
});

/** What `saveCourse` takes; also what tells whether anything was changed. */
export const payloadOf = (courseId: string, d: CourseDraft, prerequisitesReady: boolean) => ({
  courseId,
  titleEn: d.titleEn,
  titleTh: d.titleTh,
  descriptionEn: d.descriptionEn,
  descriptionTh: d.descriptionTh,
  category: d.category,
  competencyId: d.competencyId,
  hours: d.hours,
  cover: d.cover,
  glossary: d.glossary,
  level: d.level,
  // before migration 0018 the list is left alone rather than refused
  ...(prerequisitesReady ? { prerequisites: d.prerequisites } : {}),
  chapters: d.chapters.filter((ch) => !isBlankChapter(ch)).map(chapterPayload),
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
