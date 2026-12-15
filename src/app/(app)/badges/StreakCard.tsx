"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { badgeIcon, badgeTone } from "@/components/profile/BadgeMedal";
import { Burst } from "@/components/streak/StreakCheckIn";
import { StreakFlame, type FlameLook } from "@/components/streak/StreakFlame";
import {
  STREAK_DAY_POINTS,
  nextMilestone,
  type Milestone,
  type StreakPhase,
  type StreakState,
} from "@/lib/streak";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useCountUp } from "./useCountUp";

export const LOOK_OF: Record<StreakPhase, FlameLook> = {
  lit: "fire",
  thawing: "ice",
  waiting: "ember",
  frozen: "ice",
  none: "ember",
};

/**
 * The learning streak (src/lib/streak.ts) as a road of milestones: the flame
 * and its number, how far the next reward is, the last seven days, and below
 * them every reward along the way. Feeding the fire once a day moves it on;
 * 1–3 missed days freeze it, more turn it to stone.
 */
export function StreakCard({ streak, track }: { streak: StreakState; track: Milestone[] }) {
  const { tt, lang } = useT();
  const { days, phase, missed, lost, week, thaw } = streak;
  const icy = phase === "frozen" || phase === "thawing";
  const shown = useCountUp(days);
  const [bursts, setBursts] = useState(0);
  // after mount: the server rounds the sparks' positions differently, so they are drawn here only
  useEffect(() => {
    if (phase === "lit") setBursts((n) => n || 1);
  }, [phase]);
  const look = phase === "none" && lost > 0 ? "stone" : LOOK_OF[phase];
  const dayLabels = week.map((_, i) =>
    new Date(Date.now() - (6 - i) * 86_400_000).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", {
      weekday: "narrow",
      timeZone: "Asia/Bangkok",
    }),
  );
  const fedToday = phase === "lit" || phase === "thawing";
  const need = thaw?.need ?? 1;
  const left = thaw ? thaw.need - thaw.done : 0;
  const next = nextMilestone(track, days);

  const status =
    phase === "lit"
      ? tt("Fed today. Come back tomorrow to keep it burning.", "วันนี้เติมไฟแล้ว พรุ่งนี้กลับมาเติมต่อ")
      : phase === "waiting"
        ? tt("Not fed yet today.", "วันนี้ยังไม่ได้เติมไฟ")
        : phase === "thawing"
          ? tt(
              `Melting: ${thaw!.done} of ${need}. Learn ${left} more ${left === 1 ? "day" : "days"} in a row.`,
              `กำลังละลาย ${thaw!.done}/${need} เข้าเรียนติดกันอีก ${left} วันไฟจะกลับมาลุก`,
            )
          : phase === "frozen"
            ? thaw && thaw.done > 0
              ? tt(
                  `Melted ${thaw.done} of ${need}. Learn today to keep it melting.`,
                  `ละลายไป ${thaw.done}/${need} แล้ว เข้าเรียนวันนี้เพื่อละลายต่อ`,
                )
              : tt(
                  `Frozen after ${missed} missed ${missed === 1 ? "day" : "days"}. Learn ${need} ${need === 1 ? "day" : "days"} in a row to melt it.`,
                  `ไฟแข็งตัว (ขาด ${missed} วัน) เข้าเรียนติดกัน ${need} วันเพื่อละลาย`,
                )
            : lost > 0
              ? tt(`The ${lost}-day fire went out. Light a new one today.`, `ไฟ ${lost} วันดับไปแล้ว จุดไฟใหม่ได้วันนี้`)
              : tt("Open Learning to light your fire.", "เข้าหน้าการเรียนรู้เพื่อจุดไฟ");

  const nextName = next?.badge ? (lang === "th" ? (next.badge.nameTh ?? next.badge.nameEn) : next.badge.nameEn) : null;

  return (
    <Card className="mb-10 overflow-hidden">
      <div className="grid gap-x-10 gap-y-6 p-5 sm:p-6 lg:grid-cols-[auto_1fr_auto] lg:items-center">
        {/* the fire */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => phase === "lit" && setBursts((n) => n + 1)}
            className={cn(
              "animate-streak-pop relative grid h-[92px] w-[76px] shrink-0 place-items-center rounded-2xl",
              phase === "lit" ? "cursor-pointer" : "cursor-default",
            )}
            aria-label={tt(`${days}-day streak`, `ไฟต่อเนื่อง ${days} วัน`)}
          >
            <span key={bursts} className={cn("grid", bursts > 1 && "animate-streak-whoosh")}>
              <StreakFlame look={look} size={68} bare />
            </span>
            {bursts > 0 && phase === "lit" ? <Burst key={`burst${bursts}`} scale={0.6} /> : null}
          </button>
          <div>
            <p
              className={cn(
                "text-6xl font-black leading-none tabular-nums",
                phase === "lit" ? "text-[#ff5a00]" : icy ? "text-[#2b8fd9]" : "text-ink",
              )}
            >
              {shown}
              <span className="ml-1.5 text-base font-semibold text-muted">{tt(days === 1 ? "day" : "days", "วัน")}</span>
            </p>
            <p className="mt-1.5 text-xs font-medium text-muted">{tt("Learning streak", "ไฟการเรียนต่อเนื่อง")}</p>
          </div>
        </div>

        {/* what is next */}
        <div className="min-w-0">
          {next ? (
            <p className="text-balance text-xl font-bold leading-snug text-ink">
              {tt(`${next.left} more ${next.left === 1 ? "day" : "days"} to `, `อีก ${next.left} วัน รับ `)}
              <span className={icy ? "text-[#2b8fd9]" : "text-[#e84a00]"}>
                {nextName
                  ? tt(`the ${nextName} badge and +${next.points} points`, `เหรียญ${nextName} และ +${next.points} คะแนน`)
                  : tt(`+${next.points} points`, `+${next.points} คะแนน`)}
              </span>
            </p>
          ) : null}
          <p className="mt-1 text-sm text-muted">{status}</p>
          {thaw ? (
            <span
              className="mt-2 flex gap-1"
              aria-label={tt(`melted ${thaw.done} of ${thaw.need}`, `ละลาย ${thaw.done}/${thaw.need}`)}
            >
              {Array.from({ length: thaw.need }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    "animate-streak-dot h-1.5 w-8 rounded-full",
                    i < thaw.done ? "bg-[#3ea6f5]" : "bg-[#d5ecfb]",
                  )}
                  style={{ "--delay": `${0.4 + i * 0.1}s` } as CSSProperties}
                />
              ))}
            </span>
          ) : null}
          {!fedToday ? (
            <Link href="/lms" className="mt-3 inline-block">
              <Button size="sm">
                {tt(`Feed the fire · +${STREAK_DAY_POINTS} point`, `เติมไฟวันนี้ · +${STREAK_DAY_POINTS} คะแนน`)}
              </Button>
            </Link>
          ) : null}
        </div>

        {/* the last seven days */}
        <ol className="flex justify-between gap-2 lg:justify-end" aria-label={tt("Last seven days", "เจ็ดวันล่าสุด")}>
          {week.map((d, i) => {
            const isToday = i === week.length - 1;
            return (
              <li key={i} className="flex flex-col items-center gap-2">
                <span
                  className={cn(
                    "animate-streak-dot grid size-8 place-items-center sm:size-9 rounded-full",
                    d === "fire" ? "bg-[#fff1e3]" : d === "ice" ? "bg-[#e6f6ff]" : "bg-surface",
                    isToday && "ring-2 ring-offset-2",
                    isToday && (icy ? "ring-[#3ea6f5]" : "ring-[#ff8a1f]"),
                  )}
                  style={{ "--delay": `${0.2 + i * 0.06}s` } as CSSProperties}
                >
                  {d === "fire" ? (
                    <StreakFlame size={17} alive={isToday} />
                  ) : d === "ice" ? (
                    <StreakFlame size={15} look="ice" alive={false} bare />
                  ) : null}
                </span>
                <span className={cn("text-[11px] leading-none", isToday ? "font-bold text-ink" : "text-muted")}>
                  {isToday && fedToday ? `+${STREAK_DAY_POINTS}` : dayLabels[i]}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <MilestoneTrack days={days} track={track} icy={icy} />
    </Card>
  );
}

/**
 * Every reward along the streak, the same distance apart whatever the days
 * between them, because what matters is the order. On a narrow screen it
 * scrolls sideways and opens with the next reward in the middle.
 */
function MilestoneTrack({ days, track, icy }: { days: number; track: Milestone[]; icy: boolean }) {
  const { tt, lang } = useT();
  const scroller = useRef<HTMLOListElement>(null);
  const nextIndex = track.findIndex((m) => !m.done && m.day > days);

  useEffect(() => {
    const box = scroller.current;
    const stop = box?.children[nextIndex] as HTMLElement | undefined;
    // scrolls the track itself, never the page
    if (box && stop) box.scrollLeft = stop.offsetLeft - (box.clientWidth - stop.offsetWidth) / 2;
  }, [nextIndex]);

  return (
    <ol
      ref={scroller}
      className="scroll-thin relative flex overflow-x-auto border-t border-line/70 bg-[#fbfbfc] px-3 pb-4 pt-6"
      aria-label={tt("Streak rewards", "รางวัลระหว่างทาง")}
    >
      {track.map((m, i) => {
        const from = i === 0 ? 0 : track[i - 1].day;
        const fill = Math.max(0, Math.min(1, (days - from) / Math.max(1, m.day - from)));
        const isNext = i === nextIndex;
        const Icon = m.badge ? badgeIcon(m.badge.key) : null;
        const badgeName = m.badge ? (lang === "th" ? (m.badge.nameTh ?? m.badge.nameEn) : m.badge.nameEn) : null;
        return (
          <li
            key={`${m.day}-${m.badge?.key ?? "points"}`}
            className="relative flex min-w-[92px] flex-1 flex-col items-center text-center"
            aria-current={isNext ? "step" : undefined}
          >
            {/* the stretch of road from the stop before */}
            <span
              aria-hidden
              className={cn(
                "absolute right-1/2 top-[21px] h-1.5 overflow-hidden bg-line",
                i === 0 ? "w-1/2 rounded-l-full" : "w-full",
              )}
            >
              <span
                className={cn("animate-track-fill absolute inset-0 origin-left", icy ? "bg-[#3ea6f5]" : "bg-[#ff8a1f]")}
                style={{ "--fill": fill, "--delay": `${0.3 + i * 0.12}s` } as CSSProperties}
              />
            </span>
            <span
              className={cn(
                "relative z-10 grid size-12 place-items-center rounded-full text-sm font-extrabold tabular-nums ring-4 ring-[#fbfbfc]",
                m.done
                  ? m.badge
                    ? cn("bg-gradient-to-br text-white", badgeTone(m.badge))
                    : icy
                      ? "bg-[#2b8fd9] text-white"
                      : "bg-[#e84a00] text-white"
                  : isNext
                    ? cn(
                        "border-2 bg-white",
                        icy ? "border-[#3ea6f5] text-[#2b8fd9]" : "animate-track-next border-[#ff8a1f] text-[#e84a00]",
                      )
                    : "border-2 border-line bg-white text-muted",
              )}
            >
              {Icon ? <Icon size={22} strokeWidth={2.3} /> : `+${m.points}`}
              {m.done ? (
                <span className="absolute -bottom-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-success text-white ring-2 ring-white">
                  <Check size={10} strokeWidth={4} />
                </span>
              ) : null}
            </span>
            <span className={cn("mt-2 text-xs font-bold tabular-nums", isNext || m.done ? "text-ink" : "text-muted")}>
              {tt(`Day ${m.day}`, `${m.day} วัน`)}
            </span>
            <span className="mt-0.5 px-1 text-[11px] leading-tight text-muted">
              {badgeName ?? tt("Points", "คะแนน")}
              {m.badge && m.points ? <span className="block">+{m.points}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
