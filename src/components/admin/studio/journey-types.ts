import type { Bilingual } from "@/components/admin/admin-types";

/** A journey in the administrator's list. */
export type AdminJourneyRow = {
  id: string;
  titleEn: string;
  titleTh: string | null;
  cover: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  /** every course on it, in order; a hidden one is skipped for learners */
  courses: { id: string; titleEn: string; titleTh: string | null; cover: string | null; usable: boolean }[];
  chests: number;
  /** what the chests and the end pay together */
  points: number;
  finished: number;
};

/** A course that can be put on a journey. */
export type JourneyCourse = {
  id: string;
  titleEn: string;
  titleTh: string | null;
  category: "CORE" | "FUNCTIONAL" | "MANAGERIAL";
  level: number | null;
  hours: number;
  cover: string | null;
  status: AdminJourneyRow["status"];
  chapters: { id: string; kind: "VIDEO" | "PDF"; titleEn: string; titleTh: string | null; minutes: number }[];
  /** courses it requires first */
  requires: string[];
};

/** What the editor holds and a save sends. */
export type JourneyDraft = {
  titleEn: string;
  titleTh: string;
  descriptionEn: string;
  descriptionTh: string;
  audience: string;
  cover: string;
  steps: { courseId: string; chestPoints: number }[];
  /** off: the journey ends with its certificate */
  hasProject: boolean;
  projectTitleEn: string;
  projectTitleTh: string;
  projectBriefEn: string;
  projectBriefTh: string;
  projectDeliverableEn: string;
  projectDeliverableTh: string;
  finalPoints: number;
};

export type JourneyEditorData = {
  id: string;
  slug: string;
  status: AdminJourneyRow["status"];
  finished: number;
  draft: JourneyDraft;
  courses: JourneyCourse[];
  /** what chapters and tests pay today, for the preview */
  rules: { chapter: number; preTest: number; postTest: number };
};

export type JourneyResult = { ok: true; message: Bilingual; id: string } | { ok: false; error: Bilingual };

export const MAX_JOURNEY_COURSES = 30;
export const MAX_CHEST_POINTS = 1000;
/** what a chest starts with when it is added */
export const CHEST_POINTS = 20;
