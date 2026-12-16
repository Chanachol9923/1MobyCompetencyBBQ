import type { Metadata } from "next";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/session";
import { listJourneys } from "@/server/journey-admin";
import { JourneyTable } from "@/components/admin/studio/JourneyTable";

export const metadata: Metadata = { title: "Training journeys" };

export const dynamic = "force-dynamic";

export default async function ManageJourneysPage() {
  await requirePermission(PERMISSIONS.MANAGE_LMS);
  return <JourneyTable journeys={await listJourneys()} />;
}
