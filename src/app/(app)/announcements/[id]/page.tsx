import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/server/session";
import { getMyAnnouncement } from "@/server/announcements";

/**
 * The address every notification links to. It opens the announcement as a card
 * over the feed, the same as clicking it there.
 *
 * The id comes from the URL, so it is resolved through the same audience
 * filter the feed uses: an announcement that was not addressed to this viewer
 * is a 404.
 */
export default async function AnnouncementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireViewer();
  const { id } = await params;
  const announcement = await getMyAnnouncement(id);
  if (!announcement) notFound();
  redirect(`/announcements?open=${encodeURIComponent(announcement.id)}`);
}
