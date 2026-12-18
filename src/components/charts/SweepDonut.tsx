"use client";

import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "@/lib/motion";
import { AnimatedNumber } from "@/components/ui";
import type { DonutSlice } from "./index";

/**
 * A ring whose slices sweep round from the top when it first shows, and slide to
 * their new sizes when the data changes (owner, 2026-12-18: "nice animation"),
 * so a new category grows out of the last one instead of being swapped in.
 */
export function SweepDonut({
  data,
  total,
  totalLabel,
  size = 140,
  dark = false,
}: {
  data: DonutSlice[];
  total: number;
  totalLabel: string;
  size?: number;
  dark?: boolean;
}) {
  const target = data.map((d) => d.value);
  const [shown, setShown] = useState<number[]>(() => target.map(() => 0));
  const now = useRef(shown);
  const key = target.join(",");

  useEffect(() => {
    const from = now.current.length === target.length ? now.current : target.map(() => 0);
    if (reducedMotion()) {
      now.current = target;
      setShown(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const ms = 760;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const next = target.map((v, i) => from[i]! + (v - from[i]!) * e);
      now.current = next;
      setShown(next);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const r = 40;
  const stroke = 15;
  const c = 2 * Math.PI * r;
  const sum = Math.max(1, target.reduce((a, b) => a + b, 0));
  const gap = shown.filter((v) => v > 0).length > 1 ? 0.6 : 0;
  let at = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke={dark ? "rgb(255 255 255 / .12)" : "var(--color-line)"} strokeWidth={stroke} />
        {data.map((d, i) => {
          const len = (shown[i]! / sum) * c;
          const seg = Math.max(0, len - gap);
          const el = (
            <circle
              key={d.name}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={d.color}
              strokeWidth={stroke}
              strokeDasharray={`${seg} ${c}`}
              strokeDashoffset={-at}
            >
              <title>{`${d.name}: ${d.value}`}</title>
            </circle>
          );
          at += len;
          return el;
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <span className={`text-[10px] font-medium ${dark ? "text-white/70" : "text-muted"}`}>{totalLabel}</span>
        <AnimatedNumber value={total} duration={700} className={`text-2xl font-bold tabular-nums ${dark ? "text-white" : "text-ink"}`} />
      </div>
    </div>
  );
}
