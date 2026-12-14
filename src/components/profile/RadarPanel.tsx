"use client";

import { CompetencyRadar, type RadarDatum } from "@/components/charts";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Radar chart with the "Over-all" caption and the
 * Expectation / Employee Skill Point legend pinned top-left (as per Figma).
 * Spokes are only ever the competencies the person is assessed on.
 */
export function RadarPanel({
  data,
  height = 280,
  label,
  className,
  fill = false,
}: {
  data: RadarDatum[];
  height?: number;
  label?: string;
  className?: string;
  /** stretch to the container height and centre the chart inside it */
  fill?: boolean;
}) {
  const { t, tt } = useT();

  if (data.length === 0) {
    return (
      <div
        className={cn(
          "grid place-items-center text-center",
          fill && "h-full",
          className,
        )}
        style={{ minHeight: height }}
      >
        <p className="max-w-[220px] text-xs text-muted">
          {tt(
            "Not assessed on this competency group.",
            "ไม่ได้ถูกประเมินในกลุ่มสมรรถนะนี้",
          )}
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative",
        fill && "flex h-full flex-col justify-center",
        className,
      )}
    >
      <div className="pointer-events-none absolute left-0 top-0 z-10">
        <p className="text-sm text-muted">{label ?? tt("Overall", "ภาพรวม")}</p>
        <ul className="mt-2 space-y-1 text-xs text-muted">
          <li className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-line-2" />
            {t("label.expected")}
          </li>
          <li className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-amber" />
            {t("label.actual")}
          </li>
        </ul>
      </div>
      {data.length < 3 ? <FewSkillBars data={data} height={height} /> : <CompetencyRadar data={data} height={height} />}
    </div>
  );
}

/** the rating scale's top (brief-06, 1.2 Rating Scale 1-4) */
const SCALE_MAX = 4;

/**
 * A radar needs three spokes to draw a shape; with one or two competencies it
 * collapses into a line. Side-by-side bars say the same thing plainly:
 * the expected level next to the current score, on the 1-4 scale.
 */
function FewSkillBars({ data, height }: { data: RadarDatum[]; height: number }) {
  const { tt } = useT();
  const pct = (v: number) => `${(Math.max(0, Math.min(SCALE_MAX, v)) / SCALE_MAX) * 100}%`;
  return (
    <div className="flex flex-col pt-16" style={{ height }} role="img" aria-label={data.map((d) => tt(`${d.skill}: ${d.actual} of expected ${d.expectation}`, `${d.skill}: ${d.actual} จากที่คาดหวัง ${d.expectation}`)).join(", ")}>
      <div className="relative ml-6 flex-1">
        {/* the 1-4 grid */}
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: pct(n) }}>
            <span className="absolute -left-6 -top-2 w-4 text-right text-[10px] tabular-nums text-muted">{n}</span>
          </div>
        ))}
        <div className="absolute inset-x-0 bottom-0 border-t border-line-2" />
        <div className="relative flex h-full items-end justify-around px-4">
          {data.map((d) => (
            <div key={d.skill} className="flex h-full items-end gap-1.5">
              <Bar value={d.expectation} height={pct(d.expectation)} className="bg-line-2 text-muted" />
              <Bar value={d.actual} height={pct(d.actual)} className="bg-amber text-[#b86e00]" />
            </div>
          ))}
        </div>
      </div>
      <div className="ml-6 flex justify-around px-4 pt-2">
        {data.map((d) => (
          <span key={d.skill} className="max-w-[45%] truncate text-center text-xs font-medium text-ink">
            {d.skill}
          </span>
        ))}
      </div>
    </div>
  );
}

function Bar({ value, height, className }: { value: number; height: string; className: string }) {
  return (
    <div className="relative flex h-full w-9 items-end sm:w-11">
      <div
        className={cn("relative w-full rounded-t-md transition-[height] duration-500 ease-out", className.split(" ")[0])}
        style={{ height }}
      >
        <span className={cn("absolute inset-x-0 -top-5 text-center text-xs font-bold tabular-nums", className.split(" ").slice(1).join(" "))}>
          {value || "—"}
        </span>
      </div>
    </div>
  );
}
