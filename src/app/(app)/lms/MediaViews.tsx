"use client";

import Link from "next/link";
import { CheckCircle2, Play } from "lucide-react";
import { Button, Card, EmptyState, Progress } from "@/components/ui";
import { pick } from "@/components/learning/model";
import { formatDuration, type ShortCard } from "@/components/learning/media-types";
import { useT } from "@/lib/i18n";

/* ================================================================= shorts */

/** The Shorts tab: a wall of covers; any of them opens the feed on itself. */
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

  const next = shorts.find((s) => !s.completed) ?? shorts[0];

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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {shorts.map((s) => (
          <Link
            key={s.id}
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
        ))}
      </div>
    </>
  );
}
