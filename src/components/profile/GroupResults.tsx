"use client";

import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { groupColor, groupDictKey, tallyByGroup, type CompetencyGroup } from "./gap";
import { CompetencyRadar } from "@/components/charts";
import { LevelBar, LevelKey, TargetPill } from "./LevelBar";

export type ResultRow = {
  id: string;
  name: string;
  group: CompetencyGroup;
  expected: number;
  score: number | null;
};

/**
 * One person's result: every competency with its own whole-number score against
 * its own expected level, kept in its group. Nothing is added up or averaged —
 * the competencies measure different things — so a group only says how many of
 * its competencies are on target. A group with three or more competencies is
 * drawn as the same radar as the dashboard; one or two cannot make a shape and
 * keep their bars.
 */
export function GroupResults({ rows }: { rows: ResultRow[] }) {
  const { t, tt } = useT();
  const tallies = tallyByGroup(rows);
  const anyRadar = tallies.some((g) => g.total >= 3);
  const anyBars = tallies.some((g) => g.total < 3);

  return (
    <div>
      {anyRadar ? (
        <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
          <li className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-line-2" />
            {t("label.expected")}
          </li>
          <li className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-amber" />
            {t("label.actual")}
          </li>
        </ul>
      ) : null}
      <div
        className={cn(
          "grid items-stretch gap-4",
          tallies.length === 2 && "lg:grid-cols-2",
          tallies.length >= 3 && "lg:grid-cols-3",
        )}
      >
        {tallies.map((g) => (
          <section key={g.group} className="min-w-0 rounded-xl border border-line/70 p-4">
            <div className="flex items-baseline justify-between gap-3 border-b border-line/70 pb-3">
              <h3 className="min-w-0 text-sm font-bold text-ink">{t(groupDictKey(g.group))}</h3>
              <p className="shrink-0 text-xs text-muted">
                {g.scored ? (
                  <>
                    {tt("On target", "ถึงเป้า")}{" "}
                    <b className={cn("text-sm", g.met === g.scored ? "text-success" : "text-ink")}>
                      {g.met}
                    </b>{" "}
                    {tt(`of ${g.total}`, `จาก ${g.total} ข้อ`)}
                  </>
                ) : (
                  tt("Not rated", "ยังไม่มีคะแนน")
                )}
              </p>
            </div>
            {g.total >= 3 ? (
              <div aria-hidden className="mt-3">
                <CompetencyRadar
                  height={250}
                  color={groupColor(g.group)}
                  data={rows
                    .filter((r) => r.group === g.group)
                    .map((r) => ({ skill: r.name, expectation: r.expected, actual: r.score ?? 0 }))}
                />
              </div>
            ) : null}
            <ul className={g.total >= 3 ? "mt-3 divide-y divide-line/60 border-t border-line/60" : "mt-4 space-y-5"}>
              {rows
                .filter((r) => r.group === g.group)
                .map((r) => (
                  <li key={r.id} className={cn(g.total >= 3 && "py-2.5")}>
                    <div className={cn(g.total < 3 && "mb-3", "flex items-baseline justify-between gap-2")}>
                      <span className="min-w-0 text-[13px] font-medium text-ink">{r.name}</span>
                      <span className="flex shrink-0 items-baseline gap-2">
                        <TargetPill score={r.score} expected={r.expected} />
                        <b className="text-lg leading-none tabular-nums text-ink">{r.score ?? "—"}</b>
                        <span className="sr-only">
                          {t("label.expected")} {r.expected}
                        </span>
                      </span>
                    </div>
                    {g.total < 3 ? (
                      <LevelBar score={r.score} expected={r.expected} color={groupColor(g.group)} className="h-2.5" />
                    ) : null}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
      {anyBars ? <LevelKey className="mt-4" /> : null}
    </div>
  );
}
