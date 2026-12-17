import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

const PUFFS: [number, number, number][] = Array.from({ length: 26 }, (_, i) => [
  Math.round(55 + Math.sin(i * 2.4) * 74),
  Math.round(-20 + i * 26.5),
  Math.round(46 + Math.cos(i * 1.7) * 14),
]);
const LOW: [number, number, number][] = [[0, 620, 54], [46, 596, 66], [98, 618, 60], [150, 600, 48], [24, 6, 40], [70, -10, 52], [118, 10, 38]];

/** A bank of cloud: the whole height between two lands, or only over and under when it passes by close. */
export function CloudBank({ low, className, style }: { low?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 110 620" preserveAspectRatio="xMidYMid slice" aria-hidden className={cn("overflow-visible", className)} style={style}>
      {/* shade first and light over it, so the whole bank reads as one soft body */}
      {[["#b9c8dc", 14], ["#dde6f0", 6], ["#f8fbfe", -5]].map(([fill, dy]) =>
        (low ? LOW : PUFFS).map(([x, y, r]) => <circle key={`${fill}-${x}-${y}`} cx={x} cy={y + Number(dy)} r={fill === "#f8fbfe" ? r - 8 : r} fill={String(fill)} />),
      )}
    </svg>
  );
}
