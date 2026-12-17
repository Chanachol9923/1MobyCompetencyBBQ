"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Play } from "lucide-react";
import { Button, Card, EmptyState, Progress } from "@/components/ui";
import { pick } from "@/components/learning/model";
import { formatDuration, type LearningReason, type ShortCard } from "@/components/learning/media-types";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/* ================================================================= shorts */

const REASON: Record<LearningReason, { en: string; th: string }> = {
  assigned: { en: "Assigned to you", th: "ได้รับมอบหมาย" },
  started: { en: "You are studying this", th: "กำลังเรียน" },
  position: { en: "For your position", th: "ตรงกับตำแหน่งของคุณ" },
};

/** The short to open first: they come most relevant first, so the next one not watched, or the first again. */
function nextShort(shorts: ShortCard[]) {
  return shorts.find((s) => !s.completed) ?? shorts[0];
}

/** The big way into Shorts above the assigned courses: one button, no picture. */
export function ShortsButton({ shorts }: { shorts: ShortCard[] }) {
  const { tt } = useT();
  const left = shorts.filter((s) => !s.completed).length;
  const reason = left ? nextShort(shorts).reason : null;

  return (
    <Link
      href={`/lms/shorts?s=${nextShort(shorts).id}`}
      className="group mb-8 flex items-center gap-4 rounded-2xl bg-gradient-to-r from-ink to-[#2b2350] p-5 text-white shadow-sm transition-[box-shadow,transform] duration-200 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.99] sm:gap-6 sm:p-7"
    >
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent transition-transform duration-300 group-hover:scale-105 sm:size-16">
        <Play size={26} fill="currentColor" className="ml-1" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xl font-bold sm:text-2xl">{tt("Watch Shorts", "ดู Shorts")}</span>
        <span className="mt-1 block text-sm text-white/80">
          {left
            ? tt(`Learn in a minute · ${left} new`, `เรียนรู้ใน 1 นาที · ยังไม่ได้ดู ${left} คลิป`)
            : tt("Learn in a minute · all watched", "เรียนรู้ใน 1 นาที · ดูครบแล้ว")}
          {reason === "assigned"
            ? tt(" · starts with a course assigned to you", " · เริ่มจากคอร์สที่คุณได้รับมอบหมาย")
            : reason === "started"
              ? tt(" · starts with a course you are studying", " · เริ่มจากคอร์สที่คุณกำลังเรียน")
              : reason === "position"
                ? tt(" · starts with what fits your position", " · เริ่มจากเรื่องที่ตรงกับตำแหน่งของคุณ")
                : null}
        </span>
      </span>
      <ArrowRight size={24} className="shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
    </Link>
  );
}

/** Columns a course takes on the wall, by how many shorts it has. */
const SPAN = [
  "col-span-1",
  "col-span-2",
  "col-span-2 sm:col-span-3",
  "col-span-2 sm:col-span-3 lg:col-span-4",
  "col-span-2 sm:col-span-3 lg:col-span-5",
  "col-span-full",
];

/** The Shorts tab: covers under their course; any of them opens the feed on itself. */
export function ShortsGrid({ shorts }: { shorts: ShortCard[] }) {
  const { tt, lang } = useT();
  const watched = shorts.filter((s) => s.completed).length;

  if (!shorts.length) {
    return (
      <Card>
        <EmptyState
          title={tt("No shorts yet", "ยังไม่มีคลิปสั้น")}
          hint={tt(
            "Short learning videos appear here once the learning team publishes them.",
            "คลิปการเรียนรู้สั้น ๆ จะแสดงที่นี่เมื่อทีมดูแลการเรียนรู้เผยแพร่",
          )}
        />
      </Card>
    );
  }

  const next = nextShort(shorts);
  // a short is part of a course, so the course is its heading
  const groups: { key: string; course: ShortCard["course"]; items: ShortCard[] }[] = [];
  for (const s of shorts) {
    const key = s.course?.slug ?? "";
    const group = groups.find((g) => g.key === key);
    if (group) group.items.push(s);
    else groups.push({ key, course: s.course, items: [s] });
  }
  groups.sort((a, b) => Number(!a.course) - Number(!b.course));

  return (
    <>
      <Card className="mb-6 flex flex-wrap items-center gap-4 overflow-hidden bg-gradient-to-r from-ink to-[#2b2350] p-5 text-white">
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold">{tt("Learn in a minute", "เรียนรู้ใน 1 นาที")}</p>
          <p className="mt-1 text-sm text-white/75">
            {tt(
              `Short vertical videos — scroll for the next one.`,
              `วิดีโอแนวตั้งสั้น ๆ เลื่อนขึ้นเพื่อดูคลิปถัดไป`,
            )}
          </p>
          <div className="mt-3 flex max-w-xs items-center gap-2 text-xs text-white/75">
            <Progress value={Math.round((watched / shorts.length) * 100)} tone="amber" className="flex-1" />
            <span>
              {watched}/{shorts.length} {tt("watched", "ดูแล้ว")}
            </span>
          </div>
        </div>
        <Link href={`/lms/shorts?s=${next.id}`}>
          <Button className="bg-white text-ink hover:bg-white/90">
            <Play size={16} fill="currentColor" />
            {watched === shorts.length
              ? tt("Watch again", "ดูอีกครั้ง")
              : watched
                ? tt("Keep watching", "ดูต่อ")
                : tt("Start watching", "เริ่มดู")}
          </Button>
        </Link>
      </Card>

      <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
        {groups.map(({ key, course, items }) => (
          <section
            key={key}
            className={cn("grid grid-cols-subgrid content-start gap-y-2", SPAN[Math.min(items.length, SPAN.length) - 1])}
          >
            <h3 className="col-span-full min-h-14 text-sm font-bold leading-snug text-ink">
              {/* the line stays when empty, so the course names line up */}
              <span className={cn("block min-h-4 text-[11px] font-semibold", items[0].reason === "assigned" ? "text-accent" : "text-muted")}>
                {items[0].reason ? tt(REASON[items[0].reason].en, REASON[items[0].reason].th) : null}
              </span>
              {course ? (
                <Link href={`/lms/${course.slug}`} data-travel="sky" className="line-clamp-2 transition-colors hover:text-brand">
                  {pick(lang, course.titleEn, course.titleTh)}
                </Link>
              ) : (
                tt("Other shorts", "คลิปอื่น ๆ")
              )}
            </h3>
            {items.map((s) => (
              <ShortTile key={s.id} short={s} />
            ))}
          </section>
        ))}
      </div>
    </>
  );
}

function ShortTile({ short: s }: { short: ShortCard }) {
  const { lang } = useT();
  return (
    <Link
      href={`/lms/shorts?s=${s.id}`}
      className="group relative block aspect-[9/16] overflow-hidden rounded-xl bg-ink"
    >
      {s.posterUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={s.posterUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-brand to-accent">
          <Play size={32} className="text-white/80" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
      <span className="absolute right-2 top-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white">
        {formatDuration(s.durationSec)}
      </span>
      {s.completed ? (
        <span className="absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-success text-white">
          <CheckCircle2 size={14} />
        </span>
      ) : null}
      <div className="absolute inset-x-0 bottom-0 p-2.5 text-white">
        {s.competency ? (
          <p className="truncate text-[10px] font-medium uppercase tracking-wide text-white/70">
            {pick(lang, s.competency.nameEn, s.competency.nameTh)}
          </p>
        ) : null}
        <p className="line-clamp-2 text-[13px] font-bold leading-snug">
          {pick(lang, s.titleEn, s.titleTh)}
        </p>
      </div>
    </Link>
  );
}
