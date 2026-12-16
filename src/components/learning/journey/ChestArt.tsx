"use client";

import { useId } from "react";

/**
 * The treasure chest. The lid is its own group so it can swing open; `open`
 * only says where it rests, and the light inside shows through the gap.
 */
export function ChestArt({
  open = false,
  dull = false,
  className,
}: {
  open?: boolean;
  /** not earned yet: the same chest without its colours */
  dull?: boolean;
  className?: string;
}) {
  const id = useId();
  const c = dull
    ? { wood: "#d9dde2", shade: "#c3c9d0", band: "#eef0f3", edge: "#aeb6bf", lock: "#f7f8f9", hole: "#98a2ad" }
    : { wood: "#e58a1f", shade: "#b9650d", band: "#ffd45c", edge: "#8a4706", lock: "#fff1b8", hole: "#8a4706" };
  return (
    <svg viewBox="0 0 120 108" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffbe0" />
          <stop offset="1" stopColor="#ffc933" />
        </linearGradient>
      </defs>
      {/* what is inside, seen once the lid is up */}
      <path d="M14 56h92v14H14z" fill="#5b2f05" />
      <g style={{ opacity: open ? 1 : 0, transition: "opacity .25s" }}>
        <path d="M18 60c10-14 22-6 28-10s16-8 26-2 22 0 30 12v8H18z" fill={`url(#${id}l)`} />
        <circle cx="42" cy="55" r="7" fill="#ffe27a" stroke="#e8a400" strokeWidth="2" />
        <circle cx="62" cy="51" r="8" fill="#fff0a8" stroke="#e8a400" strokeWidth="2" />
        <circle cx="82" cy="56" r="7" fill="#ffe27a" stroke="#e8a400" strokeWidth="2" />
      </g>
      {/* the lid */}
      <g
        style={{
          transformBox: "view-box",
          transformOrigin: "60px 54px",
          transform: open ? "translateY(-18px) scaleY(.62)" : "none",
          transition: "transform .5s cubic-bezier(.3,1.5,.5,1)",
        }}
      >
        <path d="M10 56V40C10 22 24 10 42 10h36c18 0 32 12 32 30v16z" fill={c.wood} />
        <path d="M10 46h100v10H10z" fill={c.shade} />
        <path d="M24 56V17c4-4 9-6 14-7v46zM96 56V17c-4-4-9-6-14-7v46z" fill={c.band} />
        <path d="M20 30c3-8 10-13 20-14" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="5" strokeLinecap="round" />
      </g>
      {/* the box */}
      <path d="M10 58h100v34c0 6-4 10-10 10H20c-6 0-10-4-10-10z" fill={c.wood} />
      <path d="M10 88h100v4c0 6-4 10-10 10H20c-6 0-10-4-10-10z" fill={c.shade} />
      <path d="M24 58h14v44H24zM82 58h14v44H82z" fill={c.band} />
      <path d="M10 58h100v5H10z" fill={c.edge} opacity=".35" />
      <rect x="49" y="50" width="22" height="26" rx="5" fill={c.lock} stroke={c.edge} strokeOpacity=".35" strokeWidth="2" />
      <circle cx="60" cy="61" r="3.6" fill={c.hole} />
      <path d="M58.4 62h3.2l1.4 8h-6z" fill={c.hole} />
    </svg>
  );
}
