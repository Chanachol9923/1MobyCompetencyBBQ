"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Card } from "@/components/ui";
import { Burst } from "@/components/streak/StreakCheckIn";
import { StreakFlame, type FlameLook } from "@/components/streak/StreakFlame";
import { useStreakPlaying } from "@/components/streak/streak-store";
import {
  AROUND,
  type Milestone,
  type StreakPhase,
  type StreakState,
} from "@/lib/streak";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { StreakDays, rewardOn } from "./StreakDays";
import { useCountUp } from "@/lib/useCountUp";

export const LOOK_OF: Record<StreakPhase, FlameLook> = {
  lit: "fire",
  thawing: "ice",
  waiting: "ember",
  frozen: "ice",
  none: "ember",
};

/**
 * The learning streak (src/lib/streak.ts): the flame and its number, how it is
 * doing, and the seven days around today with the rewards among them. Only
 * the next three days are shown, so a reward comes into sight when it is near.
 * 1–3 missed days freeze the fire, more turn it to stone.
 *
 * It stands on the dashboard and on Achievements.
 */
export function StreakCard({ streak, track, className }: { streak: StreakState; track: Milestone[]; className?: string }) {
  const { tt, lang } = useT();
  const { days, phase, missed, lost, around, thaw } = streak;
  const icy = phase === "frozen" || phase === "thawing";
  // the first time each day the flame flies in from the scene over the page;
  // until it lands its place and its number wait in grey
  const away = useStreakPlaying();
  const shown = useCountUp(days);
  const [bursts, setBursts] = useState(0);
  // after mount: the server rounds the sparks' positions differently, so they are drawn here only
  useEffect(() => {
    if (phase === "lit" && !away) setBursts((n) => n || 1);
  }, [phase, away]);
  const look = phase === "none" && lost > 0 ? "stone" : LOOK_OF[phase];
  const need = thaw?.need ?? 1;
  const left = thaw ? thaw.need - thaw.done : 0;
  // the nearest reward in sight, and how many days off it is
  const next = around.slice(AROUND).map((d, left) => ({ left, reward: rewardOn(d, track) })).find((x) => x.reward && !x.reward.got);

  const status =
    phase === "lit"
      ? tt("Fed today. Come back tomorrow to keep it burning.", "วันนี้เติมไฟแล้ว พรุ่งนี้กลับมาเติมต่อนะ")
      : phase === "waiting"
        ? tt("Not fed yet today.", "วันนี้ยังไม่ได้เติมไฟ")
        : phase === "thawing"
          ? tt(
              `Melting: ${thaw!.done} of ${need}. Come back ${left} more ${left === 1 ? "day" : "days"} in a row.`,
              `กำลังละลาย ${thaw!.done}/${need} เข้ามาติดกันอีก ${left} วันไฟจะกลับมาลุก`,
            )
          : phase === "frozen"
            ? thaw && thaw.done > 0
              ? tt(
                  `Melted ${thaw.done} of ${need}. Come back today to keep it melting.`,
                  `ละลายไป ${thaw.done}/${need} แล้ว เข้ามาวันนี้เพื่อละลายต่อ`,
                )
              : tt(
                  `Frozen after ${missed} missed ${missed === 1 ? "day" : "days"}. Come back ${need} ${need === 1 ? "day" : "days"} in a row to melt it.`,
                  `ไฟแข็งเพราะขาดไป ${missed} วัน เข้ามาติดกัน ${need} วันเพื่อละลายน้ำแข็ง`,
                )
            : lost > 0
              ? tt(`The ${lost}-day fire went out. Light a new one today.`, `ไฟ ${lost} วันดับไปแล้ว จุดไฟใหม่ได้วันนี้`)
              : tt("Come back every day to light your fire.", "เข้ามาทุกวันเพื่อจุดไฟ");

  const badge = next?.reward?.badge;
  const nextName = badge ? (lang === "th" ? (badge.nameTh ?? badge.nameEn) : badge.nameEn) : null;
  const nextPoints = next?.reward?.points ?? 0;
  const when = !next
    ? ""
    : next.left === 0
      ? tt("Today: ", "วันนี้รับ ")
      : next.left === 1
        ? tt("Tomorrow: ", "พรุ่งนี้รับ ")
        : tt(`In ${next.left} days: `, `อีก ${next.left} วัน รับ `);

  return (
    <Card data-streak-card className={cn("overflow-hidden", className)}>
      <div className="grid gap-x-8 gap-y-6 p-5 sm:p-6 md:grid-cols-[auto_1fr] md:items-center xl:grid-cols-[auto_1fr_auto]">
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
            <span data-streak-home className="grid">
              <span key={bursts} className={cn("grid", bursts > 1 && "animate-streak-whoosh")}>
                {away ? (
                  <StreakFlame look="ember" size={68} alive={false} bare className="opacity-25" />
                ) : (
                  <StreakFlame look={look} size={68} bare />
                )}
              </span>
            </span>
            {bursts > 0 && phase === "lit" ? <Burst key={`burst${bursts}`} scale={0.6} /> : null}
          </button>
          <div>
            <p
              className={cn(
                "text-6xl font-black leading-none tabular-nums transition-colors duration-500",
                away ? "text-line-2" : phase === "lit" ? "text-[#ff5a00]" : icy ? "text-[#2b8fd9]" : "text-ink",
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
              {when}
              <span className={icy ? "text-[#2b8fd9]" : "text-[#e84a00]"}>
                {nextName && !nextPoints
                  ? tt(`the ${nextName} badge`, `เหรียญตรา${nextName}`)
                  : nextName
                  ? tt(`the ${nextName} badge and +${nextPoints} points`, `เหรียญตรา${nextName} และ +${nextPoints} คะแนน`)
                  : tt(`+${nextPoints} points`, `+${nextPoints} คะแนน`)}
              </span>
            </p>
          ) : null}
          <p className={next ? "mt-1 text-sm text-muted" : "text-balance text-lg font-bold leading-snug text-ink"}>{status}</p>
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
        </div>

        <StreakDays around={around} track={track} icy={icy} />
      </div>
    </Card>
  );
}
