import { NextResponse } from "next/server";
import { listMyNotifications } from "@/server/announcements";
import { getViewer } from "@/server/session";

export const dynamic = "force-dynamic";

/**
 * The bell's feed. A plain GET and not a server action, because it is read
 * again and again in the background and actions wait in line behind each other.
 */
export async function GET() {
  if (!(await getViewer())) return NextResponse.json(null, { status: 401 });
  return NextResponse.json(await listMyNotifications(), { headers: { "Cache-Control": "no-store" } });
}
