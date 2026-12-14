"use client";

import { useStreakBadge } from "@/components/streak/streak-store";
import { StreakFlame } from "@/components/streak/StreakFlame";
import { cn } from "@/lib/utils";

/**
 * The streak beside "Achievements" in the menu. It is also where the daily
 * flame flies to (`data-streak-target`), so it is always in the layout, even
 * before there is a number to show.
 */
export function StreakNavBadge({ className, onDark = true }: { className?: string; onDark?: boolean }) {
  const { days, phase, landed, bump } = useStreakBadge();
  const show = landed && days > 0;
  const icy = phase === "frozen" || phase === "thawing";
  return (
    <span
      data-streak-target
      className={cn("inline-flex h-5 min-w-5 items-center justify-center", className)}
      aria-label={show ? `streak ${days}` : undefined}
    >
      {show ? (
        <span
          key={bump}
          className={cn(
            "animate-streak-land inline-flex items-center gap-0.5 rounded-full px-1.5 text-[11px] font-bold leading-5 tabular-nums",
            icy
              ? onDark ? "bg-white/95 text-[#2b8fd9]" : "bg-[#e6f6ff] text-[#2b8fd9]"
              : phase === "lit"
                ? onDark ? "bg-white/95 text-[#ff5a00]" : "bg-[#fff1e3] text-[#ff5a00]"
                : onDark ? "bg-white/70 text-muted" : "bg-surface text-muted",
          )}
        >
          <StreakFlame size={9} look={phase === "lit" ? "fire" : icy ? "ice" : "ember"} alive={false} />
          {days}
        </span>
      ) : null}
    </span>
  );
}
