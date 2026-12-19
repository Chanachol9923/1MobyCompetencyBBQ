import "server-only";
import { db } from "@/lib/db";

/**
 * How far somebody has watched an uploaded video (owner, 2026-12-20): a video
 * cannot be skipped. The player lets them move freely up to the furthest moment
 * they have played, and the server keeps that moment, so it holds on another
 * device too and a video is only ever finished at its end.
 */

/** The fastest a video plays before it has been finished, with room for a slow clock. */
const FASTEST = 2;
/** Seconds that are not argued about: the first save may come a little late. */
const GRACE = 10;
/** A video stops a moment short of the length its file claims. */
const END_SLACK = 2;

export type Watched = { reachedSec: number; lastSec: number; durationSec: number };

const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max));

/**
 * Keeps where they are. `reachedSec` only ever grows, and never faster than the
 * video could have played since it was first opened. Returns what is now kept,
 * or null when there is no such video.
 */
export async function keepWatch(
  employeeId: string,
  input: { itemId: string; reachedSec: number; lastSec: number; durationSec: number },
): Promise<Watched | null> {
  const key = { employeeId_itemId: { employeeId, itemId: input.itemId } };
  const [item, row] = await Promise.all([
    db.chapterItem.findFirst({
      where: { id: input.itemId, kind: "VIDEO", chapter: { course: { status: "PUBLISHED" } } },
      select: { mediaUrl: true },
    }),
    db.videoWatch.findUnique({ where: key }),
  ]);
  if (!item?.mediaUrl) return null;

  // the first time, or the file was replaced by another since
  const old = row?.mediaUrl === item.mediaUrl ? row : null;
  const durationSec = Math.max(old?.durationSec ?? 0, input.durationSec);
  const possible = GRACE + (old ? ((Date.now() - old.startedAt.getTime()) / 1000) * FASTEST : 0);
  const reachedSec = Math.max(old?.reachedSec ?? 0, clamp(input.reachedSec, Math.min(possible, durationSec)));
  const lastSec = clamp(input.lastSec, durationSec);

  if (!old) {
    const fresh = { mediaUrl: item.mediaUrl, durationSec, reachedSec, lastSec, startedAt: new Date() };
    await db.videoWatch.upsert({ where: key, create: { employeeId, itemId: input.itemId, ...fresh }, update: fresh });
  } else {
    await db.videoWatch.update({ where: key, data: { durationSec, lastSec } });
    // two tabs at once: the one that is behind never takes anything back
    await db.videoWatch.updateMany({
      where: { employeeId, itemId: input.itemId, mediaUrl: item.mediaUrl, reachedSec: { lt: reachedSec } },
      data: { reachedSec },
    });
  }
  return { reachedSec, lastSec, durationSec };
}

/** Whether the whole of this video was played. */
export async function watchedToEnd(employeeId: string, itemId: string, mediaUrl: string): Promise<boolean> {
  const row = await db.videoWatch.findUnique({ where: { employeeId_itemId: { employeeId, itemId } } });
  return Boolean(row && row.mediaUrl === mediaUrl && row.durationSec > 0 && row.reachedSec >= row.durationSec - END_SLACK);
}
