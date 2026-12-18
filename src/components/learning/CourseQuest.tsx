"use client";

import Link from "next/link";
import { ArrowRight, Check, Flag } from "lucide-react";
import { BIOMES } from "@/components/idp/biomes";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { ResumeCourse } from "@/server/learning";
import { pick } from "./model";
import { Moby } from "./Moby";
import { MAP } from "./trail";

/** At most this many stops are drawn; a longer course shows the stretch around where the person is. */
const MOST = 7;

/**
 * The course in progress as a small game on the dashboard (owner, 2026-12-18):
 * its chapters are stops on a short trail up to a flag, Moby stands on the next
 * one, and one button goes on from there.
 */
export function CourseQuest({ course, className }: { course: ResumeCourse | null; className?: string }) {
  const { tt, lang } = useT();
  if (!course || !course.chapterCount) return null;
  const isle = BIOMES[course.category];
  const n = course.chapterCount;
  const at = course.complete ? n : course.doneCount;
  // the window of stops that is drawn
  const from = Math.max(0, Math.min(at - Math.floor(MOST / 2), n - MOST));
  const stops = Array.from({ length: Math.min(n, MOST) }, (_, i) => from + i);
  const href = course.next ? `/lms/${course.slug}?chapter=${course.next.id}` : `/lms/${course.slug}`;
  const left = n - course.doneCount;

  // the stops zigzag up the hill, from the bottom to the flag on the top
  const spots = [...stops.map((_, i) => i), stops.length].map((i) => {
    const k = i / stops.length;
    return { x: i === stops.length ? 50 : i % 2 ? 72 : 28, y: 88 - k * 70 };
  });
  const path = spots.map((p, i) => (i ? `L${p.x} ${p.y}` : `M${p.x} ${p.y}`)).join(" ");

  return (
    <section aria-label={tt("Course in progress", "คอร์สที่กำลังเรียน")} className={cn("flex min-w-0 flex-col overflow-hidden rounded-card border border-line bg-white shadow-[0_2px_10px_rgb(16_24_40/.06)]", className)}>
      <div
        className={cn("relative min-h-[168px] flex-1 overflow-hidden", `quest-${isle.id}`)}
        style={{ background: `linear-gradient(var(--quest-sky, #d7f0fa), var(--quest-ground, ${MAP.ground}) 70%)` }}
      >
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
          <LandOf id={isle.id} />
          <path d={path} fill="none" stroke={`var(--quest-path-edge, ${MAP.pathEdge})`} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={path} fill="none" stroke={`var(--quest-path, ${MAP.path})`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={path} fill="none" stroke={isle.main} strokeWidth="2" strokeDasharray="4 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity=".55" />
        </svg>
        {stops.map((c, i) => {
          const p = spots[i]!;
          const done = c < course.doneCount || course.complete;
          const here = c === at;
          return (
            <span
              key={c}
              className={cn(
                "absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-white text-[11px] font-bold shadow-[0_2px_6px_rgb(16_24_40/.2)]",
                here ? "size-9" : "size-7",
              )}
              style={{ left: `${p.x}%`, top: `${p.y}%`, background: done ? MAP.done : here ? MAP.here : "var(--quest-stop, #fff)", color: done || here ? "#fff" : "var(--quest-stop-ink, #8592a0)" }}
            >
              {done ? <Check size={13} strokeWidth={3.6} /> : c + 1}
            </span>
          );
        })}
        {/* the flag at the end of the course */}
        <span className="absolute -translate-x-1/2 -translate-y-full" style={{ left: `${spots[stops.length]!.x}%`, top: `${spots[stops.length]!.y + 6}%` }}>
          <Flag size={26} fill={course.complete ? "#ffc21a" : MAP.flag} color="#5b6b78" strokeWidth={2} />
        </span>
        {/* Moby on the stop to do next */}
        {!course.complete && stops.includes(at) ? (
          <span aria-hidden className="pointer-events-none absolute w-11 -translate-x-1/2" style={{ left: `${spots[stops.indexOf(at)]!.x}%`, top: `calc(${spots[stops.indexOf(at)]!.y}% - 50px)` }}>
            <Moby land={isle.id} mood="happy" />
          </span>
        ) : null}
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold" style={{ color: `var(--quest-badge-ink, ${isle.main})` }}>
          {tt("Learning now", "กำลังเรียน")}
        </span>
      </div>

      <div className="flex shrink-0 flex-col gap-3 p-4">
        <div className="min-w-0">
          <p className="line-clamp-2 font-bold leading-snug text-ink">{pick(lang, course.titleEn, course.titleTh)}</p>
          <p className="mt-0.5 text-xs text-muted">
            {course.complete
              ? tt("Every chapter done", "เรียนครบทุกบทแล้ว")
              : tt(`${left} ${left === 1 ? "chapter" : "chapters"} to the flag`, `อีก ${left} บทถึงธง`)}
            {course.next ? ` · ${tt(`next: chapter ${course.next.number}`, `ถัดไป: บทที่ ${course.next.number}`)}` : ""}
          </p>
        </div>
        <div
          role="meter"
          aria-label={tt("Chapters done", "บทที่เรียนแล้ว")}
          aria-valuemin={0}
          aria-valuemax={n}
          aria-valuenow={course.doneCount}
          className="flex gap-1"
        >
          {Array.from({ length: n }, (_, i) => (
            <i key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i < course.doneCount ? isle.main : "var(--color-line)" }} />
          ))}
        </div>
        <Link
          href={href}
          data-travel={isle.id}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition-transform active:translate-y-0.5"
          style={{ background: isle.main, boxShadow: `0 3px 0 ${isle.edge}` }}
        >
          {course.complete ? tt("Open the course", "เปิดคอร์ส") : tt("Continue", "เรียนต่อ")} <ArrowRight size={16} />
        </Link>
      </div>
    </section>
  );
}

/** The land behind the trail, after the course's category: a forest hill, an ice field or the desert. */
function LandOf({ id }: { id: "forest" | "forge" | "peaks" }) {
  const far = "var(--quest-far)";
  const deep = `var(--quest-ground-deep, ${MAP.groundDeep})`;
  const cap = "var(--quest-cap, #fff)";
  const prop = "var(--quest-prop)";
  if (id === "peaks")
    return (
      <>
        {/* far dunes, a pyramid where the flag stands, near dunes */}
        <path d="M0 42 Q20 30 40 40 T80 36 T100 38 V100 H0 Z" fill={far} />
        <path d="M36 32 L50 9 L64 32 Z" fill={cap} />
        <path d="M50 9 L64 32 L54 32 Z" fill={deep} opacity=".7" />
        <path d="M0 58 Q25 46 50 56 T100 52 V100 H0 Z" fill={deep} />
        <circle cx="86" cy="14" r="6" fill={prop} opacity=".55" />
      </>
    );
  if (id === "forge")
    return (
      <>
        {/* sharp ice peaks with wide snow, a frozen field in front */}
        <path d="M0 44 L14 24 L26 36 L50 6 L72 32 L86 18 L100 38 V100 H0 Z" fill={far} />
        <path d="M42 17 L50 6 L58 17 L54 15 L50 20 L46 15 Z M10 30 L14 24 L18 30 Z M82 24 L86 18 L90 24 Z" fill={cap} />
        <path d="M0 60 Q30 52 60 58 T100 56 V100 H0 Z" fill={deep} />
        <path d="M8 74 l3 -6 l3 6 Z M88 70 l3 -6 l3 6 Z" fill={prop} opacity=".8" />
      </>
    );
  return (
    <>
      {/* a green hill with a snowy top and pines at its feet */}
      <path d="M0 40 L18 26 L30 34 L50 8 L70 30 L84 22 L100 36 V100 H0 Z" fill={deep} />
      <path d="M44 15 L50 8 L56 15 L52 14 L50 17 L48 14 Z" fill={cap} />
      <path d="M6 80 l5 -12 l5 12 Z M84 76 l5 -12 l5 12 Z M12 64 l4 -9 l4 9 Z" fill={prop} />
    </>
  );
}
