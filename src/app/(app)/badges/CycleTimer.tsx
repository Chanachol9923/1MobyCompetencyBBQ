"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { RankingCycle } from "./types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** from here the timer turns orange */
const SOON = 3 * DAY;

/**
 * How long until the ranking starts over, which is when the assessment cycle
 * ends. The ring fills as the cycle goes by. It counts in minutes and only
 * shows seconds on the last day, so it does not hurry anyone before then.
 */
export function CycleTimer({ cycle, className }: { cycle: RankingCycle; className?: string }) {
  const { tt, lang } = useT();
  // the server's clock first, so both renders agree; then the browser's
  const [now, setNow] = useState(cycle.now);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      id = window.setTimeout(tick, cycle.endsAt - t > DAY ? 20_000 : 1000);
    };
    tick();
    return () => window.clearTimeout(id);
  }, [cycle.endsAt]);

  const left = Math.max(0, cycle.endsAt - now);
  const gone = Math.min(1, Math.max(0, (now - cycle.startsAt) / (cycle.endsAt - cycle.startsAt)));
  const soon = left <= SOON;
  const d = Math.floor(left / DAY);
  const h = Math.floor((left % DAY) / HOUR);
  const m = Math.floor((left % HOUR) / MINUTE);
  const s = Math.floor((left % MINUTE) / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  const name = lang === "th" ? (cycle.nameTh ?? cycle.nameEn) : cycle.nameEn;

  return (
    <div
      role="timer"
      aria-live="off"
      title={tt(`The ranking starts over when ${name} ends`, `อันดับเริ่มนับใหม่เมื่อจบ ${name}`)}
      className={cn("flex items-center gap-2.5 max-sm:text-right", className)}
    >
      <svg viewBox="0 0 36 36" className="size-9 shrink-0 -rotate-90 max-sm:hidden" aria-hidden>
        <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" className="stroke-line" />
        <circle
          cx="18"
          cy="18"
          r="15"
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1"
          strokeDashoffset={1 - gone}
          className={cn("transition-[stroke-dashoffset] duration-1000", soon ? "stroke-accent" : "stroke-amber")}
        />
      </svg>
      <div>
        <p className="text-xs leading-tight text-muted">
          {left > 0 ? tt("Ranking resets in", "อันดับเริ่มนับใหม่ใน") : tt("This cycle has ended", "จบรอบนี้แล้ว")}
        </p>
        <p className={cn("whitespace-nowrap text-sm font-bold tabular-nums leading-tight", soon ? "text-accent" : "text-ink")}>
          {left === 0
            ? tt("Waiting for the next one", "รอรอบถัดไป")
            : d > 0
              ? tt(`${d}d ${h}h ${m}m`, `${d} วัน ${h} ชม. ${m} นาที`)
              : `${two(h)}:${two(m)}:${two(s)}`}
        </p>
      </div>
    </div>
  );
}
