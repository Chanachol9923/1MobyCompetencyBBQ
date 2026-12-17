"use client";

import { Fragment } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BIOMES } from "@/components/idp/biomes";
import { BiomeScene } from "@/components/idp/BiomeScene";
import { CloudBank } from "@/components/idp/CloudBank";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CatalogueCourse, CatalogueStats } from "@/server/learning";
import { COURSE_CATEGORIES, pick, type CourseCategory } from "./model";
import { Moby } from "./Moby";

/**
 * The top of Learning: the three lands of the plan seen from the sky, so this
 * page and the IDP are one world (owner, 2026-12-17). Choosing a group in the
 * filter opens that land across the whole width. Moby says what to study next;
 * the figures are the ones that stood in three cards here before.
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
  const biome = category === "ALL" ? null : BIOMES[category];
  const said = first
    ? late
      ? tt(`${late} ${late === 1 ? "course is" : "courses are"} past due. Start with this one?`, `มี ${late} คอร์สเลยกำหนดแล้ว เริ่มจากอันนี้กันไหม`)
      : first.assigned
        ? tt("This one is due first. Shall we?", "อันนี้ครบกำหนดก่อนเพื่อน ไปเรียนกันไหม")
        : tt("You were in the middle of this one.", "อันนี้เรียนค้างไว้อยู่นะ")
    : tt("Nothing is waiting. Pick anything you like.", "ไม่มีคอร์สค้างแล้ว เลือกที่สนใจได้เลย");

  return (
    <section
      className="relative isolate mb-6 overflow-hidden rounded-[28px] text-white shadow-[0_14px_36px_rgb(16_24_40/.16)] transition-colors duration-700"
      style={{ background: biome?.deep ?? "#14304a" }}
    >
      <div aria-hidden className="absolute inset-0 -z-10 flex">
        {COURSE_CATEGORIES.map((c, i) => {
          const open = category === "ALL" || category === c;
          return (
            <Fragment key={c}>
              {i ? (
                <span className={cn("relative z-10 w-0 transition-opacity duration-500", category !== "ALL" && "opacity-0")}>
                  <CloudBank className="absolute inset-y-[-12%] left-1/2 h-[124%] w-[70px] -translate-x-1/2" />
                </span>
              ) : null}
              <span className="relative min-w-0 basis-0 overflow-hidden transition-[flex-grow] duration-700 ease-[cubic-bezier(.5,0,.2,1)] motion-reduce:transition-none" style={{ flexGrow: open ? 1 : 0.0001 }}>
                <BiomeScene id={BIOMES[c].id} className="biome-behind" />
              </span>
            </Fragment>
          );
        })}
        <span className="absolute inset-0 z-20 bg-gradient-to-t from-black/65 via-black/25 to-black/20" />
        <span className="absolute inset-0 z-20 bg-gradient-to-r from-black/45 to-transparent to-60%" />
      </div>

      <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)] lg:items-center">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight [text-shadow:0_2px_10px_rgb(0_0_0/.45)] sm:text-[32px] sm:leading-tight">{t("nav.lms")}</h1>
          <p className="mt-1 max-w-[46ch] text-sm text-white/95 [text-shadow:0_1px_6px_rgb(0_0_0/.5)]">
            {tt(
              "Courses, one-minute shorts, your learning path and your history, all in one place",
              "หลักสูตร คลิปสั้น เส้นทางการเรียนรู้ และประวัติการเรียนของคุณ รวมไว้ในที่เดียว",
            )}
          </p>
          <dl className="mt-5 grid max-w-[520px] grid-cols-3 gap-2 sm:gap-3">
            {(
              [
                [tt("Completed", "เรียนจบ"), <>{stats.completed}<span className="text-sm font-medium text-white/80"> / {stats.total}</span></>],
                [t("status.inProgress"), stats.inProgress],
                [tt("Overall", "ความคืบหน้ารวม"), `${stats.overall}%`],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col-reverse justify-end rounded-2xl border border-white/20 bg-black/40 px-3 py-2.5 sm:px-4">
                <dt className="truncate text-xs text-white/90">{label}</dt>
                <dd className="text-2xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex min-w-0 items-end gap-2">
          <Moby land={first ? BIOMES[first.category].id : biome?.id} className="w-[84px] shrink-0 sm:w-[112px]" />
          <div className="relative mb-2 min-w-0 flex-1 rounded-2xl bg-white p-4 text-ink shadow-[0_10px_24px_rgb(0_0_0/.3)]">
            <i aria-hidden className="absolute -left-1.5 bottom-6 size-3.5 rotate-45 bg-white" />
            <p className="text-sm leading-snug text-muted">{said}</p>
            {first ? (
              <>
                <p className="mt-0.5 line-clamp-2 font-bold leading-snug">{pick(lang, first.titleEn, first.titleTh)}</p>
                <Link
                  href={`/lms/${first.slug}`}
                  data-travel={BIOMES[first.category].id}
                  className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold text-white transition-transform active:translate-y-0.5"
                  style={{ background: BIOMES[first.category].main, boxShadow: `0 3px 0 ${BIOMES[first.category].edge}` }}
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
