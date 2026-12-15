"use client";

import {
  COMPETENCY_GROUPS,
  groupDictKey,
  nameOf,
  type AggRow,
} from "@/components/profile/gap";
import { useT } from "@/lib/i18n";

/**
 * Where a scope of people stands on each competency: one bar per competency,
 * split into how many are below, at and above their own expected level. People
 * are counted, scores are not averaged, and each group keeps its own section.
 */
export function PeopleBars({ rows }: { rows: AggRow[] }) {
  const { t, tt, lang } = useT();
  const key = [
    { color: "bg-accent", label: tt("Below target", "ต่ำกว่าเป้า") },
    { color: "bg-brand", label: tt("On target", "ถึงเป้า") },
    { color: "bg-success", label: tt("Above target", "เกินเป้า") },
  ];

  return (
    <div>
      <div className="space-y-7">
        {COMPETENCY_GROUPS.filter((g) => rows.some((r) => r.group === g)).map((g) => (
          <section key={g}>
            <h3 className="mb-3 text-sm font-bold text-ink">{t(groupDictKey(g))}</h3>
            <ul className="space-y-3">
              {rows
                .filter((r) => r.group === g)
                .map((r) => {
                  const parts = [
                    { n: r.belowCount, ...key[0]! },
                    { n: r.metCount, ...key[1]! },
                    { n: r.aboveCount, ...key[2]! },
                  ];
                  return (
                    <li
                      key={r.competencyId}
                      className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[200px_minmax(0,1fr)_110px]"
                    >
                      <span className="text-[13px] text-ink">{nameOf(r, lang)}</span>
                      <span className="flex h-6 gap-0.5 overflow-hidden rounded-md bg-surface">
                        {parts.map((p) =>
                          p.n ? (
                            <span
                              key={p.color}
                              className={`grid min-w-6 place-items-center text-xs font-bold tabular-nums text-white ${p.color}`}
                              style={{ flexGrow: p.n, flexBasis: 0 }}
                              title={tt(`${p.label}: ${p.n} people`, `${p.label}: ${p.n} คน`)}
                            >
                              {p.n}
                            </span>
                          ) : null,
                        )}
                      </span>
                      <span className="text-xs text-muted sm:text-right">
                        {r.scoredCount
                          ? tt(`${r.scoredCount} people scored`, `มีคะแนน ${r.scoredCount} คน`)
                          : tt("Not rated", "ยังไม่มีคะแนน")}
                      </span>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </div>
      <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-1 border-t border-line/70 pt-3 text-xs text-muted">
        {key.map((k) => (
          <li key={k.color} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-sm ${k.color}`} />
            {k.label}
          </li>
        ))}
        <li>{tt("The numbers are people.", "ตัวเลขคือจำนวนคน")}</li>
      </ul>
    </div>
  );
}
