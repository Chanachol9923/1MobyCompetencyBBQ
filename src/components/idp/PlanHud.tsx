"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, CalendarRange } from "lucide-react";
import { useStatusLabel } from "@/app/(app)/idp/GoalTimeline";
import { goalStatus, type GoalStatus } from "@/app/(app)/idp/status";
import { Moby } from "@/components/learning/Moby";
import { pick, type CourseCategory } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { IdpGoalView, ResumeCourse } from "@/server/learning";
import type { Keep } from "@/server/plan-world";
import { BIOMES } from "./biomes";

/** on the dark of a land, where the page's own status colours would not read */
const TONE: Record<GoalStatus, string> = { onTrack: "#8fd0ff", atRisk: "#ffd45c", overdue: "#ff9c86", complete: "#8df0a8" };

/**
 * What used to lie in cards under the map stands in the land itself (owner,
 * 2026-12-17): Moby holds the place where studying stopped, and beside it is
 * how the goals of this land are doing. The dates of the whole plan open from
 * the button at the end.
 */
export function PlanHud({
  goals,
  land,
  resume,
  next,
  onTimeline,
}: {
  goals: IdpGoalView[];
  land: CourseCategory;
  resume: ResumeCourse | null;
  /** the stronghold of this land to take on first */
  next: Keep | undefined;
  onTimeline: () => void;
}) {
  const { t, tt, lang } = useT();
  const statusLabel = useStatusLabel();
  const biome = BIOMES[land];
  const { counts, average, total } = useMemo(() => {
    const now = Date.now();
    const mine = goals.filter((g) => g.group === land);
    const counts: Record<GoalStatus, number> = { onTrack: 0, atRisk: 0, overdue: 0, complete: 0 };
    mine.forEach((g) => (counts[goalStatus(g, now)] += 1));
    return { counts, total: mine.length, average: mine.length ? Math.round(mine.reduce((n, g) => n + g.progress, 0) / mine.length) : 0 };
  }, [goals, land]);

  const said = resume
    ? {
        href: resume.next ? `/lms/${resume.slug}?chapter=${resume.next.id}` : `/lms/${resume.slug}`,
        over: tt("Pick up where you left off", "เรียนต่อจากที่ค้างไว้"),
        title: pick(lang, resume.titleEn, resume.titleTh),
        under: resume.next
          ? tt(`Next: chapter ${resume.next.number} · ${resume.next.titleEn}`, `ถัดไป: บทที่ ${resume.next.number} · ${pick(lang, resume.next.titleEn, resume.next.titleTh)}`)
          : tt("Every chapter done. Take the post-test or review.", "เรียนครบทุกบทแล้ว เหลือทำแบบทดสอบหรือทบทวน"),
        percent: resume.progress,
        count: tt(`${resume.doneCount} of ${resume.chapterCount} chapters · ${resume.hours}h`, `${resume.doneCount} จาก ${resume.chapterCount} บท · ${resume.hours} ชม.`),
        go: resume.complete ? tt("Review course", "ทบทวนหลักสูตร") : t("action.continue"),
      }
    : next
      ? {
          href: `/idp/${next.key}`,
          over: tt("Moby suggests", "โมบี้แนะนำ"),
          title: pick(lang, next.nameEn, next.nameTh),
          under: tt("This one is due first. Shall we start here?", "ที่นี่ครบกำหนดก่อนเพื่อน เริ่มจากตรงนี้กันไหม"),
          percent: null,
          count: null,
          go: tt("Go in", "บุกเลย"),
        }
      : null;

  return (
    <div className="relative z-10 grid gap-3 px-3 pb-3 sm:px-4 sm:pb-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      {/* ------------------------------------------------ where you stopped */}
      <div className={cn("flex min-w-0 items-end gap-2", !said && "lg:col-span-1")}>
        <Moby land={biome.id} mood={said ? "idle" : "happy"} className="mb-1 w-[74px] shrink-0 sm:w-[92px]" />
        <div className="relative min-w-0 flex-1 rounded-2xl bg-white p-4 text-ink shadow-[0_10px_24px_rgb(0_0_0/.3)]">
          <i aria-hidden className="absolute -left-1.5 bottom-7 size-3.5 rotate-45 bg-white" />
          {said ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <div className="min-w-0 flex-1 basis-56">
                <p className="text-xs font-medium" style={{ color: biome.main }}>
                  {said.over}
                </p>
                <p className="truncate text-base font-bold leading-snug" title={said.title}>
                  {said.title}
                </p>
                <p className="truncate text-xs text-muted">{said.under}</p>
                {said.percent !== null ? (
                  <div className="mt-2 flex items-center gap-2 text-[11px] tabular-nums text-muted">
                    <span className="h-2 max-w-[200px] flex-1 overflow-hidden rounded-full bg-line">
                      <i className="block h-full rounded-full" style={{ width: `${said.percent}%`, background: biome.main }} />
                    </span>
                    <b className="text-ink">{said.percent}%</b>
                    <span className="truncate">{said.count}</span>
                  </div>
                ) : null}
              </div>
              <Link
                href={said.href}
                data-travel={biome.id}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white transition-transform active:translate-y-0.5 max-sm:w-full"
                style={{ background: biome.main, boxShadow: `0 3px 0 ${biome.edge}` }}
              >
                {said.go} <ArrowRight size={16} />
              </Link>
            </div>
          ) : (
            <p className="text-sm leading-relaxed">{tt("Nothing is waiting for you in this land. Enjoy the view.", "ดินแดนนี้ไม่มีอะไรค้างแล้ว ชมวิวได้ตามสบาย")}</p>
          )}
        </div>
      </div>

      {/* ------------------------------------------- how this land is doing */}
      <div className="flex min-w-0 flex-col justify-center rounded-2xl border border-white/20 px-4 py-3" style={{ background: `${biome.deep}d9` }}>
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-bold">{tt(`Goals in ${biome.nameEn}`, `เป้าหมายใน${biome.nameTh}`)}</p>
          {goals.length ? (
            <button
              type="button"
              onClick={onTimeline}
              className="-my-1 inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-white transition-colors hover:bg-white/15 max-sm:min-h-11"
            >
              <CalendarRange size={15} /> {tt("Timeline", "ไทม์ไลน์")}
            </button>
          ) : null}
        </div>
        {total ? (
          <>
            <div className="mt-1.5 flex items-center gap-3">
              <span className="h-3 flex-1 overflow-hidden rounded-full bg-black/40">
                <i className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(average, 2)}%`, background: biome.bright }} />
              </span>
              <b className="text-lg leading-none tabular-nums">{average}%</b>
            </div>
            <dl className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs">
              {(["onTrack", "atRisk", "overdue", "complete"] as const).map((s) => (
                <div key={s} className="flex items-center gap-1.5">
                  <i aria-hidden className="size-2 rounded-full" style={{ background: TONE[s] }} />
                  <dt className={counts[s] ? "text-white" : "text-white/70"}>{statusLabel(s)}</dt>
                  <dd className="font-bold tabular-nums" style={{ color: counts[s] ? TONE[s] : "rgb(255 255 255 / .7)" }}>
                    {counts[s]}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <p className="mt-1 text-sm text-white/85">{tt("No goals here. Your result meets what your role expects, or is not in yet.", "ไม่มีเป้าหมายที่นี่ ผลประเมินถึงเกณฑ์แล้ว หรือยังไม่ออก")}</p>
        )}
      </div>
    </div>
  );
}
