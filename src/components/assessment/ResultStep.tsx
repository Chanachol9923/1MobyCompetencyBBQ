"use client";

import { Card, CardHeader, ResponsiveTable } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { GroupResults } from "@/components/profile/GroupResults";
import { verdictFor } from "@/components/profile/gap";
import { VerdictPill } from "./StatusPill";
import {
  groupDictKey,
  pick,
  signed,
  type CompetencyQuestion,
  type Mode,
} from "./lib";

/**
 * The result step: every competency's score against its expected level,
 * group by group, the gap table, and — in self mode — the 180° comparison against the supervisor's own
 * scores.
 *
 * Each competency keeps its own whole-number score. They measure different
 * things, so no total and no average is ever shown.
 */
export function ResultStep({
  mode,
  competencies,
  scores,
  counterpart,
}: {
  mode: Mode;
  competencies: CompetencyQuestion[];
  scores: Record<string, number | undefined>;
  /** the other half of the 180°, when it has been submitted */
  counterpart: { scores: Record<string, number>; submittedAt: string } | null;
}) {
  const { t, tt, lang } = useT();

  const rows = competencies.map((c) => {
    const score = scores[c.id] ?? null;
    const gap = score === null ? null : score - c.expected;
    return { competency: c, score, gap, verdict: gap === null ? null : verdictFor(gap) };
  });

  // 180°: a self assessment sits next to the supervisor's view of the same person
  const compare = counterpart !== null;
  const counterpartLabel =
    mode === "self"
      ? tt("Supervisor", "หัวหน้า")
      : tt("Self", "ตนเอง");

  return (
    <div className="space-y-6">
      {/* ------------------------------------------------ group by group */}
      <Card>
        <CardHeader
          title={tt("Result by competency group", "ผลการประเมินแยกตามกลุ่มสมรรถนะ")}
          subtitle={tt(
            "Each competency has its own score from 1 to 4, against the level this career role expects.",
            "แต่ละสมรรถนะมีคะแนนของตัวเอง 1–4 เทียบกับระดับที่คาดหวังของบทบาทนี้",
          )}
        />
        <div className="px-5 pb-5">
          <GroupResults
            rows={rows.map((r) => ({
              id: r.competency.id,
              name: pick(lang, r.competency.nameEn, r.competency.nameTh),
              group: r.competency.group,
              expected: r.competency.expected,
              score: r.score,
            }))}
          />
        </div>
      </Card>

      {/* ------------------------------------------------ competency table */}
      <Card>
        <CardHeader
          title={tt("Competency detail", "รายละเอียดสมรรถนะ")}
          subtitle={tt("Gap = score − expected level for this career role. Only competencies this role is assessed on are shown.",
            "ส่วนต่าง = คะแนน − ระดับที่คาดหวังของบทบาทนี้ แสดงเฉพาะสมรรถนะที่บทบาทนี้ต้องประเมิน",
          )}
        />
        <ResponsiveTable className="px-5 pb-5">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-2 font-medium">{t("label.competency")}</th>
                <th className="py-2 font-medium">{tt("Group", "กลุ่ม")}</th>
                <th className="py-2 text-center font-medium">
                  {mode === "self"
                    ? tt("Self", "ตนเอง")
                    : tt("Supervisor", "หัวหน้า")}
                </th>
                {compare ? (
                  <th className="py-2 text-center font-medium">
                    {counterpartLabel}
                  </th>
                ) : null}
                {compare ? (
                  <th className="py-2 text-center font-medium">
                    {tt("Difference", "ส่วนต่าง")}
                  </th>
                ) : null}
                <th className="py-2 text-center font-medium">
                  {t("label.expected")}
                </th>
                <th className="py-2 text-center font-medium">{t("label.gap")}</th>
                <th className="py-2 text-right font-medium">
                  {tt("Verdict", "ผลการวิเคราะห์")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const other = counterpart?.scores[r.competency.id] ?? null;
                const diff =
                  compare && r.score !== null && other !== null
                    ? r.score - other
                    : null;
                return (
                  <tr
                    key={r.competency.id}
                    className="border-b border-line/60 last:border-0"
                  >
                    <td className="py-2.5 pr-3 font-medium text-ink">
                      {pick(lang, r.competency.nameEn, r.competency.nameTh)}
                    </td>
                    <td className="py-2.5 pr-3 text-muted">
                      {t(groupDictKey(r.competency.group))}
                    </td>
                    <td className="py-2.5 text-center">
                      {r.score ? (
                        <b className="text-ink">{r.score}</b>
                      ) : (
                        <span className="text-line-2">—</span>
                      )}
                    </td>
                    {compare ? (
                      <td className="py-2.5 text-center">
                        {other ? (
                          <b className="text-ink">{other}</b>
                        ) : (
                          <span className="text-line-2">—</span>
                        )}
                      </td>
                    ) : null}
                    {compare ? (
                      <td className="py-2.5 text-center">
                        {diff === null ? (
                          <span className="text-line-2">—</span>
                        ) : (
                          <span
                            className={cn(
                              "font-bold",
                              diff > 0 && "text-accent",
                              diff === 0 && "text-muted",
                              diff < 0 && "text-brand",
                            )}
                          >
                            {signed(diff)}
                          </span>
                        )}
                      </td>
                    ) : null}
                    <td className="py-2.5 text-center text-muted">
                      {r.competency.expected}
                    </td>
                    <td className="py-2.5 text-center">
                      {r.gap === null ? (
                        <span className="text-line-2">—</span>
                      ) : (
                        <span
                          className={cn(
                            "font-bold",
                            r.gap > 0 && "text-success",
                            r.gap === 0 && "text-muted",
                            r.gap < 0 && "text-accent",
                          )}
                        >
                          {signed(r.gap)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      {r.verdict ? (
                        <VerdictPill verdict={r.verdict} />
                      ) : (
                        <span className="text-line-2">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ResponsiveTable>

        {compare ? (
          <p className="break-words px-5 pb-5 text-xs leading-relaxed text-muted">
            {mode === "self"
              ? tt("Difference is your own rating minus your supervisor's — a positive number means you rated yourself higher. Supervisor scores come from this cycle's review.",
                  "ส่วนต่าง คือคะแนนที่คุณให้ตนเอง ลบด้วยคะแนนจากหัวหน้า ค่าบวกหมายถึงคุณประเมินตนเองสูงกว่า คะแนนหัวหน้ามาจากการประเมินในรอบนี้",
                )
              : tt("Difference is your rating minus their own — a positive number means you rated them higher than they rated themselves.",
                  "ส่วนต่าง คือคะแนนที่คุณให้ ลบด้วยคะแนนที่เจ้าตัวให้ตนเอง ค่าบวกหมายถึงคุณให้คะแนนสูงกว่าที่เจ้าตัวให้ตนเอง",
                )}
          </p>
        ) : null}
      </Card>

    </div>
  );
}
