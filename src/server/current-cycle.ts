import "server-only";
import { db } from "@/lib/db";
import { cyclePhase, STATUS_OF_PHASE } from "@/lib/cycle-phase";

/**
 * The cycle running today, or else the last one that started (so results stay
 * visible between cycles). A cycle that has not started yet is never current.
 * Its `status` is the one its dates give, not whatever was last stored.
 */
export async function findCurrentCycle() {
  const now = new Date();
  const row =
    (await db.assessmentCycle.findFirst({
      // the end date is inclusive, so it is still running until a day after it
      where: { startsAt: { lte: now }, endsAt: { gt: new Date(now.getTime() - 86_400_000) } },
      orderBy: { startsAt: "desc" },
    })) ??
    (await db.assessmentCycle.findFirst({
      where: { startsAt: { lte: now } },
      orderBy: { startsAt: "desc" },
    }));
  return row ? { ...row, status: STATUS_OF_PHASE[cyclePhase(row, now)] } : null;
}
