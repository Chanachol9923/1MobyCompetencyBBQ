import type { Metadata } from "next";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/session";
import { getAssessmentAdminData } from "@/server/admin-content";
import { AssessmentAdminScreen } from "@/components/admin/AssessmentAdminScreen";

export const metadata: Metadata = { title: "Manage Assessment" };

export const dynamic = "force-dynamic";

/**
 * `manage_cycle` gets you onto the screen; editing the expected-level matrix
 * additionally needs `manage_framework`, which `setExpectedLevel` asserts for
 * itself. The two are separate permissions because running a cycle and redefining
 * what the company measures are separate jobs.
 *
 * `?cycle=<id>` opens that cycle; `?tab=framework` opens the matrix.
 */
export default async function ManageAssessmentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.MANAGE_CYCLE);
  const { cycle, tab } = await searchParams;
  const data = await getAssessmentAdminData(typeof cycle === "string" ? cycle : undefined);
  return (
    <AssessmentAdminScreen
      key={data.cycle?.id ?? "none"}
      data={data}
      initialTab={tab === "framework" ? "framework" : "cycles"}
    />
  );
}
