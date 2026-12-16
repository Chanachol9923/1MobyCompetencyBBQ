import type { CompetencyGroupValue } from "@/components/admin/content-types";

/** The parts of the course editor; also what `?section=` may say. */
export const SECTIONS = ["details", "chapters", "test", "shorts", "documents"] as const;
export type CourseSection = (typeof SECTIONS)[number];

export const editHref = (id: string, section?: CourseSection) =>
  `/admin/lms/${id}${section && section !== "details" ? `?section=${section}` : ""}`;

export const CATEGORIES: CompetencyGroupValue[] = ["CORE", "FUNCTIONAL", "MANAGERIAL"];

export const CATEGORY_KEY: Record<CompetencyGroupValue, string> = {
  CORE: "group.core",
  FUNCTIONAL: "group.functional",
  MANAGERIAL: "group.managerial",
};
