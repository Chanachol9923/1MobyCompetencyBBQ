"use client";

import { Progress } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  VERDICT_ORDER,
  definitionOf,
  formatGap,
  nameOf,
  type GapRow,
} from "./gap";
import { VerdictDot, useVerdictLabel } from "./VerdictPill";

/**
 * "Skills / Self / Manager / Expectation" list used on the dashboard and Team
 * Profile. The Figma shows a single value — the 180° model needs both halves,
 * so self and manager sit side by side with the gap verdict next to them.
 *
 * A dash means the database has no score from that side yet; it is never a
 * zero, and a competency the role is not assessed on never reaches this list
 * because the gap engine dropped it.
 */
export function SkillPointsList({
  rows,
  className,
  compact = false,
  showSelf = true,
  fill = false,
  color,
}: {
  rows: GapRow[];
  /** the category's own colour, as on its IDP island */
  color?: string;
  className?: string;
  compact?: boolean;
  showSelf?: boolean;
  /** stretch to the container height so rows share it evenly with a chart */
  fill?: boolean;
}) {
  const { t, tt, lang } = useT();
  const verdictLabel = useVerdictLabel();
  const text = compact ? "text-[11px]" : "text-xs";
  const head = compact ? "text-[10px]" : "text-xs";
  const dash = "—";

  return (
    <div className={cn("flex min-w-0 flex-col", fill && "h-full", className)}>
      <div
        className={cn(
          "flex items-center gap-2 border-b border-line/70 pb-2 text-muted",
          head,
        )}
      >
        <span className="flex-1">{t("label.skills")}</span>
        {showSelf ? (
          <span className="w-10 shrink-0 text-center">{t("mode.self")}</span>
        ) : null}
        <span className="w-14 shrink-0 text-center">
          {tt("Manager", "หัวหน้า")}
        </span>
        <span className="w-16 shrink-0 text-center">{t("label.expected")}</span>
      </div>

      <ul
        className={cn(
          "mt-3",
          // spread rows to the panel's height only when there are enough of
          // them; two rows pushed to the top and bottom read as unrelated
          fill && rows.length >= 4
            ? "flex flex-1 flex-col justify-between gap-3"
            : compact
              ? "space-y-2.5"
              : "space-y-3.5",
        )}
      >
        {rows.map((r) => (
          <li key={r.competencyId}>
            <div className="flex items-center gap-2">
              <span className="size-2 shrink-0 rounded-full bg-muted" />
              <span
                className={cn("min-w-0 flex-1 truncate text-ink", text)}
                title={definitionOf(r, lang)}
              >
                {nameOf(r, lang)}
              </span>
              {showSelf ? (
                <span className={cn("w-10 shrink-0 text-center text-muted", text)}>
                  {r.self ?? dash}
                </span>
              ) : null}
              <span
                className={cn("w-14 shrink-0 text-center font-bold text-ink", text)}
              >
                {r.manager ?? dash}
              </span>
              <span className="flex w-16 shrink-0 justify-center">
                <span
                  className={cn("rounded-md bg-surface px-3 py-0.5 text-muted", text)}
                >
                  {r.expected}
                </span>
              </span>
            </div>

            <div className="mt-1.5 flex items-center gap-2">
              <Progress
                className="min-w-0 flex-1"
                tone="amber"
                color={color}
                value={((r.score ?? 0) / 4) * 100}
              />
              <span
                className={cn(
                  "w-8 shrink-0 text-right tabular-nums",
                  compact ? "text-[10px]" : "text-[11px]",
                  r.gap < 0 ? "text-accent" : "text-muted",
                )}
                title={t("label.gap")}
              >
                {r.score === null ? dash : formatGap(r.gap)}
              </span>
              <span className="flex w-3 shrink-0 justify-center">
                {r.score === null ? null : <VerdictDot verdict={r.verdict} />}
              </span>
            </div>
          </li>
        ))}

        {rows.length === 0 ? (
          <li className={cn("py-6 text-center text-muted", text)}>
            {tt(
              "Not assessed on this competency group.",
              "ไม่ได้ถูกประเมินในกลุ่มสมรรถนะนี้",
            )}
          </li>
        ) : null}
      </ul>

      {/* the dots carry the verdict, so the key has to be on the card */}
      {rows.length ? (
        <ul
          className={cn(
            "mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line/70 pt-2 text-muted",
            compact ? "text-[9px]" : "text-[10px]",
          )}
        >
          {VERDICT_ORDER.map((v) => (
            <li key={v} className="flex items-center gap-1.5">
              <VerdictDot verdict={v} className="size-2" />
              {verdictLabel(v)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
