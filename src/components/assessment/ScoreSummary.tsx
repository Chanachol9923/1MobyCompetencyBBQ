"use client";

import { Pill } from "@/components/ui";
import { formatGap } from "@/components/profile/gap";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { groupDictKey, type ScoreSummary as Summary } from "./lib";

/**
 * The overall score beside the groups it is made of. Every competency counts
 * the same, so the overall score is a plain average; each group's bar carries a
 * tick at the level expected of this career role. The hub and the result step
 * both show this one block.
 */
export function ScoreSummary({ summary }: { summary: Summary }) {
  const { t, tt } = useT();
  const { total, expected, gap, rated, count, sum, groups } = summary;

  return (
    <div>
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-[220px_1fr] md:items-center">
        <div>
          <p className="text-xs text-muted">{tt("Overall score", "คะแนนรวม")}</p>
          <p className="mt-0.5 text-5xl font-bold tabular-nums text-brand">
            {total === null ? "—" : total.toFixed(2)}
            <span className="text-lg font-medium text-muted"> / 4</span>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span>
              {t("label.expected")}{" "}
              <b className="tabular-nums text-ink">
                {expected === null ? "—" : expected.toFixed(2)}
              </b>
            </span>
            {gap === null ? null : (
              <Pill tone={gap < 0 ? "warn" : "success"}>
                {t("label.gap")} {formatGap(gap)}
              </Pill>
            )}
          </div>
        </div>

        <ul className="space-y-4 md:border-l md:border-line/70 md:pl-10">
          {groups.map((g) => (
            <li key={g.group}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 font-medium text-ink">
                  {t(groupDictKey(g.group))}{" "}
                  <span className="whitespace-nowrap text-xs font-normal text-muted">
                    {tt(
                      `${g.count} ${g.count === 1 ? "competency" : "competencies"}`,
                      `${g.count} ข้อ`,
                    )}
                  </span>
                </span>
                <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted">
                  <b className="text-sm text-ink">
                    {g.score === null ? "—" : g.score.toFixed(2)}
                  </b>
                  {g.expected === null
                    ? null
                    : ` · ${tt("expected", "คาดหวัง")} ${g.expected.toFixed(2)}`}
                </span>
              </div>
              <div className="relative mt-2 h-2 rounded-full bg-surface">
                <div
                  className={cn(
                    "h-full rounded-full transition-[width] duration-500 ease-out",
                    g.score !== null && g.expected !== null && g.score < g.expected
                      ? "bg-amber"
                      : "bg-success",
                  )}
                  style={{ width: `${((g.score ?? 0) / 4) * 100}%` }}
                />
                {g.expected === null ? null : (
                  <span
                    aria-hidden
                    className="absolute -inset-y-1 w-[3px] -translate-x-1/2 rounded-full bg-ink ring-2 ring-white"
                    style={{ left: `${(g.expected / 4) * 100}%` }}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-muted">
        <p className="break-words">
          {rated === 0
            ? tt("Nothing has been rated yet.", "ยังไม่ได้ให้คะแนน")
            : rated < count
              ? tt(
                  `Average of the ${rated} rated so far, out of ${count} competencies.`,
                  `ค่าเฉลี่ยของ ${rated} ข้อที่ให้คะแนนแล้ว จากทั้งหมด ${count} สมรรถนะ`,
                )
              : tt(
                  `Average of all ${count} competencies: ${sum} ÷ ${count}. Each one counts the same.`,
                  `ค่าเฉลี่ยของทั้ง ${count} สมรรถนะ: ${sum} ÷ ${count} ทุกข้อนับเท่ากัน`,
                )}
        </p>
        <p className="flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-[3px] rounded-full bg-ink" />
          {t("label.expected")}
        </p>
      </div>
    </div>
  );
}
