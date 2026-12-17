"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, GraduationCap, ThumbsUp, TrendingUp } from "lucide-react";
import { Card, CardHeader } from "@/components/ui";
import { useVerdictLabel } from "./VerdictPill";
import { formatGap, nameOf, pick, type GapRow } from "./gap";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** How many areas to develop are shown before "show all": the biggest gaps come first. */
const FIRST = 4;

/** A development goal that already covers a competency. */
export type GoalHint = {
  competencyId: string;
  titleEn: string;
  titleTh: string | null;
};

/** A published course written for a competency. */
export type CourseHint = {
  competencyId: string;
  slug: string;
  titleEn: string;
  titleTh: string | null;
};

/**
 * "แนะนำจุดแข็ง และจุดที่ควรพัฒนาอัตโนมัติ" for one person.
 *
 * /reports generates the same read for a whole team, but an employee has no
 * route-level access to it — so the individual profile carries its own copy of
 * the panel. Everything is derived from the gap rows the server handed down:
 * the score, the expected level, the gap and the verdict. Nothing here is
 * written by hand, a competency the role is not assessed on never reaches this
 * component, and a competency nobody has scored yet is left out of the read
 * rather than counted as meeting expectation.
 */
export function StrengthsPanel({
  rows,
  goals,
  courses,
  className,
}: {
  rows: GapRow[];
  goals: GoalHint[];
  courses: CourseHint[];
  className?: string;
}) {
  const { t, tt, lang } = useT();
  const verdictLabel = useVerdictLabel();
  const router = useRouter();
  const [all, setAll] = useState(false);

  const scored = rows.filter((r) => r.score !== null);
  if (!scored.length) return null;

  const byGapDesc = [...scored].sort(
    (a, b) => b.gap - a.gap || (b.score ?? 0) - (a.score ?? 0),
  );
  const atOrAbove = byGapDesc.filter((r) => r.gap >= 0);
  /** Strengths are the ones clear of expectation; if none, the best three. */
  const strengths = (atOrAbove.length ? atOrAbove : byGapDesc).slice(0, 3);
  const shortfalls = scored
    .filter((r) => r.gap < 0)
    .sort((a, b) => a.gap - b.gap);

  const best = strengths[0]!;
  const worst = shortfalls[0];
  const bestName = nameOf(best, lang);

  /** Same generated-sentence shape /reports uses, for one person. */
  const openingEn =
    `You are strongest at ${bestName} ` +
    `(${best.score} vs ${best.expected} expected, ${formatGap(best.gap)} — ${verdictLabel(best.verdict)}).`;
  const openingTh =
    `คุณทำได้ดีที่สุดในสมรรถนะ ${bestName} ` +
    `(${best.score} เทียบกับเกณฑ์ ${best.expected} · ${formatGap(best.gap)} — ${verdictLabel(best.verdict)})`;

  const closingEn = worst
    ? ` ${shortfalls.length} of ${scored.length} scored competencies sit below expectation, starting with ` +
      `${nameOf(worst, lang)} (${worst.score} vs ${worst.expected}, ${formatGap(worst.gap)}).`
    : ` You are at or above the expected level on all ${scored.length} competencies scored so far — keep the level and stretch the strongest ones.`;
  const closingTh = worst
    ? ` มี ${shortfalls.length} จาก ${scored.length} สมรรถนะที่ต่ำกว่าเกณฑ์ เริ่มจาก ` +
      `${nameOf(worst, lang)} (${worst.score} เทียบกับเกณฑ์ ${worst.expected} · ${formatGap(worst.gap)})`
    : ` คุณอยู่ในระดับที่คาดหวังหรือสูงกว่าครบทั้ง ${scored.length} สมรรถนะที่มีคะแนนแล้ว รักษาระดับนี้ไว้และต่อยอดจุดแข็ง`;

  const goalFor = (competencyId: string) =>
    goals.find((g) => g.competencyId === competencyId);
  const courseFor = (competencyId: string) =>
    courses.find((c) => c.competencyId === competencyId);

  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader
        title={tt(
          "Your strengths and what to develop",
          "จุดแข็งของคุณและสิ่งที่ควรพัฒนา",
        )}
        subtitle={tt("Based on your manager's scores against the expected level for your role",
          "สรุปจากคะแนนที่หัวหน้าประเมินเทียบกับระดับที่คาดหวังของบทบาทคุณ",
        )}
      />
      <div className="px-5 pb-5">
        {/* the read in one glance: how many of each, then the sentence */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-3 py-1 text-sm font-bold text-success">
            <ThumbsUp size={14} /> {tt(`${strengths.length} strongest`, `จุดแข็ง ${strengths.length}`)}
          </span>
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold", shortfalls.length ? "bg-accent/10 text-accent" : "bg-surface text-muted")}>
            <TrendingUp size={14} /> {tt(`${shortfalls.length} to develop`, `ควรพัฒนา ${shortfalls.length}`)}
          </span>
          <span className="text-xs text-muted">{tt(`of ${scored.length} scored`, `จาก ${scored.length} ที่มีคะแนน`)}</span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-muted">{tt(openingEn + closingEn, openingTh + closingTh)}</p>

        <div className="mt-4 space-y-3">
          {/* ------------------------------------------------- strengths */}
          <section className="min-w-0 rounded-xl bg-success/[.06] p-3">
            <h3 className="mb-2 flex items-center gap-1.5 px-1 text-sm font-bold text-success">
              <ThumbsUp size={15} /> {tt("Strongest at", "ทำได้ดีที่สุด")}
            </h3>
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-2">
              {strengths.map((r) => (
                <li key={r.competencyId} className="rounded-lg bg-white px-3 py-2.5 shadow-[0_1px_3px_rgb(16_24_40/.06)]">
                  <Line row={r} name={nameOf(r, lang)} good />
                </li>
              ))}
            </ul>
          </section>

          {/* ---------------------------------------------- what to develop */}
          <section className="min-w-0 rounded-xl bg-accent/[.06] p-3">
            <h3 className="mb-2 flex items-center gap-1.5 px-1 text-sm font-bold text-accent">
              <TrendingUp size={15} /> {tt("What to develop", "สิ่งที่ควรพัฒนา")}
            </h3>
            {shortfalls.length === 0 ? (
              <p className="rounded-lg bg-white px-3 py-3 text-[13px] leading-relaxed text-muted">
                {tt(
                  "Nothing is below expectation right now. There is no development area to flag — the plan below is about stretching further, not catching up.",
                  "ตอนนี้ไม่มีสมรรถนะใดต่ำกว่าเกณฑ์ จึงไม่มีจุดที่ต้องเร่งพัฒนา แผนด้านล่างจึงเป็นการต่อยอด ไม่ใช่การไล่ตาม",
                )}
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {(all ? shortfalls : shortfalls.slice(0, FIRST)).map((r) => {
                  const goal = goalFor(r.competencyId);
                  const course = courseFor(r.competencyId);
                  return (
                    <li key={r.competencyId} className="rounded-lg bg-white px-3 py-2.5 shadow-[0_1px_3px_rgb(16_24_40/.06)]">
                      <Line row={r} name={nameOf(r, lang)} />
                      {goal ? (
                        <button
                          type="button"
                          onClick={() => router.push("/idp")}
                          className="mt-2 flex w-full min-w-0 items-center gap-2 rounded-lg bg-brand-tint px-2.5 py-1.5 text-left text-xs font-medium text-brand transition-colors hover:bg-brand/15"
                        >
                          <ArrowUpRight size={14} className="shrink-0" />
                          <span className="min-w-0 truncate">
                            {tt("In your plan: ", "อยู่ในแผนแล้ว: ")}
                            {pick(lang, goal.titleEn, goal.titleTh)}
                          </span>
                        </button>
                      ) : course ? (
                        <button
                          type="button"
                          onClick={() => router.push(`/lms/${course.slug}`)}
                          className="mt-2 flex w-full min-w-0 items-center gap-2 rounded-lg bg-brand-tint px-2.5 py-1.5 text-left text-xs font-medium text-brand transition-colors hover:bg-brand/15"
                        >
                          <GraduationCap size={14} className="shrink-0" />
                          <span className="min-w-0 truncate">
                            {tt("Start: ", "เริ่มเรียน: ")}
                            {pick(lang, course.titleEn, course.titleTh)}
                          </span>
                        </button>
                      ) : (
                        <p className="mt-1.5 text-[11px] text-muted">
                          {tt(
                            "No course covers this yet — ask your manager for coaching or on-the-job training.",
                            "ยังไม่มีหลักสูตรที่ตรงกับสมรรถนะนี้ ปรึกษาหัวหน้าเพื่อขอโค้ชชิ่งหรือฝึกจากงานจริง",
                          )}
                        </p>
                      )}
                    </li>
                  );
                })}
                {shortfalls.length > FIRST ? (
                  <li className="sm:col-span-2">
                    <button
                      type="button"
                      aria-expanded={all}
                      onClick={() => setAll(!all)}
                      className="min-h-10 w-full rounded-lg text-sm font-bold text-accent transition-colors hover:bg-white"
                    >
                      {all ? tt("Show fewer", "แสดงน้อยลง") : tt(`Show all ${shortfalls.length}`, `ดูทั้งหมด ${shortfalls.length}`)}
                    </button>
                  </li>
                ) : null}
              </ul>
            )}
          </section>
        </div>
      </div>
    </Card>
  );
}

/**
 * One competency in one line: its name, its level as four steps with the
 * expected one ringed, and how far above or below that it is. Whole numbers
 * only; nothing is averaged.
 */
function Line({ row: r, name, good }: { row: GapRow; name: string; good?: boolean }) {
  const { tt } = useT();
  const verdictLabel = useVerdictLabel();
  const score = r.score ?? 0;
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-bold text-ink">{name}</p>
        <p className="text-[11px] text-muted">
          {tt(`Score ${score} · expected ${r.expected}`, `คะแนน ${score} · เกณฑ์ ${r.expected}`)} · {verdictLabel(r.verdict)}
        </p>
      </div>
      <span aria-hidden className="flex shrink-0 items-center gap-1">
        {[1, 2, 3, 4].map((l) => (
          <i
            key={l}
            className={cn("size-3 rounded-full", l === r.expected && "ring-2 ring-ink/70 ring-offset-1")}
            style={{ background: l <= score ? (good ? "var(--color-success)" : "var(--color-accent)") : "#e3e8ee" }}
          />
        ))}
      </span>
      <b className={cn("w-8 shrink-0 text-right text-sm tabular-nums", r.gap < 0 ? "text-accent" : "text-success")}>{formatGap(r.gap)}</b>
    </div>
  );
}
