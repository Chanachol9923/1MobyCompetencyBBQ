import type { Metadata } from "next";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/session";
import { getAssessmentAdminData } from "@/server/admin-content";
import { AssessmentAdminScreen } from "@/components/admin/AssessmentAdminScreen";

export const metadata: Metadata = { title: "Manage Assessment" };

export const dynamic = "force-dynamic";

/**
 * `manage_cycle` gets you onto the screen; changing a cycle's expected levels
 * additionally needs `manage_framework`, which `saveCycle` asserts for itself.
 *
 * `?cycle=<id>` opens that cycle.
 */
export default async function ManageAssessmentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.MANAGE_CYCLE);
  const { cycle } = await searchParams;
  const data = await getAssessmentAdminData(typeof cycle === "string" ? cycle : undefined);
  return <AssessmentAdminScreen key={data.cycle?.id ?? "none"} data={data} />;
}
