/**
 * The learning path (owner, 2026-12-18): the courses of one competency at one
 * level, taken one after another. Each has a number, level.place, such as 3.1
 * for the first course of level 3. The order is `Course.pathOrder`; courses not
 * placed yet follow the placed ones by name. Admin screens and the lock on the
 * server read the order through here, so they never disagree.
 */
export type PathCourse = {
  id: string;
  competencyId: string | null;
  level: number | null;
  pathOrder: number | null;
  titleEn: string;
};

export const byPath = (a: PathCourse, b: PathCourse) =>
  (a.pathOrder ?? Number.MAX_SAFE_INTEGER) - (b.pathOrder ?? Number.MAX_SAFE_INTEGER) || a.titleEn.localeCompare(b.titleEn);

export const samePath = (a: PathCourse, b: { competencyId: string | null; level: number | null }) =>
  Boolean(a.competencyId && a.level) && a.competencyId === b.competencyId && a.level === b.level;

/** The courses of this competency at this level, in the order they are taken. */
export function pathOf<T extends PathCourse>(courses: T[], competencyId: string | null, level: number | null): T[] {
  if (!competencyId || !level) return [];
  return courses.filter((c) => samePath(c, { competencyId, level })).sort(byPath);
}

export const pathNumber = (level: number, index: number) => `${level}.${index + 1}`;

/** Every course's number, for lists: id → "3.1". Courses without a competency and a level have none. */
export function pathNumbers<T extends PathCourse>(courses: T[]): Map<string, string> {
  const out = new Map<string, string>();
  const seen = new Set<string>();
  for (const c of courses) {
    if (!c.competencyId || !c.level) continue;
    const key = `${c.competencyId}:${c.level}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pathOf(courses, c.competencyId, c.level).forEach((x, i) => out.set(x.id, pathNumber(c.level!, i)));
  }
  return out;
}
