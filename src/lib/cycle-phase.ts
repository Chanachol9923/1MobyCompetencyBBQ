/**
 * Where an assessment cycle stands, read from its dates rather than a status
 * someone has to remember to flip:
 * - upcoming — before `startsAt`; the only time HR can still change it
 * - active   — from `startsAt` to the end of `endsAt`; people rate and submit
 * - ended    — after that; kept as a read-only record
 *
 * Shared by the server (which cycle is current, what may be written) and the
 * admin screen (labels and what is editable).
 */
export type CyclePhase = "upcoming" | "active" | "ended";

const DAY_MS = 24 * 60 * 60 * 1000;

export function cyclePhase(
  cycle: { startsAt: Date | string; endsAt: Date | string },
  now: Date = new Date(),
): CyclePhase {
  const start = new Date(cycle.startsAt).getTime();
  // the end date is inclusive: the cycle runs to the end of that day
  const end = new Date(cycle.endsAt).getTime() + DAY_MS;
  const t = now.getTime();
  if (t < start) return "upcoming";
  if (t < end) return "active";
  return "ended";
}

/** The stored status that matches a phase, so older readers of `status` agree. */
export const STATUS_OF_PHASE = {
  upcoming: "DRAFT",
  active: "OPEN",
  ended: "CLOSED",
} as const;

/** `YYYY-MM-DD` for today, in UTC like the stored cycle dates. */
export function todayIso(now: Date = new Date()) {
  return now.toISOString().slice(0, 10);
}
