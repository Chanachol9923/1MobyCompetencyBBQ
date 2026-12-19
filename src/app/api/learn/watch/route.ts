import { z } from "zod";
import { getViewer } from "@/server/session";
import { keepWatch } from "@/server/video-watch";

/**
 * Where a learner is in a video. A route and not a server action, because the
 * last save is sent while the page is being left (`keepalive`).
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const sec = z.number().finite().min(0).max(86_400);
const body = z.object({
  itemId: z.string().min(1).max(64),
  reachedSec: sec,
  lastSec: sec,
  durationSec: sec.min(0.1),
});

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

export async function POST(req: Request) {
  const viewer = await getViewer();
  if (!viewer?.employeeId) return json(401, { error: "not_authorised" });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json(400, { error: "invalid" });
  const kept = await keepWatch(viewer.employeeId, parsed.data);
  return kept ? json(200, kept) : json(404, { error: "not_found" });
}
