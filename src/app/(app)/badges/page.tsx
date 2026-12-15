import type { Metadata } from "next";
import { PERMISSIONS } from "@/lib/permissions";
import { requireEmployee, requirePermission } from "@/server/session";
import { getBadgesScreenData } from "@/server/engagement";
import { BadgesScreen } from "./BadgesScreen";

export const metadata: Metadata = { title: "Achievements" };

export const dynamic = "force-dynamic";

export default async function BadgesPage() {
  await requireEmployee();
  await requirePermission(PERMISSIONS.REDEEM_REWARDS);
  const data = await getBadgesScreenData();
  return <BadgesScreen data={data} />;
}
