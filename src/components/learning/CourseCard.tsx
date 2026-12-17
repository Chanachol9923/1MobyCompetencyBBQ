"use client";

import Link from "next/link";
import { BookOpen, CalendarClock, Clock, Lock, PlayCircle, Target } from "lucide-react";
import { BIOMES, Emblem } from "@/components/idp/biomes";
import { StatusFlag } from "@/components/idp/StatusFlag";
import { Card } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { formatDateLocale } from "@/lib/datetime";
import { cn } from "@/lib/utils";
import { KindBadge } from "./ChapterContent";
import {
  coverClass, coverPicture,
  categoryDictKey,
  pick,
} from "./model";
import type { CatalogueCourse } from "@/server/learning";

/**
 * One catalogue card. The percentage is this viewer's own progress, computed on
 * the server from `ChapterProgress`, so the card says the same thing on every
 * device the person signs in from.
 */
export function CourseCard({ course }: { course: CatalogueCourse }) {
  const { t, tt, lang } = useT();
  const biome = BIOMES[course.category];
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
            <Emblem id={biome.id} size={12} />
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
        <Link
          href={href}
          data-travel={biome.id}
          className={cn(
            "flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-bold transition-transform active:translate-y-0.5",
            done || firstMissing ? "border-2 bg-white" : "text-white",
          )}
          style={done || firstMissing ? { borderColor: biome.tones[0]!.paleEdge, color: biome.edge } : { background: biome.main, boxShadow: `0 3px 0 ${biome.edge}` }}
        >
          {done
            ? tt("Review course", "ทบทวนหลักสูตร")
            : firstMissing
              ? tt("Locked: see what comes first", "ล็อกอยู่ ดูคอร์สที่ต้องเรียนก่อน")
              : started
                ? t("action.continue")
                : tt("Start course", "เริ่มเรียน")}
        </Link>
      </div>
    </Card>
  );
}
