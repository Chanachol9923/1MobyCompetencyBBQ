"use client";

export const SPARK_COLORS = ["#ffd23f", "#ff8a1f", "#ff5a00", "#fff3a6"];
export const ICE_COLORS = ["#ffffff", "#bfe6ff", "#7cc8ff", "#e6f7ff"];

/** a short-lived element on top of everything, outside React (the tail, the landing) */
export function spawnFixed(className: string, style: Record<string, string>, ms: number) {
  const el = document.createElement("span");
  el.className = `pointer-events-none fixed z-[110] ${className}`;
  Object.assign(el.style, style);
  for (const [k, v] of Object.entries(style)) if (k.startsWith("--")) el.style.setProperty(k, v);
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), ms);
}

/** sparks and a ring where a flame lands */
export function landingBurst(x: number, y: number, colors: string[], scale = 1) {
  const ring = 56 * scale;
  spawnFixed(
    "animate-streak-ring rounded-full border-[3px]",
    { left: `${x - ring / 2}px`, top: `${y - ring / 2}px`, width: `${ring}px`, height: `${ring}px`, borderColor: colors[0] },
    900,
  );
  const sparks = Math.round(12 * scale);
  for (let i = 0; i < sparks; i++) {
    const a = (i / sparks) * Math.PI * 2;
    const d = (34 + (i % 3) * 12) * scale;
    spawnFixed(
      "animate-streak-spark rounded-full",
      {
        left: `${x}px`,
        top: `${y}px`,
        width: "6px",
        height: "6px",
        background: colors[i % colors.length],
        boxShadow: `0 0 8px ${colors[i % colors.length]}`,
        "--dx": `${Math.cos(a) * d}px`,
        "--dy": `${Math.sin(a) * d}px`,
      },
      900,
    );
  }
}
