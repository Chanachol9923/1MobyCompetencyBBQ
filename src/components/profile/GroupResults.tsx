"use client";

import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { groupDictKey, tallyByGroup, type CompetencyGroup } from "./gap";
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
 * its competencies are on target.
 */
export function GroupResults({ rows }: { rows: ResultRow[] }) {
  const { t, tt } = useT();
  const tallies = tallyByGroup(rows);

  return (
    <div>
      <div
        className={cn(
          "grid items-start gap-4",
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
            <ul className="mt-4 space-y-5">
              {rows
                .filter((r) => r.group === g.group)
                .map((r) => (
                  <li key={r.id}>
                    <div className="mb-3 flex items-baseline justify-between gap-2">
                      <span className="min-w-0 text-[13px] font-medium text-ink">{r.name}</span>
                      <span className="flex shrink-0 items-baseline gap-2">
                        <TargetPill score={r.score} expected={r.expected} />
                        <b className="text-lg leading-none tabular-nums text-ink">{r.score ?? "—"}</b>
                        <span className="sr-only">
                          {t("label.expected")} {r.expected}
                        </span>
                      </span>
                    </div>
                    <LevelBar score={r.score} expected={r.expected} className="h-2.5" />
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
      <LevelKey className="mt-4" />
    </div>
  );
}
