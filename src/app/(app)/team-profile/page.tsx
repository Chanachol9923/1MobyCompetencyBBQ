import type { Metadata } from "next";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/session";
import { getTeamSummaries } from "@/server/competency";
import {
  getCoachingNotes,
  getCourseOptions,
  getDirectReports,
  getGoalRowsForMany,
  getNamedGapRows,
  getReviewStatus,
  getTeamLearning,
  getTeamMatrix,
  type NamedGapRow,
} from "@/server/team";
import { TeamProfileView, type TeamProfileMember } from "./TeamProfileView";

export const metadata: Metadata = { title: "Team profile" };

/**
 * Team Profile is gated on the permission, not on a role name: anyone whose
 * role carries `see_team_result` and has direct reports gets the screen.
 *
 * Everything for every direct report is loaded once here — the gap rows, the
 * plans, the notes, the review status — so switching member in the heat map is
 * instant and costs no further queries. `getTeamSummaries` loops
 * `getPersonSummary`, which is the right trade for a handful of reports;
 * `/reports` is the screen that has to scale, and it uses an aggregate query
 * instead.
 */
export default async function TeamProfilePage() {
  const viewer = await requirePermission(PERMISSIONS.SEE_TEAM_RESULT);

  // an admin can hold `see_team_result` without being a member of staff — there
  // is no org-chart branch under them, so the view renders its empty state
  if (!viewer.employeeId) {
    return (
      <TeamProfileView
        members={[]}
        competencies={[]}
        rowsByMember={{}}
        goalsByMember={{}}
        courses={[]}
      />
    );
  }
  const managerId = viewer.employeeId;

  const [members, summaries] = await Promise.all([
    getDirectReports(managerId),
    getTeamSummaries(managerId),
  ]);
  // everyone further down, a level at a time, with who they report to
  // (owner, 2026-12-19: a manager sees their reports' teams on the heat map)
  const below: (Awaited<ReturnType<typeof getDirectReports>>[number] & { parentId: string })[] = [];
  let level = members.map((m) => m.id);
  const seen = new Set([managerId, ...level]);
  for (let depth = 0; depth < 8 && level.length; depth++) {
    const next = await Promise.all(level.map((id) => getDirectReports(id).then((rows) => rows.map((r) => ({ ...r, parentId: id })))));
    level = [];
    for (const r of next.flat()) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      below.push(r);
      level.push(r.id);
    }
  }
  const leads = [...new Set(below.map((b) => b.parentId))];
  const lowerSummaries = (await Promise.all(leads.map((id) => getTeamSummaries(id)))).flat();
  const memberIds = [...members.map((m) => m.id), ...below.map((b) => b.id)];
  const summaryById = new Map([...summaries, ...lowerSummaries].map((s) => [s.id, s]));
  /** how many people stand under each person, at any depth */
  const under = new Map<string, number>();
  for (const b of [...below].reverse()) under.set(b.parentId, (under.get(b.parentId) ?? 0) + 1 + (under.get(b.id) ?? 0));

  const [matrix, goalsByMember, notes, reviews, learning, courses, gapRows] =
    await Promise.all([
      getTeamMatrix(memberIds),
      getGoalRowsForMany(memberIds),
      getCoachingNotes(memberIds, managerId),
      getReviewStatus(managerId, memberIds),
      getTeamLearning(memberIds),
      getCourseOptions(),
      // already cached by getTeamSummaries — this only adds the Thai names
      Promise.all(memberIds.map((id) => getNamedGapRows(id))),
    ]);

  const rowsByMember = Object.fromEntries(
    memberIds.map((id, i): [string, NamedGapRow[]] => [id, gapRows[i] ?? []]),
  );

  const everyone = [...members.map((m) => ({ ...m, parentId: null as string | null })), ...below];
  const teamMembers: TeamProfileMember[] = everyone.map((m) => {
    const summary = summaryById.get(m.id);
    const learn = learning.get(m.id);
    return {
      id: m.id,
      name: m.name,
      position: m.position,
      jobRole: m.jobRole,
      level: m.level,
      parentId: m.parentId,
      under: under.get(m.id) ?? 0,
      cycleProgress: summary?.cycleProgress ?? 0,
      reviewedAt: reviews.get(m.id)?.toISOString() ?? null,
      note: notes.get(m.id) ?? "",
      cells: Object.fromEntries(matrix.cells.get(m.id) ?? new Map()),
      learning: {
        courseTitleEn: learn?.courseTitleEn ?? null,
        courseTitleTh: learn?.courseTitleTh ?? null,
        hours: learn?.hours ?? 0,
        progress: learn?.progress ?? 0,
        enrolledCount: learn?.enrolledCount ?? 0,
        completedCount: learn?.completedCount ?? 0,
        lastActivity: learn?.lastActivity?.toISOString() ?? null,
      },
    };
  });

  return (
    <TeamProfileView
      members={teamMembers}
      competencies={matrix.competencies.map((c) => ({
        id: c.id,
        group: c.group,
        nameEn: c.nameEn,
        nameTh: c.nameTh,
        definitionEn: c.definitionEn,
        definitionTh: c.definitionTh,
      }))}
      rowsByMember={rowsByMember}
      goalsByMember={Object.fromEntries(goalsByMember)}
      courses={courses.map((c) => ({
        id: c.id,
        titleEn: c.titleEn,
        titleTh: c.titleTh,
        competencyId: c.competencyId,
        level: c.level,
        pathOrder: c.pathOrder,
      }))}
    />
  );
}
