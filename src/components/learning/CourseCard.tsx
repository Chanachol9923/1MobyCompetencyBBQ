"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, BookOpen, CalendarClock, Check, Clock, Flag, Lock, PlayCircle, Target } from "lucide-react";
import { StatusFlag } from "@/components/idp/StatusFlag";
import { Card, Modal } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { formatDateLocale } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { KindBadge } from "./ChapterContent";
import { TRAILS, TrailIcon } from "./trail";
import {
  coverClass, coverPicture,
  categoryDictKey,
  pick,
} from "./model";
import type { CatalogueCourse } from "@/server/learning";
import type { RequiredCourse } from "@/server/course-prerequisites";

/**
 * One catalogue card. The percentage is this viewer's own progress, computed on
 * the server from `ChapterProgress`, so the card says the same thing on every
 * device the person signs in from.
 */
export function CourseCard({ course }: { course: CatalogueCourse }) {
  const { t, tt, lang } = useT();
  const biome = TRAILS[course.category];
  const progress = course.progress;
  const started = progress > 0;
  const done = progress >= 100;
  const title = pick(lang, course.titleEn, course.titleTh);
  const description = course.descriptionEn
    ? pick(lang, course.descriptionEn, course.descriptionTh)
    : null;
  const href = `/lms/${course.slug}`;
  // locked until the courses it builds on are completed (decided on the server)
  const missing = course.lock?.locked ? course.lock.missing : [];
  const firstMissing = missing[0];
  const [way, setWay] = useState(false);

  return (
    <Card className="flex flex-col overflow-hidden rounded-2xl transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-[0_16px_34px_rgb(16_24_40/.14)]">
      <Link
        href={href}
        data-travel={biome.id}
        aria-label={tt(`Open ${course.titleEn}`, `เปิดหลักสูตร ${title}`)}
        className={cn(
          "relative grid h-32 place-items-center bg-gradient-to-br text-white/90",
          coverClass(course.cover),
        )}
        style={coverPicture(course.cover)}
      >
        {firstMissing ? <Lock size={36} strokeWidth={1.5} className="drop-shadow-md" /> : <PlayCircle size={40} strokeWidth={1.5} className="drop-shadow-md" />}
        {done ? (
          <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-white py-0.5 pl-1.5 pr-2.5 text-[11px] font-bold text-[#00800f]">
            <StatusFlag kind="cleared" biome={biome} className="h-5 w-4" />
            {tt("Cleared", "เคลียร์แล้ว")}
          </span>
        ) : course.assigned ? (
          <span
            className={cn(
              "absolute right-3 top-3 rounded-full px-2 py-0.5 text-[11px] font-bold",
              course.assigned.overdue ? "bg-accent text-white" : "bg-white/90 text-accent",
            )}
          >
            {course.assigned.overdue
              ? tt("Overdue", "เลยกำหนด")
              : tt("Assigned", "ได้รับมอบหมาย")}
          </span>
        ) : null}
        {course.level ? (
          <span className="absolute bottom-3 left-3 rounded-full bg-black/25 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
            {tt(`Level ${course.level}`, `ระดับ ${course.level}`)}
          </span>
        ) : null}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 text-sm font-bold leading-snug text-ink">
            {title}
          </h3>
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold",
            )}
            style={{ background: biome.tones[0]!.pale, color: biome.edge }}
            title={pick(lang, biome.nameEn, biome.nameTh)}
          >
            <TrailIcon id={biome.id} size={12} />
            {t(categoryDictKey(course.category))}
          </span>
        </div>

        {course.assigned ? (
          <p className="mt-1.5 flex items-start gap-1.5 rounded-md bg-accent/5 px-2 py-1.5 text-[11px] leading-snug text-ink">
            <Target size={12} className="mt-0.5 shrink-0 text-accent" />
            <span>
              {tt(
                `From your assessment: ${course.assigned.competencyNameEn} is at ${course.assigned.score}, your position expects ${course.assigned.expected}`,
                `จากผลประเมิน: ${course.assigned.competencyNameTh ?? course.assigned.competencyNameEn} ได้ระดับ ${course.assigned.score} ตำแหน่งของคุณคาดหวังระดับ ${course.assigned.expected}`,
              )}
            </span>
          </p>
        ) : description ? (
          <p className="mt-1.5 line-clamp-2 text-xs text-muted">{description}</p>
        ) : null}

        {course.assigned && !done ? (
          <p
            className={cn(
              "mt-1.5 flex items-center gap-1.5 text-[11px] font-medium",
              course.assigned.overdue ? "text-accent" : "text-muted",
            )}
          >
            <CalendarClock size={12} className="shrink-0" />
            {course.assigned.overdue
              ? tt(
                  `Overdue — was due ${formatDateLocale(course.assigned.dueAt, "en-GB")}`,
                  `เลยกำหนดแล้ว — ครบกำหนด ${formatDateLocale(course.assigned.dueAt, "th-TH")}`,
                )
              : tt(
                  `Due ${formatDateLocale(course.assigned.dueAt, "en-GB")}`,
                  `ครบกำหนด ${formatDateLocale(course.assigned.dueAt, "th-TH")}`,
                )}
          </p>
        ) : null}

        {firstMissing ? (
          <p className="mt-1.5 flex items-start gap-1.5 rounded-md bg-surface px-2 py-1.5 text-[11px] leading-snug text-ink">
            <Lock size={12} className="mt-0.5 shrink-0 text-muted" />
            <span>
              {tt("Complete ", "เรียน ")}
              <Link href={`/lms/${firstMissing.slug}`} data-travel={biome.id} className="font-semibold text-brand hover:underline">
                {pick(lang, firstMissing.titleEn, firstMissing.titleTh)}
              </Link>
              {missing.length > 1
                ? tt(` and ${missing.length - 1} more first`, ` และอีก ${missing.length - 1} คอร์สให้จบก่อน`)
                : tt(" first", " ให้จบก่อน")}
            </span>
          </p>
        ) : null}

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {course.kinds.map((k) => (
            <KindBadge key={k} kind={k} />
          ))}
        </div>

        <div className="mt-3 flex items-center gap-4 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Clock size={13} /> {course.hours} {tt("hours", "ชั่วโมง")}
          </span>
          <span className="inline-flex items-center gap-1">
            <BookOpen size={13} /> {course.chapterCount}{" "}
            {tt("lessons", "บทเรียน")}
          </span>
        </div>

        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-[11px] text-muted">
            <span>{t("label.progress")}</span>
            <span className="font-medium text-ink">{progress}%</span>
          </div>
          <span className="block h-2 overflow-hidden rounded-full bg-line">
            <i className="block h-full rounded-full" style={{ width: `${progress}%`, background: done ? "#00a815" : biome.main }} />
          </span>
        </div>

        <div className="mt-4 flex-1" />
        {firstMissing ? (
          // locked: show the way to it first, rather than a page that only says no
          <button
            type="button"
            onClick={() => setWay(true)}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 bg-white px-4 text-sm font-bold transition-transform active:translate-y-0.5"
            style={{ borderColor: biome.tones[0]!.paleEdge, color: biome.edge }}
          >
            <Lock size={15} />
            {tt("Locked: see what comes first", "ล็อกอยู่ ดูคอร์สที่ต้องเรียนก่อน")}
          </button>
        ) : (
          <Link
            href={href}
            data-travel={biome.id}
            className={cn(
              "flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-bold transition-transform active:translate-y-0.5",
              done ? "border-2 bg-white" : "text-white",
            )}
            style={done ? { borderColor: biome.tones[0]!.paleEdge, color: biome.edge } : { background: biome.main, boxShadow: `0 3px 0 ${biome.edge}` }}
          >
            {done ? tt("Review course", "ทบทวนหลักสูตร") : started ? t("action.continue") : tt("Start course", "เริ่มเรียน")}
          </Link>
        )}
      </div>
      {course.lock ? <WayIn open={way} onClose={() => setWay(false)} title={title} level={course.level} required={course.lock.required} /> : null}
    </Card>
  );
}

/**
 * The way to a locked course (owner, 2026-12-18): the courses it needs, from
 * the bottom up like every way in this app, the one to take next marked, and
 * the locked course at the top.
 */
function WayIn({
  open,
  onClose,
  title,
  level,
  required,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  level: number | null;
  required: RequiredCourse[];
}) {
  const { tt, lang } = useT();
  // a trail read from the top down to the course the person picked (owner, 2026-12-18):
  // the path says it, so the words stay few
  const next = required.find((r) => !r.complete);
  // numbered as on the path: 2.1 is the first course of level 2
  const nth = (l: number | null, upTo: number) => `${l ?? ""}${l ? "." : ""}${required.slice(0, upTo).filter((r) => r.level === l).length + 1}`;
  return (
    <Modal
      open={open}
      onClose={onClose}
      width="max-w-lg"
      title={tt("Learning path", "เส้นทางการเรียน")}
      subtitle={tt("Levels cannot be skipped. Follow the path to open it.", "ข้ามระดับไม่ได้ เรียนตามเส้นทางเพื่อเปิดคอร์สนี้")}
    >
      <ol className="relative px-1 py-2">
        {required.map((r, i) => {
          const isNext = r === next;
          return (
            <li key={r.id} className="relative flex gap-4 pb-8">
              {/* the trail down to the next stop: walked (green) or still ahead (dashed) */}
              <i
                aria-hidden
                className={cn(
                  "absolute left-[23px] top-12 bottom-0 w-0",
                  r.complete ? "border-l-[3px] border-success" : "border-l-[3px] border-dashed border-line-2",
                )}
              />
              <span
                className={cn(
                  "relative z-10 grid size-12 shrink-0 place-items-center rounded-full text-sm font-extrabold tabular-nums",
                  r.complete
                    ? "bg-success text-white"
                    : isNext
                      ? "bg-brand text-white ring-[5px] ring-brand/20"
                      : "border-2 border-line-2 bg-[var(--color-card)] text-muted",
                )}
              >
                {r.complete ? <Check size={18} strokeWidth={3} /> : nth(r.level, i)}
              </span>
              <span className={cn("min-w-0 flex-1 pt-2.5", !r.complete && !isNext && "opacity-70")}>
                <span className="block text-base font-semibold leading-snug text-ink">{pick(lang, r.titleEn, r.titleTh)}</span>
                {isNext ? (
                  <Link
                    href={`/lms/${r.slug}`}
                    onClick={onClose}
                    className="mt-3 flex min-h-11 w-fit items-center gap-1.5 rounded-lg bg-brand px-4 text-sm font-bold text-white"
                  >
                    {r.progress > 0 ? tt(`Continue · ${r.progress}%`, `เรียนต่อ · ${r.progress}%`) : tt("Start here", "เริ่มที่นี่")}
                    <ArrowRight size={15} />
                  </Link>
                ) : null}
              </span>
            </li>
          );
        })}
        {/* the end of the trail: the course they want */}
        <li className="relative flex gap-4">
          <span className="relative z-10 grid size-12 shrink-0 place-items-center rounded-full bg-accent text-white shadow-[0_6px_16px_rgb(240_81_35/.35)]">
            <Flag size={20} strokeWidth={2.5} />
          </span>
          <span className="min-w-0 flex-1 rounded-xl border-2 border-accent/40 bg-accent/5 px-4 py-3">
            <span className="flex items-center gap-1.5 text-xs font-bold text-accent">
              <Lock size={11} />
              {tt(`The course you want · ${nth(level, required.length)}`, `คอร์สที่คุณเลือก · ${nth(level, required.length)}`)}
            </span>
            <span className="mt-1 block text-base font-bold leading-snug text-ink">{title}</span>
          </span>
        </li>
      </ol>
    </Modal>
  );
}
