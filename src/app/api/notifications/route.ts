import { NextResponse } from "next/server";
import { listMyNotifications } from "@/server/announcements";
import { getViewer } from "@/server/session";

export const dynamic = "force-dynamic";

/**
 * The bell's feed. A plain GET and not a server action, because it is read
 * again and again in the background and actions wait in line behind each other.
 * `?all` is the whole list, asked for when it is opened.
 */
export async function GET(request: Request) {
  if (!(await getViewer())) return NextResponse.json(null, { status: 401 });
  const all = new URL(request.url).searchParams.has("all");
  return NextResponse.json(await listMyNotifications({ all }), { headers: { "Cache-Control": "no-store" } });
}
