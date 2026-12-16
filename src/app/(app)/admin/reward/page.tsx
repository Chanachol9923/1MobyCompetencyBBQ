import type { Metadata } from "next";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/session";
import { getBadgeAdminData, getCertificateAdminData, getRewardAdminData } from "@/server/admin-content";
import { RewardAdminScreen } from "@/components/admin/RewardAdminScreen";
import { REWARD_TABS } from "@/components/admin/reward-tabs";

export const metadata: Metadata = { title: "Rewards Management" };

export const dynamic = "force-dynamic";

export default async function ManageRewardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.MANAGE_REWARDS);
  const { tab } = await searchParams;
  const [rewards, badges, certificates] = await Promise.all([
    getRewardAdminData(),
    getBadgeAdminData(),
    getCertificateAdminData(),
  ]);
  return (
    <RewardAdminScreen
      data={rewards}
      badges={badges}
      certificates={certificates}
      tab={REWARD_TABS.find((x) => x === tab) ?? "catalogue"}
    />
  );
}
