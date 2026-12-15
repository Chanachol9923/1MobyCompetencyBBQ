/** One line of a person's learning history (src/server/learning-history.ts). */
export type HistoryItem = {
  id: string;
  type: "course" | "short" | "path";
  titleEn: string;
  titleTh: string | null;
  /** the course a short belongs to */
  partOf: { titleEn: string; titleTh: string | null } | null;
  /** a gradient, for a course or a path */
  cover: string | null;
  /** a picture, for a short */
  poster: string | null;
  /** null when it is no longer published */
  href: string | null;
  progress: number;
  /** chapters of a course, courses of a path; 0 of 0 for a short */
  done: number;
  total: number;
  preScore: number | null;
  postScore: number | null;
  startedAt: string | null;
  completedAt: string | null;
  lastAt: string;
  certificate: boolean;
};
