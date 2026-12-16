import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/session";
import { getJourneyEditor } from "@/server/journey-admin";
import { JourneyEditor } from "@/components/admin/studio/JourneyEditor";

export const metadata: Metadata = { title: "Edit training journey" };

export const dynamic = "force-dynamic";

export default async function EditJourneyPage({ params }: { params: Promise<{ journeyId: string }> }) {
  await requirePermission(PERMISSIONS.MANAGE_LMS);
  const data = await getJourneyEditor((await params).journeyId);
  if (!data) notFound();
  return <JourneyEditor key={data.id} data={data} />;
}
