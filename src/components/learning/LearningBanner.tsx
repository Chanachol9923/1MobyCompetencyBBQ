"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { CatalogueCourse, CatalogueStats } from "@/server/learning";
import { pick, type CourseCategory } from "./model";
import { Moby } from "./Moby";
import { TRAILS } from "./trail";
import { TrailScene } from "./TrailScene";

/** The pale sky the words sit on, the same as the scene's on that land. */
const WASH = { forest: "#eef8fd", forge: "#f1f8fe", peaks: "#fff8ec" } as const;

/**
 * The top of Learning: a walk seen as a flat map, the city at the foot and the
 * flag on the summit (owner, 2026-12-18: lighter and plainer, "more corporate").
 * Moby says what to study next; the figures are the ones that stood in three
 * cards here before.
 */
export function LearningBanner({
  stats,
  category,
  first,
  late,
}: {
  stats: CatalogueStats;
  category: CourseCategory | "ALL";
  /** what to study next: assigned and due soonest, else what was started */
  first: CatalogueCourse | undefined;
  /** how many assigned courses are past their date */
  late: number;
}) {
  const { t, tt, lang } = useT();
  const trail = first ? TRAILS[first.category] : category === "ALL" ? null : TRAILS[category];
  const said = first
    ? late
      ? tt(`${late} ${late === 1 ? "course is" : "courses are"} past due. Start with this one?`, `มี ${late} คอร์สเลยกำหนดแล้ว เริ่มจากอันนี้กันไหม`)
      : first.assigned
        ? tt("This one is due first. Shall we?", "อันนี้ครบกำหนดก่อนเพื่อน ไปเรียนกันไหม")
        : tt("You were in the middle of this one.", "อันนี้เรียนค้างไว้อยู่นะ")
    : tt("Nothing is waiting. Pick anything you like.", "ไม่มีคอร์สค้างแล้ว เลือกที่สนใจได้เลย");

  return (
    <section
      className="learn-banner relative isolate mb-6 overflow-hidden rounded-[28px] border border-[#d6e9f2] bg-(--wash) text-ink shadow-[0_10px_30px_rgb(16_24_40/.08)]"
      style={{ "--wash": WASH[trail?.id ?? "forest"] } as React.CSSProperties}
    >
      <div aria-hidden className="absolute inset-0 -z-10">
        <TrailScene land={trail?.id} className="learn-banner-scene absolute inset-0 size-full" />
        {/* the words are read on the left, over the sky */}
        <span className="learn-banner-fade absolute inset-0 bg-gradient-to-r from-(--wash) via-(--wash)/80 to-transparent to-75% max-lg:bg-gradient-to-b max-lg:via-(--wash)/70 max-lg:to-(--wash)/20" />
      </div>

      <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:items-center">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-[32px] sm:leading-tight">{t("nav.lms")}</h1>
          <p className="mt-1 max-w-[46ch] text-sm text-muted">
            {tt(
              "Courses, one-minute shorts, your learning path and your history, all in one place",
              "หลักสูตร คลิปสั้น เส้นทางการเรียนรู้ และประวัติการเรียนของคุณ รวมไว้ในที่เดียว",
            )}
          </p>
          <dl className="mt-5 grid max-w-[480px] grid-cols-3 gap-2 sm:gap-3">
            {(
              [
                [tt("Completed", "เรียนจบ"), <>{stats.completed}<span className="text-sm font-medium text-muted"> / {stats.total}</span></>],
                [tt("In progress", "กำลังเรียน"), stats.inProgress],
                [tt("Overall", "ภาพรวม"), `${stats.overall}%`],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col-reverse justify-end rounded-2xl bg-white px-3 py-2.5 shadow-[0_2px_8px_rgb(16_24_40/.08)] sm:px-4">
                <dt className="truncate text-xs text-muted">{label}</dt>
                <dd className="text-2xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex min-w-0 items-end gap-2">
          <Moby land={trail?.id} className="w-[84px] shrink-0 sm:w-[104px]" />
          <div className="relative mb-2 min-w-0 flex-1 rounded-2xl bg-white p-4 shadow-[0_10px_24px_rgb(16_24_40/.14)]">
            <i aria-hidden className="absolute -left-1.5 bottom-6 size-3.5 rotate-45 bg-white" />
            <p className="text-sm leading-snug text-muted">{said}</p>
            {first ? (
              <>
                <p className="mt-0.5 line-clamp-2 font-bold leading-snug">{pick(lang, first.titleEn, first.titleTh)}</p>
                <Link
                  href={`/lms/${first.slug}`}
                  data-travel={TRAILS[first.category].id}
                  className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold text-white transition-transform active:translate-y-0.5"
                  style={{ background: TRAILS[first.category].main, boxShadow: `0 3px 0 ${TRAILS[first.category].edge}` }}
                >
                  {first.progress > 0 ? t("action.continue") : tt("Start course", "เริ่มเรียน")} <ArrowRight size={16} />
                </Link>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
