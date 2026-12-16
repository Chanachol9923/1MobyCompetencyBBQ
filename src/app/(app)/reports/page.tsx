import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { can, PERMISSIONS } from "@/lib/permissions";
import { requireViewer } from "@/server/session";
import { ReportScreen, type ReportSearch } from "./ReportScreen";

export const metadata: Metadata = { title: "Reports" };

/**
 * The report on its own page: an employee's own result, and the company report
 * for an administrator who has no staff record. Whoever has Team Profile finds
 * it there as a tab, so this address takes them to it.
 */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<ReportSearch>;
}) {
  const viewer = await requireViewer();
  const params = await searchParams;
  if (viewer.employeeId && can(viewer.permissions, PERMISSIONS.SEE_TEAM_RESULT)) {
    const query = new URLSearchParams({ scope: params.scope ?? "me" });
    if (params.dept) query.set("dept", params.dept);
    if (params.div) query.set("div", params.div);
    redirect(`/team-profile/reports?${query}`);
  }
  return <ReportScreen viewer={viewer} params={params} />;
}
