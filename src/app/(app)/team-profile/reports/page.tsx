import type { Metadata } from "next";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/session";
import { ReportScreen, type ReportSearch } from "../../reports/ReportScreen";

export const metadata: Metadata = { title: "Reports" };

/** The gap analysis report, as a tab of Team Profile. */
export default async function TeamReportsPage({
  searchParams,
}: {
  searchParams: Promise<ReportSearch>;
}) {
  const viewer = await requirePermission(PERMISSIONS.SEE_TEAM_RESULT);
  return <ReportScreen viewer={viewer} params={await searchParams} inTeamProfile />;
}
