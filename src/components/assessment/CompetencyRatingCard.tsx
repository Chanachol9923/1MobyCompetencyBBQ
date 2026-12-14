"use client";

import { useState } from "react";
import { ChevronDown, Target } from "lucide-react";
import { Card, Expand } from "@/components/ui";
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
 * One competency, rated on a compact 1–4 scale.
 *
 * Rating tools (Lattice, Culture Amp, survey-design guidance) keep the scale
 * itself small and labelled, and show the long rubric text for one level at a
 * time. Four full descriptions side by side made every competency a wall of
 * text, so only the level being looked at — hovered, chosen, or else the
 * expected one — is described below the scale. Indicators and worked examples
 * stay behind a disclosure.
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
  const [hovered, setHovered] = useState<number | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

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

  // the level the description panel talks about
  const shown = hovered ?? value ?? competency.expected ?? null;
  const shownLevel = shown ? levelOf(shown) : null;
  const shownDescription = shownLevel
    ? pick(lang, shownLevel.descEn || LEVEL_DESC_EN[shown!] || "", shownLevel.descTh)
    : "";
  const thai = parseBehavior(shownLevel?.behaviorTh ?? null);
  const english = parseBehavior(shownLevel?.behaviorEn ?? null);
  const source = lang === "th" ? thai : english;
  const bullets = source.bullets;
  const example = source.example || thai.example;
  const indicators = lang === "en" ? competency.indicatorsEn : [];
  const subTh = lang === "th" ? competency.subTh : null;
  const hasMore = bullets.length > 0 || Boolean(example) || indicators.length > 0 || Boolean(subTh);

  const panelTitle =
    hovered && hovered !== value
      ? tt(`Level ${shown}`, `ระดับ ${shown}`)
      : value
        ? tt(`Your rating · level ${shown}`, `คะแนนที่เลือก · ระดับ ${shown}`)
        : tt(`Expected for your role · level ${shown}`, `ระดับที่คาดหวังสำหรับบทบาทนี้ · ระดับ ${shown}`);

  return (
    <Card className="p-5 lg:p-6">
      <div className="flex gap-3">
        <span
          className={cn(
            "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-sm font-medium",
            value ? "bg-brand text-white" : "bg-surface text-muted ring-1 ring-line",
          )}
        >
          {index}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="text-lg font-bold text-ink">{name}</h3>
            {competency.expected ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted">
                <Target size={12} className="text-[#b57408]" />
                {t("label.expected")}: <b className="text-ink">{competency.expected}</b> / 4
              </span>
            ) : null}
          </div>

          {definition ? (
            <p className="mt-1 line-clamp-2 break-words text-sm leading-relaxed text-muted" title={definition}>
              {definition}
            </p>
          ) : null}

          <fieldset className="mt-4">
            <legend className="sr-only">
              {tt(`Rate ${name} from 1 to 4`, `ให้คะแนน ${name} ตั้งแต่ 1 ถึง 4`)}
            </legend>
            <div
              className="grid grid-cols-4 gap-1.5 rounded-xl bg-surface p-1.5"
              onMouseLeave={() => setHovered(null)}
            >
              {SCORES.map((score) => {
                const selected = value === score;
                const expected = competency.expected === score;
                return (
                  <button
                    key={score}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${score} — ${labelOf(score)}`}
                    disabled={readOnly}
                    onClick={() => !readOnly && onChange(score)}
                    onMouseEnter={() => setHovered(score)}
                    onFocus={() => setHovered(score)}
                    onBlur={() => setHovered(null)}
                    className={cn(
                      "relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-2 text-center transition-all",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                      selected
                        ? "bg-brand text-white shadow-sm"
                        : "bg-white text-ink ring-1 ring-line hover:ring-brand/50",
                      readOnly && "cursor-default",
                    )}
                  >
                    {expected ? (
                      <Target
                        size={12}
                        strokeWidth={2.5}
                        aria-label={tt("Expected level", "ระดับที่คาดหวัง")}
                        className={cn("absolute right-1.5 top-1.5", selected ? "text-white" : "text-[#b57408]")}
                      />
                    ) : null}
                    <span className="text-xl font-semibold leading-none">{score}</span>
                    <span
                      className={cn(
                        "hidden text-[11px] leading-tight sm:line-clamp-2",
                        selected ? "text-white/90" : "text-muted",
                      )}
                    >
                      {shortLabel(labelOf(score))}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {shownLevel ? (
            <div className="mt-3 rounded-lg border border-line px-3.5 py-3" aria-live="polite">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{panelTitle}</p>
              <p className="mt-1 text-sm font-medium text-ink">{labelOf(shown!)}</p>
              {shownDescription ? (
                <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-muted">
                  {shownDescription}
                </p>
              ) : null}

              {hasMore ? (
                <>
                  <button
                    type="button"
                    onClick={() => setMoreOpen((o) => !o)}
                    aria-expanded={moreOpen}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand hover:text-brand-dark max-lg:min-h-11"
                  >
                    {tt("Behaviours and example", "พฤติกรรมและตัวอย่าง")}
                    <ChevronDown size={13} className={cn("transition-transform", moreOpen && "rotate-180")} />
                  </button>
                  <Expand open={moreOpen}>
                    <div className="space-y-2 pt-2 text-xs leading-relaxed">
                      {subTh ? <p className="text-muted">{subTh}</p> : null}
                      {indicators.length ? (
                        <ul className="list-disc space-y-0.5 pl-4 text-muted">
                          {indicators.map((ind) => (
                            <li key={ind}>{ind}</li>
                          ))}
                        </ul>
                      ) : null}
                      {bullets.length ? (
                        <ul className="list-disc space-y-0.5 pl-4 text-muted">
                          {bullets.map((b, i) => (
                            <li key={i} className="break-words">
                              {b}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {example ? (
                        <div className="rounded-md bg-surface px-2.5 py-2">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                            {tt("Example", "ตัวอย่าง")}
                          </p>
                          <p className="mt-1 whitespace-pre-line break-words text-ink">{example}</p>
                        </div>
                      ) : null}
                    </div>
                  </Expand>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

/** The scale shows a short label; the full one is in the panel below it. */
function shortLabel(label: string) {
  // "ผลงานต่ำกว่ามาตรฐานอย่างมาก ต้องปรับปรุงเร่งด่วน" → "ผลงานต่ำกว่ามาตรฐานอย่างมาก"
  return label.split(/[,،]|\s(?=ต้อง|และ)|\s[-–—]\s/)[0].trim();
}
