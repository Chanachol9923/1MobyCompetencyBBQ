"use client";

import type { CSSProperties, ReactNode } from "react";
import { Check } from "lucide-react";
import { badgeIcon, badgeTone } from "@/components/profile/BadgeMedal";
import { StreakFlame } from "@/components/streak/StreakFlame";
import { AROUND, dayToDate, type Milestone, type StreakDay } from "@/lib/streak";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Reward = {
  points: number;
  badge: Milestone["badge"];
  /** paid already, because the day was fed */
  got: boolean;
};

/** From here a lump of points is drawn as treasure rather than a coin. */
const TREASURE_FROM = 50;

/** What a day pays on top of the daily point, or null on an ordinary day. */
export function rewardOn(day: StreakDay, track: Milestone[]): Reward | null {
  const got = day.state === "fire";
  const hits = track.filter(
    // a badge already in the collection is not earned again
    (m) => m.day > day.from && m.day <= day.to && (m.points > 0 || !m.done) && (got || !m.done),
  );
  if (!hits.length) return null;
  return {
    points: hits.reduce((n, m) => n + m.points, 0),
    badge: hits.find((m) => m.badge)?.badge ?? null,
    got,
  };
}

/**
 * Seven days with today in the middle: what the last three were, and what the
 * next three hold. Today is the biggest; a day with a reward stands between it
 * and an ordinary day. It is a grey dashed circle until it is collected, then
 * takes its colour: a gold coin for points, treasure for a big lump, the badge
 * in its own colours. Rewards stand still; the owner did not
 * want them animated.
 */
export function StreakDays({ around, track, icy }: { around: StreakDay[]; track: Milestone[]; icy: boolean }) {
  const { tt, lang } = useT();
  return (
    <ol
      className="-mx-2 grid grid-cols-7 sm:mx-auto sm:w-[420px] md:col-span-2 xl:col-span-1 xl:mx-0 xl:w-[420px]"
      aria-label={tt("The days around today", "วันก่อนหน้าและวันถัดไป")}
    >
      {around.map((d, i) => {
        const offset = i - AROUND;
        const today = offset === 0;
        const reward = rewardOn(d, track);
        const weekday = dayToDate(d.day).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", {
          weekday: lang === "th" ? "narrow" : "short",
          timeZone: "UTC",
        });
        const name = reward?.badge ? (lang === "th" ? (reward.badge.nameTh ?? reward.badge.nameEn) : reward.badge.nameEn) : null;
        return (
          <li key={d.day} className="flex flex-col items-center gap-1.5" aria-current={today ? "date" : undefined}>
            {/* as tall as the biggest circle, so the row is the same height every day */}
            <span className="grid h-[60px] place-items-center">
              <span
                className={cn("grid", !reward && "animate-streak-dot")}
                style={{ "--delay": `${0.15 + i * 0.09}s` } as CSSProperties}
                title={reward ? [name, reward.points ? `+${reward.points}` : null].filter(Boolean).join(" ") : undefined}
              >
                {reward ? (
                  <RewardDay reward={reward} today={today} />
                ) : (
                  <PlainDay day={d} today={today} icy={icy} />
                )}
              </span>
            </span>
            <span
              className={cn(
                "whitespace-nowrap text-xs leading-none",
                today ? "font-bold text-ink" : reward ? "font-semibold text-ink" : "text-muted",
              )}
            >
              {today ? tt("Today", "วันนี้") : weekday}
            </span>
            {reward ? (
              <span className="sr-only">
                {name} +{reward.points} {tt("points", "คะแนน")}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function PlainDay({ day, today, icy }: { day: StreakDay; today: boolean; icy: boolean }) {
  const fed = day.state === "fire";
  return (
    <span
      className={cn(
        "grid place-items-center rounded-full",
        today ? "size-9 sm:size-12" : "size-7 sm:size-9",
        fed
          ? "bg-[#fff1e3]"
          : day.state === "ice"
            ? "bg-[#e6f6ff]"
            : day.state === "ahead"
              ? "border-2 border-dashed border-line-2/70"
              : "bg-surface",
        today && "ring-2 ring-offset-2",
        today && (icy ? "ring-[#3ea6f5]" : "ring-[#ff8a1f]"),
        today && !fed && !icy && "animate-today-pulse",
      )}
    >
      {fed ? (
        <StreakFlame size={today ? 24 : 16} alive={today} />
      ) : day.state === "ice" ? (
        <StreakFlame size={15} look="ice" alive={false} bare />
      ) : today ? (
        <StreakFlame size={22} look={icy ? "ice" : "ember"} alive={false} bare />
      ) : null}
    </span>
  );
}

function RewardDay({ reward, today }: { reward: Reward; today: boolean }) {
  const { points, badge, got } = reward;
  const kind = badge ? "badge" : points >= TREASURE_FROM ? "treasure" : "coin";
  const Icon = badge ? badgeIcon(badge.key) : null;

  const face: ReactNode = Icon ? <Icon className="size-4 sm:size-[21px]" strokeWidth={2.3} /> : `+${points}`;
  return (
    <span className={cn("relative grid place-items-center", today ? "size-9 sm:size-12" : "size-[34px] sm:size-[42px]")}>
      <span
        className={cn(
          "relative grid size-full place-items-center overflow-hidden rounded-full border-2 text-[11px] font-black tabular-nums sm:text-sm",
          !got
            ? "border-dashed border-line-2 bg-white text-muted"
            : badge
              ? cn("border-white bg-gradient-to-br text-white", badgeTone(badge))
              : kind === "treasure"
                ? "border-white bg-gradient-to-br from-[#8a4fe0] to-[#d63f8c] text-white shadow-[0_4px_14px_rgba(138,79,224,.4)]"
                : "border-white bg-gradient-to-br from-[#ffe27a] to-[#ffb41f] text-[#7a3d00] shadow-[0_4px_14px_rgba(255,170,30,.45)]",
        )}
      >
        {face}
      </span>
      {got ? (
        <span className="absolute -bottom-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-success text-white ring-2 ring-white">
          <Check size={10} strokeWidth={4} />
        </span>
      ) : badge && points ? (
        <span className="absolute -bottom-2.5 rounded-full bg-white px-1.5 text-[10px] font-extrabold leading-[14px] tabular-nums text-muted shadow-sm ring-1 ring-line">
          +{points}
        </span>
      ) : null}
      {today ? (
        <span aria-hidden className="absolute -inset-1 rounded-full ring-2 ring-[#ff8a1f]" />
      ) : null}
    </span>
  );
}
