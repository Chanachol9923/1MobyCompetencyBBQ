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
 * next three hold. A day with a reward is bigger and has its own colour and
 * movement: a gold coin for points, treasure for a big lump, and the badge
 * itself in its own colours.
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
            <span className="grid h-[68px] place-items-center">
              <span
                className="animate-streak-dot grid"
                style={{ "--delay": `${0.15 + i * 0.09}s` } as CSSProperties}
                title={reward ? [name, reward.points ? `+${reward.points}` : null].filter(Boolean).join(" ") : undefined}
              >
                {reward ? (
                  <RewardDay reward={reward} soon={!reward.got && offset <= 1} today={today} />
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

function RewardDay({ reward, soon, today }: { reward: Reward; soon: boolean; today: boolean }) {
  const { points, badge, got } = reward;
  const kind = badge ? "badge" : points >= TREASURE_FROM ? "treasure" : "coin";
  const Icon = badge ? badgeIcon(badge.key) : null;

  const face: ReactNode = Icon ? <Icon className="size-5 sm:size-7" strokeWidth={2.3} /> : `+${points}`;
  return (
    <span className={cn("grid", !got && (soon ? "animate-reward-wiggle" : "animate-reward-bob"))}>
      <span className="relative grid size-11 place-items-center sm:size-14">
        {/* light turning behind the rarer ones */}
        {kind !== "coin" && !got ? (
          <span
            aria-hidden
            className={cn(
              "reward-halo absolute -inset-[5px] rounded-full opacity-80 blur-[3px]",
              kind === "badge"
                ? "bg-[conic-gradient(#ffd23f,#ff8a1f00_22%,#ff5a00_45%,#ff5a0000_68%,#ffd23f)]"
                : "bg-[conic-gradient(#e0559b,#7a5af800_22%,#3ea6f5_45%,#7a5af800_68%,#e0559b)]",
            )}
          />
        ) : null}
        <span
          className={cn(
            "relative grid size-full place-items-center overflow-hidden rounded-full border-2 border-white text-sm font-black tabular-nums sm:text-lg",
            badge
              ? cn("bg-gradient-to-br text-white", badgeTone(badge))
              : kind === "treasure"
                ? "bg-gradient-to-br from-[#8a4fe0] to-[#d63f8c] text-white shadow-[0_4px_14px_rgba(138,79,224,.4)]"
                : "bg-gradient-to-br from-[#ffe27a] to-[#ffb41f] text-[#7a3d00] shadow-[0_4px_14px_rgba(255,170,30,.45)]",
          )}
        >
          {face}
          {!got ? (
            <span
              aria-hidden
              className="animate-reward-sheen absolute inset-y-0 left-0 w-2/5 bg-gradient-to-r from-transparent via-white/60 to-transparent"
            />
          ) : null}
        </span>
        {!got ? <Twinkles colour={kind === "treasure" ? "#c98bff" : "#ffc21f"} /> : null}
        {got ? (
          <span className="absolute -bottom-0.5 -right-0.5 grid size-[18px] place-items-center rounded-full bg-success text-white ring-2 ring-white">
            <Check size={11} strokeWidth={4} />
          </span>
        ) : badge && points ? (
          <span className="absolute -bottom-1.5 rounded-full bg-white px-1.5 text-[11px] font-extrabold leading-4 tabular-nums text-[#c43d00] shadow-sm ring-1 ring-line">
            +{points}
          </span>
        ) : null}
        {today ? (
          <span aria-hidden className="absolute -inset-1 rounded-full ring-2 ring-[#ff8a1f]" />
        ) : null}
      </span>
    </span>
  );
}

/** four-pointed stars coming and going around a reward */
function Twinkles({ colour }: { colour: string }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {[
        { left: "-12%", top: "8%", size: 10, delay: 0 },
        { left: "92%", top: "-4%", size: 13, delay: 0.8 },
        { left: "96%", top: "70%", size: 8, delay: 1.6 },
      ].map((s) => (
        <svg
          key={s.delay}
          viewBox="0 0 24 24"
          width={s.size}
          height={s.size}
          className="animate-reward-twinkle absolute"
          style={{ left: s.left, top: s.top, "--delay": `${s.delay}s` } as CSSProperties}
        >
          <path d="M12 0c1.2 7.4 4.6 10.8 12 12-7.4 1.200-10.800 4.600-12 12-1.200-7.400-4.600-10.800-12-12C7.400 10.800 10.800 7.400 12 0Z" fill={colour} />
        </svg>
      ))}
    </span>
  );
}
