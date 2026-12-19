import type { Metadata } from "next";
import { can, PERMISSIONS } from "@/lib/permissions";
import { requireEmployee } from "@/server/session";
import { getPersonSummary } from "@/server/competency";
import {
  getCourseByCompetency,
  getDirectReports,
  getEngagement,
  getGoalRows,
  getNamedGapRows,
  getTeamMatrix,
} from "@/server/team";
import { settleBadges } from "@/server/badges";
import { getResumeCourse } from "@/server/learning";
import { DashboardView, type TeamHeatRow } from "./DashboardView";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * The dashboard is a server component: it resolves who is asking from the
 * session, reads their result out of Postgres and hands plain props to the
 * client view, which owns the tabs, the charts and the navigation.
 *
 * Nothing on this screen is invented. Every tile traces back to a table —
 * scores to `AssessmentScore`, the expectation to `ExpectedLevel`, the streak
 * to `LoginDay`, points and badges to `PointLedger` / `EmployeeBadge` —
 * and where a table is still empty the card says so rather than showing a
 * placeholder number.
 */
export default async function DashboardPage() {
  const viewer = await requireEmployee();

  const showTeam =
    can(viewer.permissions, PERMISSIONS.SEE_TEAM_RESULT) &&
    viewer.reportIds.length > 0;

  // one parallel batch: the viewer's own numbers and, for a manager, the team
  const [rows, summary, goals, engagement, { streak, track, badges: allBadges }, courseByCompetency, members, matrix, resume] =
    await Promise.all([
      getNamedGapRows(viewer.employeeId),
      getPersonSummary(viewer.employeeId),
      getGoalRows(viewer.employeeId),
      getEngagement(viewer.employeeId),
      settleBadges(viewer.employeeId),
      getCourseByCompetency(),
      showTeam ? getDirectReports(viewer.employeeId) : Promise.resolve([]),
      showTeam ? getTeamMatrix(viewer.reportIds) : Promise.resolve(null),
      getResumeCourse(viewer.employeeId),
    ]);

  const team: TeamHeatRow[] = members.map((m) => ({
    id: m.id,
    name: m.name,
    position: m.position,
    cells: Object.fromEntries(matrix?.cells.get(m.id) ?? new Map()),
  }));

  return (
    <DashboardView
      name={viewer.employeeName ?? viewer.name}
      position={summary?.position ?? summary?.jobRole ?? ""}
      level={summary?.level ?? ""}
      rows={rows}
      resume={resume}
      streak={streak}
      track={track}
      goals={goals}
      points={engagement.points}
      choices={
        viewer.roleKey !== "admin" && can(viewer.permissions, PERMISSIONS.REDEEM_REWARDS)
          ? allBadges.map(({ id, key, nameEn, nameTh, tone, icon, times }) => ({ id, key, nameEn, nameTh, tone, icon, times }))
          : null
      }
      badges={engagement.badges.map((b) => ({
        key: b.badge.key,
        nameEn: b.badge.nameEn,
        nameTh: b.badge.nameTh,
        points: b.badge.points,
        tone: b.badge.tone,
        icon: b.badge.icon,
        design: b.badge.design,
        earnedAt: b.earnedAt,
      }))}
      courses={[...courseByCompetency.entries()].map(([competencyId, c]) => ({
        competencyId,
        slug: c.slug,
        titleEn: c.titleEn,
        titleTh: c.titleTh,
      }))}
      team={team}
      teamCompetencies={(matrix?.competencies ?? []).map((c) => ({
        id: c.id,
        group: c.group,
        nameEn: c.nameEn,
        nameTh: c.nameTh,
        definitionEn: c.definitionEn,
        definitionTh: c.definitionTh,
      }))}
    />
  );
}
