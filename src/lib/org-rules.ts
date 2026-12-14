/**
 * The rules an org chart has to follow, shared by the admin form (to offer only
 * valid choices) and the server (to refuse anything else, including imports).
 *
 *   - Somebody reports to a person on a higher career level, never a peer or a
 *     junior ("role ที่ต่ำกว่าไม่ควรอยู่เหนือ role ที่สูงกว่า"). The one equal-level
 *     case the 1Moby career path allows is a specialist-track person under a
 *     management-track one: Expertise (levels 4-5) under a Director, Specialist
 *     Lead under a Team Lead.
 *   - A position belongs to the department it was created in.
 */

export type RoleLike = { key: string; levelRank: number; name?: string };

/** roles that lead people (the brief's management column of the career path) */
export const MANAGEMENT_TRACK = new Set(["team-lead", "manager", "director", "c-suite"]);
/** roles that grow by depth rather than by managing (the specialist column) */
export const SPECIALIST_TRACK = new Set(["specialist", "specialist-lead", "expertise"]);

/** Whether `boss` may be the direct supervisor of someone in role `report`. */
export function canSupervise(boss: RoleLike, report: RoleLike): boolean {
  if (boss.levelRank > report.levelRank) return true;
  return (
    boss.levelRank === report.levelRank &&
    MANAGEMENT_TRACK.has(boss.key) &&
    SPECIALIST_TRACK.has(report.key)
  );
}

/**
 * The career role a job title names, most specific word first; a title that
 * names no level ("Software Engineer") is the entry level. Mirrors the
 * backfill in migration 0019 — change both together.
 */
export function careerRoleKeyOfTitle(title: string): string {
  const t = title.toLowerCase();
  if (/(chief|\bceo\b|\bcto\b|\bcoo\b|\bcfo\b|c[- ]?suite)/.test(t)) return "c-suite";
  if (t.includes("director")) return "director";
  if (t.includes("manager")) return "manager";
  if (/specialist[- ]?lead/.test(t)) return "specialist-lead";
  if (/(team[- ]?lead|\blead\b)/.test(t)) return "team-lead";
  if (t.includes("expert")) return "expertise";
  if (t.includes("specialist")) return "specialist";
  if (t.includes("senior")) return "senior";
  return "executive";
}

/** Bilingual reason a supervisor is refused, for the form and the server. */
export function supervisorProblem(
  boss: RoleLike & { name: string },
  report: RoleLike,
): { en: string; th: string } | null {
  if (canSupervise(boss, report)) return null;
  const same = boss.levelRank === report.levelRank;
  return {
    en: same
      ? `${boss.name} is on the same career level, so cannot be the supervisor. Pick someone on a higher level.`
      : `${boss.name} is on a lower career level, so cannot be the supervisor. Pick someone on a higher level.`,
    th: same
      ? `${boss.name} อยู่ระดับสายอาชีพเดียวกัน จึงเป็นหัวหน้าไม่ได้ กรุณาเลือกคนที่อยู่ระดับสูงกว่า`
      : `${boss.name} อยู่ระดับสายอาชีพต่ำกว่า จึงเป็นหัวหน้าไม่ได้ กรุณาเลือกคนที่อยู่ระดับสูงกว่า`,
  };
}
