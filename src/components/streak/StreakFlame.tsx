"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

export type FlameLook = "fire" | "ice" | "stone" | "ember";

/** outer flame and inner core, a little asymmetric so it reads as alive */
const OUTER =
  "M32 3C35 17 47 23 52 36C57 49 54 64 46 72C41 77 36 79 32 79C21 79 11 70 11 56C11 44 17 37 21 29C22 36 25 40 29 41C26 30 28 15 32 3Z";
const INNER =
  "M33 38C36 46 43 51 43 61C43 70 38 76 32 76C26 76 21 71 21 63C21 56 25 52 27 46C28 50 30 52 32 52C31 47 31 43 33 38Z";

const PALETTE: Record<FlameLook, { outer: [string, string]; inner: [string, string] }> = {
  fire: { outer: ["#ffb02e", "#ff4d00"], inner: ["#fff3a6", "#ffb21f"] },
  ember: { outer: ["#d6d3d1", "#a8a29e"], inner: ["#f5f5f4", "#d6d3d1"] },
  ice: { outer: ["#c9f0ff", "#3ea6f5"], inner: ["#ffffff", "#a5dcff"] },
  stone: { outer: ["#a8a29e", "#57534e"], inner: ["#d6d3d1", "#8a8580"] },
};

/**
 * The streak flame. `fire` flickers when `alive`; `ice` sits in a block of ice
 * with a glint; `stone` is grey and speckled; `ember` is the quiet grey of a
 * fire still waiting for today.
 */
export function StreakFlame({
  look = "fire",
  size = 64,
  alive = true,
  bare = false,
  className,
}: {
  look?: FlameLook;
  size?: number;
  alive?: boolean;
  /** just the flame: no block of ice around a frozen one */
  bare?: boolean;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const p = PALETTE[look];
  const flicker = alive && look === "fire";
  return (
    <span className={cn("relative inline-block", className)} style={{ width: size, height: size * 1.25 }}>
      {look === "ice" && !bare ? (
        <span
          aria-hidden
          className="absolute -inset-[14%] overflow-hidden rounded-[28%] border-2 border-white/80 bg-gradient-to-br from-[#e6f7ff]/80 via-[#bfe6ff]/50 to-[#8fcff7]/60 shadow-[inset_0_0_18px_rgba(255,255,255,.7),0_6px_18px_rgba(62,166,245,.35)]"
        >
          <span className="animate-streak-glint absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/70 to-transparent" />
        </span>
      ) : null}
      <svg viewBox="0 0 64 82" width={size} height={size * 1.25} className="relative block overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={`${id}o`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={p.outer[0]} />
            <stop offset="1" stopColor={p.outer[1]} />
          </linearGradient>
          <linearGradient id={`${id}i`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={p.inner[0]} />
            <stop offset="1" stopColor={p.inner[1]} />
          </linearGradient>
          {look === "fire" ? (
            <filter id={`${id}g`} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3.5" />
            </filter>
          ) : null}
        </defs>
        {look === "fire" ? (
          <path d={OUTER} fill="#ff8a1f" opacity="0.45" filter={`url(#${id}g)`} className={flicker ? "animate-flame" : undefined} />
        ) : null}
        <g className={flicker ? "animate-flame" : undefined}>
          <path d={OUTER} fill={`url(#${id}o)`} />
          <path d={INNER} fill={`url(#${id}i)`} className={flicker ? "animate-flame-inner" : undefined} />
          {look === "stone" ? (
            <g fill="#44403c" opacity="0.35">
              <circle cx="24" cy="58" r="1.6" />
              <circle cx="38" cy="47" r="1.2" />
              <circle cx="41" cy="65" r="1.8" />
              <circle cx="29" cy="34" r="1.1" />
              <circle cx="20" cy="47" r="1" />
            </g>
          ) : null}
          {look === "ice" ? (
            <path d="M24 30C22 36 21 42 22 48" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity="0.8" />
          ) : null}
        </g>
      </svg>
    </span>
  );
}
