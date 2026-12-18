import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** The Learning overview's colours: green all done, amber some, red none yet. */
const tone = (done: number, total: number) => (total > 0 && done >= total ? "#12a150" : done > 0 ? "#f5a524" : "#e5484d");

/**
 * "2/4" on the map (owner, 2026-12-18: make it stand out): a ring that fills
 * in the overview's colours, then the count in big type with the total small.
 */
export function Tally({ done, total, label, className }: { done: number; total: number; label: string; className?: string }) {
  if (!total) return null;
  const whole = done >= total;
  const color = tone(done, total);
  const R = 9;
  const C = 2 * Math.PI * R;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white py-1 pl-1 pr-2.5 text-ink ring-1 ring-black/10", className)}>
      <svg viewBox="0 0 24 24" className="size-6 shrink-0 -rotate-90" aria-hidden>
        <circle cx="12" cy="12" r={R} fill="none" stroke="#e8ebef" strokeWidth="4" />
        <circle cx="12" cy="12" r={R} fill={whole ? color : "none"} stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(done / total) * C} ${C}`} />
        {whole ? (
          <g transform="rotate(90 12 12)">
            <Check x={6} y={6} width={12} height={12} color="#fff" strokeWidth={4} />
          </g>
        ) : null}
      </svg>
      <span className="text-[17px] font-extrabold leading-none tabular-nums">
        <span className="sr-only">{label} </span>
        {done}
        <span className="text-xs font-bold text-muted">/{total}</span>
      </span>
    </span>
  );
}
