"use client";

import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** the rating scale (brief-06, 1.2 Rating Scale 1-4) */
export const RATING_LEVELS = [
  { en: "Unacceptable", th: "ต้องปรับปรุงเร่งด่วน" },
  { en: "Needs improvement", th: "ต้องพัฒนา" },
  { en: "Meets", th: "ทำได้ตามมาตรฐาน" },
  { en: "Exceeds", th: "เกินความคาดหวัง" },
] as const;

/**
 * One competency as the four rating levels: the levels reached are filled, the
 * ones still missing up to the expected level are dashed red, and a marker sits
 * over the expected one. Scores are whole levels, so the bar is too.
 */
export function LevelBar({
  score,
  expected,
  className,
  color,
}: {
  score: number | null;
  expected: number;
  className?: string;
  /** the category's own colour, as on its IDP island; amber without one */
  color?: string;
}) {
  return (
    <div className="grid grid-cols-4 gap-1.5" aria-hidden>
      {RATING_LEVELS.map((_, i) => {
        const n = i + 1;
        const reached = score !== null && n <= score;
        const missing = score !== null && !reached && n <= expected;
        return (
          <div key={n} className="relative">
            {n === expected ? (
              <span className="absolute -top-2 left-1/2 size-0 -translate-x-1/2 border-x-[5px] border-t-[6px] border-x-transparent border-t-ink" />
            ) : null}
            <div
              className={cn(
                "h-4 rounded transition-colors duration-300",
                reached
                  ? !color && "bg-amber"
                  : missing
                    ? "border-[1.5px] border-dashed border-[#e24b4a] bg-heat-bad/60"
                    : "bg-surface",
                className,
              )}
              style={reached && color ? { background: color } : undefined}
            />
          </div>
        );
      })}
    </div>
  );
}

/** "On target" / "1 below", for one competency. */
export function TargetPill({ score, expected }: { score: number | null; expected: number }) {
  const { tt } = useT();
  if (score === null) {
    return <span className="text-[11px] text-muted">{tt("Not rated", "ยังไม่มีคะแนน")}</span>;
  }
  const missing = expected - score;
  return (
    <span
      className={cn(
        "whitespace-nowrap rounded-full px-2 py-px text-[11px] font-semibold",
        missing > 0 ? "bg-heat-bad text-[#a3172b]" : "bg-heat-good text-[#00720e]",
      )}
    >
      {missing > 0
        ? tt(`${missing} below`, `ขาด ${missing} ระดับ`)
        : missing < 0
          ? tt(`${-missing} above`, `เกิน ${-missing} ระดับ`)
          : tt("On target", "ถึงเป้า")}
    </span>
  );
}

/** What the marker and the two fills mean. */
export function LevelKey({ className }: { className?: string }) {
  const { t, tt } = useT();
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted", className)}>
      <li className="flex items-center gap-1.5">
        <span className="size-0 border-x-[4px] border-t-[6px] border-x-transparent border-t-ink" />
        {t("label.expected")}
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-2 w-3 rounded-sm bg-amber" />
        {tt("Level reached", "ระดับที่ได้")}
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-2 w-3 rounded-sm border border-dashed border-[#e24b4a]" />
        {tt("Still to reach", "ระดับที่ยังขาด")}
      </li>
    </ul>
  );
}
