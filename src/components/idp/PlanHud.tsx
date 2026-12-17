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
          go: tt("Go in", "เข้าไปเลย"),
        }
      : null;

  // one slim bar under the map (owner, 2026-12-18: the two cards were in the way):
  // where studying stopped and its button, then this island's goals in a line
  return (
    <div className="relative z-10 px-3 pb-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-white px-3 py-2 text-ink shadow-[0_8px_22px_rgb(16_24_40/.18)]">
        <div className="flex min-w-0 flex-[1_1_380px] items-center gap-3">
          <Moby land={biome.id} mood={said ? "idle" : "happy"} className="w-11 shrink-0" />
          {said ? (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm leading-tight">
                  <span className="font-medium" style={{ color: biome.main }}>
                    {said.over}:{" "}
                  </span>
                  <b title={said.title}>{said.title}</b>
                </p>
                <div className="mt-1 flex items-center gap-2 text-[11px] tabular-nums text-muted">
                  {said.percent !== null ? (
                    <>
                      <span className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-line">
                        <i className="block h-full rounded-full" style={{ width: `${said.percent}%`, background: biome.main }} />
                      </span>
                      <b className="text-ink">{said.percent}%</b>
                    </>
                  ) : null}
                  <span className="truncate">{said.under}</span>
                </div>
              </div>
              <Link
                href={said.href}
                data-travel={biome.id}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold text-white transition-transform active:translate-y-0.5"
                style={{ background: biome.main, boxShadow: `0 3px 0 ${biome.edge}` }}
              >
                {said.go} <ArrowRight size={15} />
              </Link>
            </>
          ) : (
            <p className="text-sm">{tt("Nothing is waiting for you on this island. Enjoy the view.", "เกาะนี้ไม่มีอะไรค้างแล้ว ชมวิวได้เลย")}</p>
          )}
        </div>

        <span aria-hidden className="h-8 w-px bg-line max-md:hidden" />

        <div className="flex min-w-0 flex-[1_1_260px] items-center gap-3">
          {total ? (
            <>
              <span className="shrink-0 text-xs font-bold">{tt("Goals here", "เป้าหมายบนเกาะนี้")}</span>
              <span className="h-2 min-w-12 flex-1 overflow-hidden rounded-full bg-[#e6ebf1]">
                <i className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(average, 2)}%`, background: biome.main }} />
              </span>
              <b className="text-sm tabular-nums">{average}%</b>
              <dl className="flex shrink-0 items-center gap-2.5 text-[11px]">
                {(["onTrack", "atRisk", "overdue", "complete"] as const)
                  .filter((s) => counts[s])
                  .map((s) => (
                    <div key={s} className="flex items-center gap-1" title={statusLabel(s)}>
                      <i aria-hidden className="size-2 rounded-full" style={{ background: TONE[s] }} />
                      <dt className="sr-only">{statusLabel(s)}</dt>
                      <dd className="font-bold tabular-nums">{counts[s]}</dd>
                    </div>
                  ))}
              </dl>
            </>
          ) : (
            <p className="min-w-0 flex-1 truncate text-xs text-muted">{tt("No goals on this island.", "ไม่มีเป้าหมายบนเกาะนี้")}</p>
          )}
          {goals.length ? (
            <button
              type="button"
              onClick={onTimeline}
              title={tt("Timeline", "ไทม์ไลน์")}
              className="grid size-10 shrink-0 place-items-center rounded-xl text-ink transition-colors hover:bg-ink/5"
            >
              <CalendarRange size={17} />
              <span className="sr-only">{tt("Timeline", "ไทม์ไลน์")}</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
