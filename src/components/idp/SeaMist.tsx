import type { CSSProperties } from "react";

/** Wide, faint banks of mist: left %, top %, width %, height %, seconds for one pass, delay. */
const BANKS: [number, number, number, number, number, number][] = [
  [-10, 8, 60, 34, 70, 0],
  [45, 40, 65, 38, 90, -30],
  [-5, 66, 55, 30, 80, -55],
];

/**
 * Thin mist drifting slowly over the sea and the islands (owner, 2026-12-20:
 * "thin mist floating about the screen, to give it life"). Soft radial washes
 * only, no filter, so it costs next to nothing; it never takes a press, and it
 * stands still with reduced motion and on the light look.
 */
export function SeaMist() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[6] overflow-hidden">
      {BANKS.map(([x, y, w, h, dur, d], i) => (
        <span
          key={i}
          className="sea-mist absolute block rounded-full"
          style={
            {
              left: `${x}%`,
              top: `${y}%`,
              width: `${w}%`,
              height: `${h}%`,
              background: "radial-gradient(closest-side, rgb(255 255 255 / .32), rgb(255 255 255 / .15) 55%, transparent)",
              "--dur": `${dur}s`,
              animationDelay: `${d}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
