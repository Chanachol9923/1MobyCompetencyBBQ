"use client";

import { useStreakBadge } from "@/components/streak/streak-store";
import { StreakFlame } from "@/components/streak/StreakFlame";
import { cn } from "@/lib/utils";

/** The size a number has to be to fit the core of a flame `size` wide. */
export function flameDigits(days: number, size: number) {
  const digits = String(days).length;
  return size * (digits <= 1 ? 0.46 : digits === 2 ? 0.38 : digits === 3 ? 0.28 : 0.22);
}

/**
 * The streak beside "Achievements" in the menu: a round flame with the number of
 * days inside it, and nothing drawn behind. It shows until Achievements has been
 * opened that day, when the flame goes over to the streak card
 * (StreakHomecoming). It is also where the daily flame flies to
 * (`data-streak-target`), so it is always in the layout, even with nothing to
 * show. The flame is taller than the line on purpose and hangs out of it, so
 * the menu row keeps its height.
 */
export function StreakNavBadge({ className, onDark = true }: { className?: string; onDark?: boolean }) {
  const { days, phase, landed, bump, seen, flying } = useStreakBadge();
  const show = landed && days > 0 && !seen && !flying;
  const icy = phase === "frozen" || phase === "thawing";
  const lit = phase === "lit";
  const size = onDark ? 42 : 30;
  return (
    <span
      data-streak-target
      className={cn("inline-flex items-center justify-center", onDark ? "h-0 min-w-10 align-middle" : "h-5 min-w-5", className)}
      aria-label={show ? `streak ${days}` : undefined}
    >
      {show ? (
        <span key={bump} data-flame className={cn("animate-streak-land relative inline-grid shrink-0", onDark ? "-my-4" : "-my-3")}>
          <StreakFlame size={size} look={lit ? "fire" : icy ? "ice" : "ember"} alive={lit} bare />
          <span
            className={cn(
              "absolute inset-x-0 top-[74%] -translate-y-1/2 text-center font-black leading-none tabular-nums",
              lit ? "text-[#8a2600]" : icy ? "text-[#0b5c9e]" : "text-[#44403c]",
            )}
            style={{ fontSize: flameDigits(days, size) }}
          >
            {days}
          </span>
        </span>
      ) : null}
    </span>
  );
}
