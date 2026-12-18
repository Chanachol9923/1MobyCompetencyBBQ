"use client";

import { CompetencyRadar, type RadarDatum } from "@/components/charts";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LevelBar, LevelKey, RATING_LEVELS, TargetPill } from "./LevelBar";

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
  color,
}: {
  data: RadarDatum[];
  height?: number;
  label?: string;
  className?: string;
  /** the category's own colour, as on its IDP island (owner, 2026-12-19) */
  color?: string;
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

  const ladder = data.length < 3;

  return (
    <div
      className={cn(
        "relative",
        fill && "flex h-full flex-col justify-center",
        className,
      )}
    >
      <div className={cn("pointer-events-none z-10", ladder ? "mb-5" : "absolute left-0 top-0")}>
        <p className="text-sm text-muted">{label ?? tt("Overall", "ภาพรวม")}</p>
        <ul className="mt-2 space-y-1 text-xs text-muted">
          <li className="flex items-center gap-2">
            {ladder ? (
              <span className="size-0 shrink-0 border-x-[4px] border-t-[6px] border-x-transparent border-t-ink" />
            ) : (
              <span className="size-2 shrink-0 rounded-full bg-line-2" />
            )}
            {t("label.expected")}
          </li>
          <li className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-amber" style={color ? { background: color } : undefined} />
            {t("label.actual")}
          </li>
          {ladder ? (
            <li className="flex items-center gap-2">
              <span className="h-2 w-3 shrink-0 rounded-sm border border-dashed border-[#e24b4a]" />
              {tt("Still to reach", "ระดับที่ยังขาด")}
            </li>
          ) : null}
        </ul>
      </div>
      {ladder ? <FewSkillLadder data={data} color={color} /> : <CompetencyRadar data={data} height={height} color={color} />}
    </div>
  );
}

/**
 * A radar needs three spokes to draw a shape; with one or two competencies it
 * collapses into a line. Instead each competency is a ladder of the four
 * rating levels.
 */
function FewSkillLadder({ data, color }: { data: RadarDatum[]; color?: string }) {
  const { tt } = useT();
  return (
    <div className="flex flex-col gap-7">
      {data.map((d) => {
        // the radar data carries 0 for a competency nobody has scored yet
        const score = d.actual || null;
        const expected = d.expectation;
        return (
          <div
            key={d.skill}
            role="img"
            aria-label={tt(
              `${d.skill}: ${score ?? "not rated"} of expected ${expected}`,
              `${d.skill}: ${score ?? "ยังไม่มีคะแนน"} จากที่คาดหวัง ${expected}`,
            )}
          >
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <span className="truncate text-sm font-bold text-ink">{d.skill}</span>
              <span className="flex shrink-0 items-baseline gap-2 text-xs text-muted">
                <TargetPill score={score} expected={expected} />
                <b className="text-base leading-none tabular-nums text-ink">{score ?? "—"}</b>
              </span>
            </div>
            <LevelBar score={score} expected={expected} color={color} />
          </div>
        );
      })}
      <div className="-mt-3 grid grid-cols-4 gap-1.5 text-center text-[11px] leading-tight text-muted">
        {RATING_LEVELS.map((l, i) => (
          <span key={l.en} className="flex flex-col">
            <b className="font-bold text-ink-2">{i + 1}</b>
            {tt(l.en, l.th)}
          </span>
        ))}
      </div>
    </div>
  );
}
