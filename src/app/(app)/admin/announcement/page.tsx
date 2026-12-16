import type { Metadata } from "next";
import { PERMISSIONS } from "@/lib/permissions";
import { requirePermission } from "@/server/session";
import {
  getAudienceOptions,
  listAnnouncementsForAdmin,
  listNotificationRules,
} from "@/server/announcements";
import { AnnouncementAdmin } from "@/components/announcements/AnnouncementAdmin";

export const metadata: Metadata = { title: "Announcements" };

export const dynamic = "force-dynamic";

/** Where announcements are written. They are read in the bell. */
export default async function AnnouncementAdminPage() {
  await requirePermission(PERMISSIONS.SEND_ANNOUNCEMENTS);
  const [rows, options, rules] = await Promise.all([
    listAnnouncementsForAdmin(),
    getAudienceOptions(),
    listNotificationRules(),
  ]);
  return <AnnouncementAdmin rows={rows} options={options} rules={rules} />;
}
