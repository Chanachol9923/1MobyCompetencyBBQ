"use client";

import { Card, CardHeader, ResponsiveTable } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { VERDICT_LABEL, VERDICT_ORDER, verdictFor } from "@/components/profile/gap";
import { ScoreSummary } from "./ScoreSummary";
import { VerdictPill } from "./StatusPill";
import {
  groupDictKey,
  pick,
  signed,
  summarizeScores,
  type CompetencyQuestion,
  type Mode,
} from "./lib";

const VERDICT_COLOR = {
  strength: "text-success",
  standard: "text-brand",
  development: "text-[#b57408]",
  critical: "text-accent",
} as const;

/**
 * The result step: the overall score against the expected level, the gap
 * table, and — in self mode — the 180° comparison against the supervisor's own
 * scores.
 *
 * The maths is recomputed in the browser from the answers on screen so the
 * figure moves as the wizard is filled in, but it is the same pure function the
 * hub uses on the server, so the two can never disagree.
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

  const summary = summarizeScores(competencies, scores);

  const rows = competencies.map((c) => {
    const score = scores[c.id] ?? null;
    const gap = score === null ? null : score - c.expected;
    return { competency: c, score, gap, verdict: gap === null ? null : verdictFor(gap) };
  });

  const counts = { strength: 0, standard: 0, development: 0, critical: 0 };
  for (const r of rows) if (r.verdict) counts[r.verdict] += 1;

  // 180°: a self assessment sits next to the supervisor's view of the same person
  const compare = counterpart !== null;
  const counterpartLabel =
    mode === "self"
      ? tt("Supervisor", "หัวหน้า")
      : tt("Self", "ตนเอง");

  return (
    <div className="space-y-6">
      {/* ------------------------------------------------- overall score */}
      <Card>
        <CardHeader
          title={tt("Overall result", "ผลคะแนนรวม")}
          subtitle={tt(
            "Your score in each competency group against the level this career role expects.",
            "คะแนนแต่ละกลุ่มสมรรถนะ เทียบกับระดับที่คาดหวังของบทบาทนี้",
          )}
        />
        <div className="px-5 pb-5">
          <ScoreSummary summary={summary} />
        </div>
      </Card>

      {/* ------------------------------------------------- verdict counts */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {VERDICT_ORDER.map((v) => (
          <Card key={v} className="p-4">
            <p className="break-words text-xs text-muted">
              {VERDICT_LABEL[v][lang]}
            </p>
            <p className={cn("mt-1 text-2xl font-bold", VERDICT_COLOR[v])}>
              {counts[v]}
            </p>
          </Card>
        ))}
      </div>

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
