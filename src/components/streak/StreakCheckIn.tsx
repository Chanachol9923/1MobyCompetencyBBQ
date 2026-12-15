"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useViewer } from "@/lib/viewer";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { dayNumber, type CheckInKind, type StreakPhase, type WeekDay } from "@/lib/streak";
import { checkInStreak, peekStreak, type FedFire } from "@/server/streak-actions";
import { badgeIcon, badgeTone } from "@/components/profile/BadgeMedal";
import { StreakFlame } from "@/components/streak/StreakFlame";
import { landStreakBadge, setStreakBadge } from "@/components/streak/streak-store";

/**
 * The first Learning or Achievements page of each day feeds the streak fire (rules in
 * src/lib/streak.ts) and plays what happened, Duolingo style:
 *
 * - continue:  the flame gulps the day, sparks fly, the number rolls up
 * - first:     a spark catches and becomes a flame, 0 → 1
 * - thaw-step: a frozen flame shakes and cracks, part of the ice melts away
 *              (drips, a progress pip fills); more days in a row still needed
 * - thaw:      the last of the ice cracks and shatters, the fire relights and
 *              the repair days are added to the number
 * - stone:     a stone flame (more than 3 missed) cracks and crumbles, the
 *              number drops to 0, then a new spark lights day 1
 *
 * Under it stands what the day paid: the daily point, any milestone or badge
 * reached (which holds the scene longer), and how far the next one is.
 *
 * Then the flame and its number fly into the "Achievements" menu item and stay there. A tap or Esc skips ahead. Other pages only peek at the
 * streak for the badge. The server decides whether this is the day's first
 * feed (any device); localStorage only saves calls later in the same day.
 */

const STORE_KEY = (id: string) => `1moby-streak:${id}`;

/** step 0 intro · 1 cracks · 2 breaks (or melts) · 3 lit · 4 flying away */
const SCHEDULE: Record<CheckInKind, [number, number][]> = {
  continue: [[750, 3], [2900, 4]],
  first: [[650, 3], [2700, 4]],
  "thaw-step": [[1300, 1], [1950, 2], [4300, 4]],
  thaw: [[1300, 1], [1950, 2], [2000, 3], [4100, 4]],
  stone: [[1400, 1], [2050, 2], [3000, 3], [4900, 4]],
};

type Saved = { day: number; fed: boolean; days: number; phase: StreakPhase };
/** Opening Learning or Achievements feeds the fire; every other page only looks. */
const feeds = (path: string) => path === "/lms" || path.startsWith("/lms/") || path === "/badges";

export function StreakCheckIn() {
  const viewer = useViewer();
  const router = useRouter();
  const [event, setEvent] = useState<FedFire | null>(null);

  const pathname = usePathname();
  const feeding = feeds(pathname);

  useEffect(() => {
    const id = viewer.employeeId;
    if (!id) return;
    const today = dayNumber();
    let saved: Saved | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORE_KEY(id)) ?? "null");
    } catch {
      /* a bad entry just means we ask the server */
    }
    const savedToday = saved?.day === today ? saved : null;
    const save = (v: Saved) => localStorage.setItem(STORE_KEY(id), JSON.stringify(v));

    // already fed today, or just looking around on another page with a fresh peek
    if (savedToday && (savedToday.fed || !feeding)) {
      setStreakBadge({ days: savedToday.days, phase: savedToday.phase, landed: true });
      return;
    }

    let cancelled = false;
    if (!feeding) {
      peekStreak()
        .then((st) => {
          if (cancelled || !st) return;
          save({ day: today, fed: st.phase === "lit" || st.phase === "thawing", days: st.days, phase: st.phase });
          setStreakBadge({ days: st.days, phase: st.phase, landed: true });
        })
        .catch(() => {});
    } else {
      checkInStreak()
        .then((res) => {
          if (cancelled || !res) return;
          save({ day: today, fed: true, days: res.after.days, phase: res.after.phase });
          setStreakBadge({ days: res.after.days, phase: res.after.phase, landed: !res.kind });
          if (res.kind) {
            setEvent(res);
            // pages that show the streak (badges) pick up today's state
            router.refresh();
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [viewer.employeeId, router, feeding]);

  if (!event?.kind) return null;
  return createPortal(<StreakMoment event={event} kind={event.kind} onDone={() => setEvent(null)} />, document.body);
}

/* ------------------------------------------------------------- the moment */

function StreakMoment({ event, kind, onDone }: { event: FedFire; kind: CheckInKind; onDone: () => void }) {
  const { tt } = useT();
  const [step, setStep] = useState(0);
  const flyer = useRef<HTMLDivElement>(null);
  const flameRef = useRef<HTMLDivElement>(null);
  const flown = useRef(false);
  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const { before, after, prize, badges } = event;
  // a milestone deserves a longer look than an ordinary day
  const bonus = (prize?.milestones.length ?? 0) + badges.length;

  // play the script
  useEffect(() => {
    const timers = SCHEDULE[kind].map(([at, s]) =>
      window.setTimeout(() => setStep((cur) => Math.max(cur, s)), s === 4 ? at + 600 + Math.min(3, bonus) * 1300 : at),
    );
    return () => timers.forEach(clearTimeout);
  }, [kind, bonus]);

  const skip = useCallback(() => setStep(4), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") skip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [skip]);

  // what the flame is made of right now
  const material: "fire" | "ice" | "stone" | "spark" =
    kind === "thaw-step" ? "ice"
    : kind === "thaw" ? (step >= 2 ? "fire" : "ice")
    : kind === "stone" ? (step >= 3 ? "fire" : step >= 2 ? "spark" : "stone")
    : kind === "first" ? (step >= 3 ? "fire" : "spark")
    : "fire";

  // fly into the menu: a short wind-up, an arc with a comet tail, then the
  // menu item lights up and sparks where the flame lands
  useEffect(() => {
    if (step < 4 || flown.current) return;
    flown.current = true;
    const el = flyer.current;
    const flame = flameRef.current;
    const target = [...document.querySelectorAll<HTMLElement>("[data-streak-target]")].find(
      (t) => t.getClientRects().length > 0 && t.getBoundingClientRect().width > 0,
    );
    const land = () => {
      landStreakBadge();
      if (target && !reduced) {
        const r = target.getBoundingClientRect();
        landingBurst(r.left + r.width / 2, r.top + r.height / 2, material === "ice" ? ICE_COLORS : SPARK_COLORS);
        const item = target.closest("a") ?? target;
        item.classList.remove("streak-glow");
        void item.offsetWidth; // restart the animation
        item.classList.add("streak-glow");
        window.setTimeout(() => item.classList.remove("streak-glow"), 1400);
      }
      window.setTimeout(onDone, 250);
    };
    if (!el || reduced) {
      window.setTimeout(land, reduced ? 400 : 0);
      return;
    }
    const from = el.getBoundingClientRect();
    const fx = from.left + from.width / 2;
    const fy = from.top + from.height / 2;
    let frames: Keyframe[];
    if (target) {
      const to = target.getBoundingClientRect();
      // on a short screen the scene is drawn smaller, and so is every move in it
      const k = from.width / el.offsetWidth || 1;
      const dx = (to.left + to.width / 2 - fx) / k;
      const dy = (to.top + to.height / 2 - fy) / k;
      const s = Math.max(0.06, 40 / from.height);
      frames = [
        { transform: "translate(0,0) scale(1) rotate(0deg)", offset: 0 },
        { transform: "translate(0,-26px) scale(1.12) rotate(0deg)", offset: 0.16, easing: "cubic-bezier(.5,0,.6,1)" },
        { transform: `translate(${dx * 0.35}px, ${Math.min(dy, 0) * 0.4 - 150}px) scale(0.62) rotate(-10deg)`, offset: 0.52, easing: "cubic-bezier(.4,0,.6,1)" },
        { transform: `translate(${dx * 0.85}px, ${dy - 30}px) scale(${s * 1.6}) rotate(-4deg)`, offset: 0.88 },
        { transform: `translate(${dx}px, ${dy}px) scale(${s}) rotate(0deg)`, offset: 1 },
      ];
    } else {
      frames = [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: "translate(0,-220px) scale(0.2)", opacity: 0 },
      ];
    }
    const anim = el.animate(frames, { duration: 1450, fill: "forwards" });

    // the tail: embers dropped where the flame passes
    const colors = material === "ice" ? ICE_COLORS : SPARK_COLORS;
    let raf = 0;
    let lastDrop = 0;
    let i = 0;
    const tick = (t: number) => {
      if (flame && t - lastDrop > 22) {
        lastDrop = t;
        const r = flame.getBoundingClientRect();
        const jitter = r.width * 0.18;
        spawnFixed(
          "animate-streak-trail rounded-full",
          {
            left: `${r.left + r.width / 2 + (Math.random() - 0.5) * jitter}px`,
            top: `${r.top + r.height * 0.6 + (Math.random() - 0.5) * jitter}px`,
            width: `${Math.max(6, r.width * 0.16)}px`,
            height: `${Math.max(6, r.width * 0.16)}px`,
            background: colors[i++ % colors.length],
            boxShadow: `0 0 12px ${colors[0]}`,
          },
          750,
        );
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    anim.onfinish = () => {
      cancelAnimationFrame(raf);
      el.style.opacity = "0";
      land();
    };
  }, [step, onDone, reduced, material]);

  const cracked = step >= 1;
  const broken = step >= 2;
  const lit = step >= 3;
  const flying = step >= 4;
  const paid = lit || (kind === "thaw-step" && broken);

  const number =
    kind === "continue" ? (lit ? after.days : before.days)
    : kind === "first" ? (lit ? 1 : 0)
    : kind === "thaw" ? (broken ? after.days : before.days)
    : kind === "thaw-step" ? before.days
    : lit ? 1 : broken ? 0 : before.lost;

  const numberColor =
    material === "ice"
      ? "bg-gradient-to-b from-white via-[#bfe6ff] to-[#3ea6f5] [filter:drop-shadow(0_4px_0_rgba(20,80,140,.45))]"
      : material === "stone"
        ? "bg-gradient-to-b from-[#e7e5e4] to-[#78716c] [filter:drop-shadow(0_4px_0_rgba(40,30,20,.5))]"
        : material === "spark"
          ? "bg-gradient-to-b from-white/70 to-white/30"
          : "bg-gradient-to-b from-[#fff3a6] via-[#ffaa1f] to-[#ff4d00] [filter:drop-shadow(0_5px_0_rgba(140,40,0,.45))]";

  // how a frozen fire introduces itself: fresh ice, or a repair under way
  const frozenIntro = (): [string, string] => {
    const t = before.thaw ?? { need: 1, done: 0 };
    if (t.done > 0) {
      const left = t.need - t.done;
      return [tt("Keep melting the ice", "ละลายน้ำแข็งต่อ"), tt(`${t.done} of ${t.need} days done. Today makes ${t.done + 1}${left === 1 ? " — the last one!" : "."}`, `ซ่อมไปแล้ว ${t.done} จาก ${t.need} วัน วันนี้เป็นวันที่ ${t.done + 1}${left === 1 ? " วันสุดท้าย!" : ""}`)];
    }
    return [tt("Your fire froze", "ไฟของคุณแข็งตัว"), tt(`You missed ${before.missed} ${before.missed === 1 ? "day" : "days"}. Learn ${t.need} ${t.need === 1 ? "day" : "days"} in a row to melt it.`, `ขาดไป ${before.missed} วัน เข้าเรียนติดกัน ${t.need} วันเพื่อละลายน้ำแข็ง`)];
  };

  const text: [string, string] = (() => {
    switch (kind) {
      case "continue":
        return lit
          ? [tt("Fire fed!", "เติมไฟแล้ว!"), tt(`${after.days}-day streak. Come back tomorrow to keep it burning.`, `ไฟต่อเนื่อง ${after.days} วัน กลับมาพรุ่งนี้เพื่อให้ไฟลุกต่อ`)]
          : [tt(`${before.days}-day streak`, `ไฟต่อเนื่อง ${before.days} วัน`), tt("Feeding today's fire…", "กำลังเติมไฟของวันนี้…")];
      case "first":
        return lit
          ? [tt("Your fire is lit!", "จุดไฟแล้ว!"), tt("Open the app every day to keep it burning.", "เข้ามาทุกวันเพื่อให้ไฟลุกต่อเนื่อง")]
          : [tt("Day one", "วันแรก"), tt("Lighting your first fire…", "กำลังจุดไฟครั้งแรก…")];
      case "thaw-step": {
        const t = after.thaw ?? { need: 1, done: 1 };
        const left = t.need - t.done;
        return broken
          ? [tt(`Melting: ${t.done} of ${t.need}`, `ละลายไป ${t.done} จาก ${t.need} วัน`), tt(`Learn ${left} more ${left === 1 ? "day" : "days"} in a row to relight it. Miss a day and it refreezes.`, `เข้าเรียนติดกันอีก ${left} วัน ไฟจะกลับมาลุก ถ้าขาดอีกจะแข็งตัวใหม่`)]
          : frozenIntro();
      }
      case "thaw":
        return broken
          ? [tt("Thawed! The fire is back", "ละลายแล้ว! ไฟกลับมาลุก"), tt(`+${(before.thaw?.need ?? 1)} repair ${(before.thaw?.need ?? 1) === 1 ? "day" : "days"} counted: ${after.days}-day streak.`, `นับวันที่ซ่อมไฟเพิ่ม ${before.thaw?.need ?? 1} วัน ไฟต่อเนื่อง ${after.days} วัน`)]
          : frozenIntro();
      case "stone":
        return lit
          ? [tt("A new fire!", "เริ่มจุดไฟใหม่!"), tt("Day 1. Don't stay away more than 3 days.", "วันที่ 1 อย่าหายไปเกิน 3 วันนะ")]
          : [tt("Your fire turned to stone", "ไฟกลายเป็นหิน"), tt(`More than 3 days away: the ${before.lost}-day streak is gone.`, `ไม่ได้เข้ามาเกิน 3 วัน สตรีค ${before.lost} วันหายไป`)];
    }
  })();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={text[0]}
      onClick={skip}
      className={cn("fixed inset-0 z-[100] grid cursor-pointer place-items-center overflow-hidden", flying && "pointer-events-none")}
    >
      {/* the dark stage fades on its own, so the flying flame stays visible */}
      <div
        className={cn(
          "absolute inset-0 backdrop-blur-[4px] transition-opacity duration-700",
          material === "ice"
            ? "bg-[radial-gradient(circle_at_50%_40%,rgba(30,70,110,.72),rgba(6,16,28,.88))]"
            : material === "stone"
              ? "bg-[radial-gradient(circle_at_50%_40%,rgba(60,55,50,.75),rgba(12,10,9,.9))]"
              : "bg-[radial-gradient(circle_at_50%_40%,rgba(120,45,0,.7),rgba(20,8,2,.9))]",
          flying ? "opacity-0" : "animate-backdrop",
        )}
      />
      {lit ? <div key="flash" className="animate-streak-flash pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(255,236,170,.95),rgba(255,150,40,.35)_40%,transparent_70%)]" /> : null}

      <div className="relative flex flex-col items-center px-6 text-center [@media(max-height:780px)]:scale-[.8]">
        {/* sunburst */}
        <div
          className={cn(
            "streak-rays pointer-events-none absolute left-1/2 top-[150px] -ml-[340px] -mt-[340px] size-[680px] rounded-full transition-opacity duration-500",
            flying && "opacity-0",
          )}
          style={
            {
              "--ray":
                material === "ice" ? "rgba(160,220,255,.28)" : material === "stone" ? "rgba(214,211,209,.12)" : material === "spark" ? "rgba(255,190,60,.12)" : "rgba(255,190,60,.34)",
            } as CSSProperties
          }
        />

        {/* the flame and its number travel together */}
        <div ref={flyer} className="relative flex flex-col items-center will-change-transform">
          <div ref={flameRef} className="relative grid size-[300px] place-items-center">
            {/* glow behind */}
            <span
              className={cn(
                "absolute inset-10 rounded-full blur-3xl transition-colors duration-500",
                material === "fire" ? "bg-[#ff8a1f]/60" : material === "ice" ? "bg-[#7cc8ff]/50" : "bg-white/10",
              )}
            />
            {material === "fire" && !flying ? <Embers /> : null}
            <Flame kind={kind} material={material} cracked={cracked} broken={broken} lit={lit} />
            {lit ? <Burst key="burst" scale={1.8} /> : null}
            {kind === "thaw" && broken ? <Shards /> : null}
            {kind === "thaw-step" && broken ? <Drips /> : null}
            {kind === "stone" && broken ? <Chunks /> : null}
          </div>
          <RollingNumber
            value={number}
            className="-my-6 text-[112px] font-black tabular-nums"
            ink={cn("bg-clip-text px-[0.06em] text-transparent", numberColor)}
          />
          <span className="mt-1 text-base font-black uppercase tracking-[0.3em] text-white/85">{tt("day streak", "วันต่อเนื่อง")}</span>
        </div>

        <div className={cn("mt-6 transition-opacity duration-200", flying && "opacity-0")}>
          <p key={text[0]} className="animate-fade-up text-3xl font-black text-white drop-shadow-[0_2px_8px_rgba(0,0,0,.4)] sm:text-4xl">{text[0]}</p>
          <p key={text[1]} className="animate-fade-up mx-auto mt-2 max-w-md text-base text-white/85">{text[1]}</p>
          {kind === "thaw" || kind === "thaw-step" ? (
            <ThawPips
              need={before.thaw?.need ?? 1}
              done={broken ? (before.thaw?.done ?? 0) + 1 : (before.thaw?.done ?? 0)}
            />
          ) : null}
          <WeekRow week={lit || broken ? after.week : before.week} lightToday={paid} />
          {prize ? <Prize event={event} shown={paid} /> : null}
          <p className="mt-6 text-xs text-white/50">{tt("Tap anywhere to continue", "แตะที่ใดก็ได้เพื่อไปต่อ")}</p>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- pieces */

/**
 * What feeding the fire paid. Always in the layout, so the flame above does
 * not shift when it appears.
 */
function Prize({ event, shown }: { event: FedFire; shown: boolean }) {
  const { tt, lang } = useT();
  const { prize, badges } = event;
  if (!prize) return null;
  const nameOf = (b: { nameEn: string; nameTh: string | null }) => (lang === "th" ? (b.nameTh ?? b.nameEn) : b.nameEn);
  const next = prize.next;
  // each reward pops in after the one before
  const pop = (i: number) => ({
    className: shown ? "animate-streak-dot" : "opacity-0",
    style: { "--delay": `${0.25 + i * 0.3}s` } as CSSProperties,
  });
  const chip = "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-extrabold tabular-nums";
  return (
    <div className="mx-auto mt-5 max-w-lg">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span {...pop(0)}>
          <span className={cn(chip, "bg-white/15 text-white")}>
            +{prize.dayPoints} {tt("point today", "คะแนนวันนี้")}
          </span>
        </span>
        {prize.milestones.map((m, i) => (
          <span key={m.day} {...pop(1 + i)}>
            <span className={cn(chip, "bg-[#fff3a6] text-[#8a2f00]")}>
              +{m.points} {tt(`points · ${m.day} days`, `คะแนน · ครบ ${m.day} วัน`)}
            </span>
          </span>
        ))}
        {badges.map((b, i) => {
          const Icon = badgeIcon(b.key);
          return (
            <span key={b.key} {...pop(1 + prize.milestones.length + i)}>
              <span className={cn(chip, "bg-white pl-1.5 text-ink")}>
                <span className={cn("grid size-9 place-items-center rounded-full bg-gradient-to-br text-white", badgeTone(b))}>
                  <Icon size={20} strokeWidth={2.4} />
                </span>
                {nameOf(b)}
                {b.points ? <span className="text-[#e84a00]">+{b.points}</span> : null}
              </span>
            </span>
          );
        })}
      </div>
      {next ? (
        <p className={cn("mt-3 text-sm text-white/75 transition-opacity duration-500", shown ? "opacity-100 delay-500" : "opacity-0")}>
          {next.badge
            ? tt(`${next.left} more ${next.left === 1 ? "day" : "days"} to the ${nameOf(next.badge)} badge`, `อีก ${next.left} วัน ได้เหรียญ${nameOf(next.badge)}`)
            : tt(`${next.left} more ${next.left === 1 ? "day" : "days"} to +${next.points} points`, `อีก ${next.left} วัน ได้ +${next.points} คะแนน`)}
        </p>
      ) : null}
    </div>
  );
}

function Flame({
  kind,
  material,
  cracked,
  broken,
  lit,
}: {
  kind: CheckInKind;
  material: "fire" | "ice" | "stone" | "spark";
  cracked: boolean;
  broken: boolean;
  lit: boolean;
}) {
  const size = 168;
  return (
    <div className="relative grid place-items-center" style={{ width: size * 1.3, height: size * 1.4 }}>
      {/* ice, part-melted: cracks, then thins and drips — the fire stays inside */}
      {kind === "thaw-step" ? (
        <div className="animate-streak-pop absolute inset-0 grid place-items-center">
          <div
            className={cn(
              "relative transition-[opacity,transform,filter] duration-700",
              cracked && !broken && "animate-streak-shake",
              broken && "scale-[0.92] opacity-80 saturate-150",
            )}
          >
            <StreakFlame look="ice" size={size} />
            {cracked ? <Cracks color="#ffffff" count={2} /> : null}
          </div>
        </div>
      ) : null}

      {/* ice: shakes when it cracks, bursts away when it breaks */}
      {kind === "thaw" ? (
        <div
          className={cn(
            "absolute inset-0 grid place-items-center transition-[opacity,transform] duration-300",
            broken ? "scale-125 opacity-0" : "animate-streak-pop",
          )}
        >
          <div className={cn("relative", cracked && !broken && "animate-streak-shake")}>
            <StreakFlame look="ice" size={size} />
            {cracked ? <Cracks color="#ffffff" /> : null}
          </div>
        </div>
      ) : null}

      {/* stone: shakes, cracks, then falls apart (the chunks take over) */}
      {kind === "stone" && !broken ? (
        <div className="animate-streak-pop absolute inset-0 grid place-items-center">
          <div className={cn("relative", cracked && "animate-streak-shake")}>
            <StreakFlame look="stone" size={size} alive={false} />
            {cracked ? <Cracks color="#292524" /> : null}
          </div>
        </div>
      ) : null}

      {/* a spark waiting to catch */}
      {material === "spark" ? (
        <span className="animate-streak-pop absolute bottom-[22%] grid place-items-center">
          <span className="absolute size-14 animate-ping rounded-full bg-[#ffb02e]/40" />
          <span className="size-6 rounded-full bg-gradient-to-b from-[#fff3a6] to-[#ff8a1f] shadow-[0_0_18px_6px_rgba(255,138,31,.55)]" />
        </span>
      ) : null}

      {/* the fire itself */}
      {material === "fire" ? (
        <div
          key={lit ? "lit" : "before"}
          className={cn(
            "absolute inset-0 grid place-items-center",
            kind === "continue" ? (lit ? "animate-streak-whoosh" : "animate-streak-pop") : "animate-streak-pop",
          )}
        >
          <StreakFlame look="fire" size={size} />
        </div>
      ) : null}
    </div>
  );
}

/** crack lines that draw themselves across the flame */
function Cracks({ color, count = 4 }: { color: string; count?: number }) {
  const paths = [
    "M32 12 L28 28 L35 36 L29 50",
    "M35 36 L44 44 L41 58",
    "M29 50 L20 58 L23 70",
    "M29 50 L34 64 L31 76",
  ].slice(0, count);
  return (
    <svg viewBox="0 0 64 82" className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden>
      {paths.map((d, i) => (
        <path
          key={d}
          d={d}
          pathLength={1}
          fill="none"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-streak-crack"
          style={{ "--delay": `${i * 0.09}s` } as CSSProperties}
        />
      ))}
    </svg>
  );
}

const SPARK_COLORS = ["#ffd23f", "#ff8a1f", "#ff5a00", "#fff3a6"];
const ICE_COLORS = ["#ffffff", "#bfe6ff", "#7cc8ff", "#e6f7ff"];

/** a short-lived element on top of everything, outside React (the tail, the landing) */
function spawnFixed(className: string, style: Record<string, string>, ms: number) {
  const el = document.createElement("span");
  el.className = `pointer-events-none fixed z-[110] ${className}`;
  Object.assign(el.style, style);
  for (const [k, v] of Object.entries(style)) if (k.startsWith("--")) el.style.setProperty(k, v);
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), ms);
}

/** sparks and a ring where the flame lands in the menu */
function landingBurst(x: number, y: number, colors: string[]) {
  spawnFixed(
    "animate-streak-ring rounded-full border-[3px]",
    { left: `${x - 28}px`, top: `${y - 28}px`, width: "56px", height: "56px", borderColor: colors[0] },
    900,
  );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const d = 34 + (i % 3) * 12;
    spawnFixed(
      "animate-streak-spark rounded-full",
      {
        left: `${x}px`,
        top: `${y}px`,
        width: "6px",
        height: "6px",
        background: colors[i % colors.length],
        boxShadow: `0 0 8px ${colors[i % colors.length]}`,
        "--dx": `${Math.cos(a) * d}px`,
        "--dy": `${Math.sin(a) * d}px`,
      },
      900,
    );
  }
}

/** embers drifting up off a burning flame */
function Embers() {
  const embers = Array.from({ length: 16 }, (_, i) => ({
    left: `${30 + ((i * 37) % 40)}%`,
    dx: `${((i * 53) % 60) - 30}px`,
    size: 4 + (i % 3) * 2,
    delay: `${(i * 0.17) % 2.4}s`,
    dur: `${2 + (i % 4) * 0.35}s`,
    color: SPARK_COLORS[i % SPARK_COLORS.length],
  }));
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {embers.map((e, i) => (
        <span
          key={i}
          className="animate-streak-rise absolute bottom-[28%] rounded-full"
          style={
            {
              left: e.left,
              width: e.size,
              height: e.size,
              background: e.color,
              boxShadow: `0 0 10px ${e.color}`,
              "--dx": e.dx,
              "--delay": e.delay,
              "--dur": e.dur,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** a ring of light and sparks flying out; `scale` shrinks it for small flames */
export function Burst({ scale = 1 }: { scale?: number }) {
  const ring = 128 * scale;
  const sparks = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2 + (i % 2 ? 0.15 : -0.1);
    const dist = (78 + (i % 3) * 22) * scale;
    return {
      dx: `${Math.cos(a) * dist}px`,
      dy: `${Math.sin(a) * dist - 10 * scale}px`,
      size: Math.max(3, (5 + (i % 4) * 2) * Math.sqrt(scale)),
      color: SPARK_COLORS[i % SPARK_COLORS.length],
      delay: `${(i % 4) * 0.025}s`,
    };
  });
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <span
        className="animate-streak-ring absolute left-1/2 top-1/2 rounded-full border-4 border-[#ffd23f]"
        style={{ width: ring, height: ring, marginLeft: -ring / 2, marginTop: -ring / 2 }}
      />
      {sparks.map((s, i) => (
        <span
          key={i}
          className="animate-streak-spark absolute left-1/2 top-1/2 rounded-full"
          style={
            {
              width: s.size,
              height: s.size,
              background: s.color,
              boxShadow: `0 0 8px ${s.color}`,
              "--dx": s.dx,
              "--dy": s.dy,
              "--delay": s.delay,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** ice shards bursting outward, spinning */
function Shards() {
  const shards = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 + 0.3;
    const dist = 150 + (i % 3) * 45;
    return {
      dx: `${Math.cos(a) * dist}px`,
      dy: `${Math.sin(a) * dist + 30}px`,
      rot: `${(i % 2 ? 1 : -1) * (120 + i * 25)}deg`,
      w: 22 + (i % 3) * 12,
      h: 28 + (i % 4) * 10,
      clip: i % 3 === 0 ? "polygon(50% 0,100% 100%,0 80%)" : i % 3 === 1 ? "polygon(0 0,100% 30%,40% 100%)" : "polygon(20% 0,100% 50%,60% 100%,0 60%)",
    };
  });
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <span className="animate-streak-ring absolute left-1/2 top-1/2 -ml-16 -mt-16 size-32 rounded-full border-4 border-white/80" />
      {shards.map((s, i) => (
        <span
          key={i}
          className="animate-streak-spark absolute left-1/2 top-1/2 bg-gradient-to-br from-white to-[#9fd8ff]"
          style={
            {
              width: s.w,
              height: s.h,
              clipPath: s.clip,
              "--dx": s.dx,
              "--dy": s.dy,
              "--rot": s.rot,
              "--dur": "0.9s",
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** stone chunks dropping away under gravity */
function Chunks() {
  const chunks = Array.from({ length: 10 }, (_, i) => ({
    left: `${30 + (i % 5) * 10}%`,
    top: `${22 + Math.floor(i / 5) * 30 + (i % 2) * 8}%`,
    dx: `${(i % 5 - 2) * 26}px`,
    rot: `${(i % 2 ? 1 : -1) * (60 + i * 18)}deg`,
    size: 26 + (i % 3) * 11,
    delay: `${(i % 4) * 0.05}s`,
    clip: i % 2 ? "polygon(10% 0,100% 20%,85% 100%,0 75%)" : "polygon(0 15%,70% 0,100% 70%,25% 100%)",
  }));
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {chunks.map((c, i) => (
        <span
          key={i}
          className="animate-streak-fall absolute bg-gradient-to-br from-[#a8a29e] to-[#57534e]"
          style={
            {
              left: c.left,
              top: c.top,
              width: c.size,
              height: c.size,
              clipPath: c.clip,
              "--dx": c.dx,
              "--rot": c.rot,
              "--delay": c.delay,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** melt-water dripping off the ice */
function Drips() {
  const drops = [
    { left: "36%", delay: "0s" },
    { left: "58%", delay: "0.25s" },
    { left: "47%", delay: "0.5s" },
    { left: "66%", delay: "0.8s" },
  ];
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <span className="animate-streak-ring absolute left-1/2 top-1/2 -ml-12 -mt-12 size-24 rounded-full border-2 border-white/70" />
      {drops.map((d, i) => (
        <span
          key={i}
          className="animate-streak-fall absolute top-[72%] h-3.5 w-2.5 rounded-[50%_50%_50%_50%/60%_60%_40%_40%] bg-gradient-to-b from-white to-[#7cc8ff]"
          style={{ left: d.left, "--dx": "0px", "--rot": "0deg", "--delay": d.delay } as CSSProperties}
        />
      ))}
    </div>
  );
}

/** one pip per day of repair; the one just earned pops in */
function ThawPips({ need, done }: { need: number; done: number }) {
  const { tt } = useT();
  return (
    <div className="mt-4 flex items-center justify-center gap-2" aria-label={tt(`${done} of ${need} repair days`, `ซ่อมไฟ ${done} จาก ${need} วัน`)}>
      {Array.from({ length: need }, (_, i) => {
        const on = i < done;
        return (
          <span
            key={`${i}-${on}`}
            className={cn(
              "h-2.5 w-9 rounded-full",
              on ? "animate-streak-dot bg-gradient-to-r from-[#7cc8ff] to-white shadow-[0_0_10px_rgba(124,200,255,.8)]" : "bg-white/20",
            )}
          />
        );
      })}
    </div>
  );
}

/** a number that rolls to its next value, up when it grows, down when it drops */
function RollingNumber({ value, className, ink }: { value: number; className?: string; ink?: string }) {
  const [shown, setShown] = useState({ cur: value, prev: null as number | null, n: 0 });
  useEffect(() => {
    setShown((s) => (s.cur === value ? s : { cur: value, prev: s.cur, n: s.n + 1 }));
  }, [value]);
  const up = shown.prev === null || shown.cur >= shown.prev;
  const dir = { "--from": up ? "100%" : "-100%", "--to": up ? "-100%" : "100%" } as CSSProperties;
  return (
    <span className={cn("relative inline-grid overflow-hidden leading-none", className)} style={{ paddingBlock: "0.2em", lineHeight: 1 }}>
      {shown.prev !== null ? (
        <span key={`o${shown.n}`} className={cn("animate-streak-roll-out col-start-1 row-start-1", ink)} style={dir}>
          {shown.prev}
        </span>
      ) : null}
      <span key={`i${shown.n}`} className={cn("col-start-1 row-start-1", ink, shown.n > 0 && "animate-streak-roll-in")} style={dir}>
        {shown.cur}
      </span>
    </span>
  );
}

/** the last seven days; today's fire pops in when it is lit */
function WeekRow({ week, lightToday }: { week: WeekDay[]; lightToday: boolean }) {
  const { lang } = useT();
  const labels = week.map((_, i) =>
    new Date(Date.now() - (6 - i) * 86_400_000).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", {
      weekday: "narrow",
      timeZone: "Asia/Bangkok",
    }),
  );
  return (
    <ol className="mx-auto mt-5 flex w-fit gap-2.5">
      {week.map((d, i) => {
        const today = i === 6;
        return (
          <li key={i} className="flex flex-col items-center gap-1">
            <span
              className={cn(
                "grid size-8 place-items-center rounded-full",
                d === "fire" ? "bg-white/15" : d === "ice" ? "bg-[#7cc8ff]/25" : "bg-white/10",
                today && "ring-2 ring-white/50",
              )}
            >
              {d === "fire" ? (
                <span
                  key={today && lightToday ? "lit" : "off"}
                  className={cn(today && lightToday && "animate-streak-dot")}
                  style={{ "--delay": "0.15s" } as CSSProperties}
                >
                  <StreakFlame size={13} alive={false} />
                </span>
              ) : d === "ice" ? (
                <StreakFlame size={11} look="ice" alive={false} className="opacity-90" />
              ) : null}
            </span>
            <span className={cn("text-[11px]", today ? "font-bold text-white" : "text-white/60")}>{labels[i]}</span>
          </li>
        );
      })}
    </ol>
  );
}
