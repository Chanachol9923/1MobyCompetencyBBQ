"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Expand } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  LEVEL_DESC_EN,
  parseBehavior,
  pick,
  type CompetencyQuestion,
  type LevelDetail,
} from "./lib";

const SCORES = [1, 2, 3, 4] as const;

/**
 * One competency as a row of the group's list: the name on the left, a small
 * 1–4 scale on the right (below it on a phone), and one fixed-height line
 * naming the chosen level. The rubric for all four levels opens only on
 * request, so nothing on the page moves while someone rates.
 *
 * The expected level is deliberately not shown here: people rated towards the
 * marker instead of against the descriptions. It appears in the result.
 */
export function CompetencyRatingCard({
  index,
  competency,
  value,
  onChange,
  readOnly = false,
}: {
  index: number;
  competency: CompetencyQuestion;
  value?: number;
  onChange: (rating: number) => void;
  readOnly?: boolean;
}) {
  const { t, tt, lang } = useT();
  const [open, setOpen] = useState(false);

  const name = pick(lang, competency.nameEn, competency.nameTh);
  const definition = pick(lang, competency.definitionEn ?? "", competency.definitionTh);

  const levelOf = (score: number): LevelDetail =>
    competency.levels.find((l) => l.score === score) ?? {
      score,
      labelEn: "",
      labelTh: "",
      descEn: null,
      descTh: null,
      behaviorEn: null,
      behaviorTh: null,
    };
  const labelOf = (score: number) => {
    const level = levelOf(score);
    return pick(lang, level.labelEn || t(`rating.${score}`), level.labelTh);
  };

  return (
    <div className="px-4 py-4 sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-6">
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold leading-snug text-ink">
            <span className="mr-1.5 tabular-nums text-muted">{index}.</span>
            {name}
          </h3>
          {definition ? (
            <p className="mt-0.5 line-clamp-2 break-words text-xs leading-relaxed text-muted" title={definition}>
              {definition}
            </p>
          ) : null}
        </div>

        <div
          role="radiogroup"
          aria-label={tt(`Rate ${name} from 1 to 4`, `ให้คะแนน ${name} ตั้งแต่ 1 ถึง 4`)}
          className="grid shrink-0 grid-cols-4 gap-1.5 sm:w-48"
        >
          {SCORES.map((score) => {
            const selected = value === score;
            return (
              <button
                key={score}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${score} — ${labelOf(score)}`}
                title={labelOf(score)}
                disabled={readOnly}
                onClick={() => !readOnly && onChange(score)}
                className={cn(
                  "h-10 rounded-md text-sm font-semibold tabular-nums transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                  selected
                    ? "bg-brand text-white"
                    : "bg-white text-ink ring-1 ring-line hover:bg-surface",
                  readOnly && "cursor-default",
                )}
              >
                {score}
              </button>
            );
          })}
        </div>
      </div>

      {/* one line, always there, so choosing a level never pushes the page */}
      <div className="mt-2 flex h-5 items-center justify-between gap-3 text-xs">
        <span className="min-w-0 truncate">
          {value ? (
            <>
              <b className="font-semibold text-brand">{tt(`Level ${value}`, `ระดับ ${value}`)}</b>
              <span className="text-muted"> · {labelOf(value)}</span>
            </>
          ) : (
            <span className="text-line-2">{tt("Not rated yet", "ยังไม่ได้ให้คะแนน")}</span>
          )}
        </span>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="inline-flex shrink-0 items-center gap-0.5 font-medium text-brand hover:text-brand-dark max-lg:min-h-11"
        >
          {tt("What each level means", "เกณฑ์แต่ละระดับ")}
          <ChevronDown size={13} className={cn("transition-transform", open && "rotate-180")} />
        </button>
      </div>

      <Expand open={open}>
        <ol className="mt-2 space-y-2 rounded-lg bg-surface/60 p-3 text-xs leading-relaxed">
          {SCORES.map((score) => {
            const level = levelOf(score);
            const description = pick(lang, level.descEn || LEVEL_DESC_EN[score] || "", level.descTh);
            const example =
              parseBehavior(lang === "th" ? level.behaviorTh : level.behaviorEn).example ||
              parseBehavior(level.behaviorTh).example;
            return (
              <li key={score} className={cn("flex gap-2.5", value === score && "text-ink")}>
                <span
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded text-[11px] font-semibold",
                    value === score ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-line",
                  )}
                >
                  {score}
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-ink">{labelOf(score)}</p>
                  {description ? <p className="whitespace-pre-line break-words text-muted">{description}</p> : null}
                  {example ? (
                    <p className="mt-0.5 whitespace-pre-line break-words text-muted">
                      <span className="font-medium text-ink">{tt("Example: ", "ตัวอย่าง: ")}</span>
                      {example}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </Expand>
    </div>
  );
}
