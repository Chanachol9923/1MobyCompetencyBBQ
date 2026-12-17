import { redirect } from "next/navigation";
import { requireViewer } from "@/server/session";
import { db } from "@/lib/db";
import { can, PERMISSIONS } from "@/lib/permissions";
import { ViewerProvider, type ClientViewer } from "@/lib/viewer";
import { AppShell } from "@/components/layout/AppShell";
import { ResetBanner } from "@/components/auth/ResetBanner";

/**
 * Server layout: it resolves who is signed in once per request and hands the
 * result down. Every page below can trust `useViewer()` because the server
 * already checked it.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const viewer = await requireViewer();

  // An account with no staff record and no permissions has nothing to open —
  // not an error, HROD has a step left (see /pending).
  const usable = viewer.employeeId !== null || viewer.permissions.length > 0;
  if (viewer.status !== "ACTIVE" || !usable) redirect("/pending");

  const clientViewer: ClientViewer = {
    userId: viewer.userId,
    email: viewer.email,
    name: viewer.name,
    image: viewer.image,
    status: viewer.status,
    roleKey: viewer.roleKey,
    roleName: viewer.roleName,
    roleNameTh: viewer.roleNameTh,
    permissions: viewer.permissions,
    employeeId: viewer.employeeId,
    employeeName: viewer.employeeName,
    jobRoleName: viewer.jobRoleName,
    level: viewer.level,
    pins: viewer.pins,
    god: viewer.god,
    reportCount: viewer.reportIds.length,
    openProblems: can(viewer.permissions, PERMISSIONS.MANAGE_PROBLEMS)
      ? await db.problemReport.count({ where: { status: "OPEN" } })
      : 0,
  };

  return (
    <ViewerProvider viewer={clientViewer}>
      <AppShell>
        {viewer.resetPendingUntil ? <ResetBanner /> : null}
        {children}
      </AppShell>
    </ViewerProvider>
  );
}
