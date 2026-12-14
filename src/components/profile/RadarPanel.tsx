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
            <span className="size-2 shrink-0 rounded-full bg-amber" />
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
      {ladder ? <FewSkillLadder data={data} height={height} /> : <CompetencyRadar data={data} height={height} />}
    </div>
  );
}

/** the rating scale (brief-06, 1.2 Rating Scale 1-4) */
const LEVELS = [
  { en: "Unacceptable", th: "ต่ำกว่ามาตรฐาน" },
  { en: "Needs improvement", th: "ต้องพัฒนา" },
  { en: "Meets", th: "ตามมาตรฐาน" },
  { en: "Exceeds", th: "เกินความคาดหวัง" },
] as const;

/**
 * A radar needs three spokes to draw a shape; with one or two competencies it
 * collapses into a line. Instead each competency is a ladder of the four
 * rating levels: the levels reached are filled, the ones still missing up to
 * the expected level are dashed red, and a marker sits over the expected one.
 */
function FewSkillLadder({ data, height }: { data: RadarDatum[]; height: number }) {
  const { tt } = useT();
  return (
    <div className="flex flex-col gap-7">
      {data.map((d) => {
        const score = Math.round(d.actual) || 0;
        const expected = Math.round(d.expectation) || 0;
        const gap = expected - score;
        return (
          <div
            key={d.skill}
            role="img"
            aria-label={tt(
              `${d.skill}: ${score || "not rated"} of expected ${expected}`,
              `${d.skill}: ${score || "ยังไม่มีคะแนน"} จากที่คาดหวัง ${expected}`,
            )}
          >
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <span className="truncate text-sm font-bold text-ink">{d.skill}</span>
              <span className="shrink-0 text-xs text-muted">
                <span className="text-base font-bold text-ink tabular-nums">{score || "—"}</span>
                {" / "}
                {expected}
                {score && gap > 0 ? (
                  <span className="ml-2 rounded-full bg-heat-bad px-2 py-px text-[11px] font-semibold text-[#a3172b]">
                    {tt(`${gap} below`, `ขาด ${gap} ระดับ`)}
                  </span>
                ) : score && gap <= 0 ? (
                  <span className="ml-2 rounded-full bg-heat-good px-2 py-px text-[11px] font-semibold text-[#00720e]">
                    {tt("On target", "ถึงเป้า")}
                  </span>
                ) : null}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {LEVELS.map((_, i) => {
                const n = i + 1;
                const reached = n <= score;
                const missing = !reached && n <= expected && score > 0;
                return (
                  <div key={n} className="relative">
                    {n === expected ? (
                      <span
                        className="absolute -top-2.5 left-1/2 size-0 -translate-x-1/2 border-x-[5px] border-t-[6px] border-x-transparent border-t-ink"
                        aria-hidden
                      />
                    ) : null}
                    <div
                      className={cn(
                        "h-4 rounded transition-colors duration-300",
                        reached
                          ? "bg-amber"
                          : missing
                            ? "border-[1.5px] border-dashed border-[#e24b4a] bg-heat-bad/60"
                            : "bg-surface",
                      )}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="-mt-3 grid grid-cols-4 gap-1.5 text-center text-[11px] leading-tight text-muted">
        {LEVELS.map((l, i) => (
          <span key={l.en} className="flex flex-col">
            <b className="font-bold text-ink-2">{i + 1}</b>
            {tt(l.en, l.th)}
          </span>
        ))}
      </div>
    </div>
  );
}
