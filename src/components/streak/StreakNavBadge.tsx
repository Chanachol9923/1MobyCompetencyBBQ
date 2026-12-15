"use client";

import { useStreakBadge } from "@/components/streak/streak-store";
import { StreakFlame } from "@/components/streak/StreakFlame";
import { cn } from "@/lib/utils";

/**
 * The streak beside "Achievements" in the menu: a bare flame and the number of days,
 * with nothing drawn behind them. It is also where the daily flame flies to
 * (`data-streak-target`), so it is always in the layout, even before there is
 * a number to show. The flame is taller than the line on purpose and hangs out
 * of it, so the menu row keeps its height.
 */
export function StreakNavBadge({ className, onDark = true }: { className?: string; onDark?: boolean }) {
  const { days, phase, landed, bump } = useStreakBadge();
  const show = landed && days > 0;
  const icy = phase === "frozen" || phase === "thawing";
  const lit = phase === "lit";
  return (
    <span
      data-streak-target
      className={cn("inline-flex min-w-5 items-center justify-center", onDark ? "h-0 align-middle" : "h-5", className)}
      aria-label={show ? `streak ${days}` : undefined}
    >
      {show ? (
        <span key={bump} className="animate-streak-land inline-flex items-center gap-1">
          <StreakFlame
            size={onDark ? 30 : 22}
            look={lit ? "fire" : icy ? "ice" : "ember"}
            alive={lit}
            bare
            className={cn("shrink-0", onDark ? "-my-3" : "-my-2")}
          />
          <span
            className={cn(
              "font-extrabold leading-none tabular-nums",
              onDark ? "text-lg" : "text-xs",
              onDark
                ? lit ? "text-[#ffc24d]" : icy ? "text-[#c9f0ff]" : "text-white/70"
                : lit ? "text-[#e84a00]" : icy ? "text-[#2b8fd9]" : "text-muted",
            )}
          >
            {days}
          </span>
        </span>
      ) : null}
    </span>
  );
}
