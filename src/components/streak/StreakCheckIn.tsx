"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useViewer } from "@/lib/viewer";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { dayNumber, type CheckInKind, type CheckInResult, type StreakPhase, type WeekDay } from "@/lib/streak";
import { checkInStreak, peekStreak } from "@/server/streak-actions";
import { StreakFlame } from "@/components/streak/StreakFlame";
import { landStreakBadge, setStreakBadge } from "@/components/streak/streak-store";

/**
 * The first LMS page of each day feeds the streak fire (rules in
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
 * Then the flame and its number fly into the "Achievements" menu item and
 * land as a badge. A tap or Esc skips ahead. Other pages only peek at the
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
const isLms = (path: string) => path === "/lms" || path.startsWith("/lms/");

export function StreakCheckIn() {
  const viewer = useViewer();
  const router = useRouter();
  const [event, setEvent] = useState<CheckInResult | null>(null);

  const pathname = usePathname();
  const onLms = isLms(pathname);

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

    // already fed today, or just looking around outside the LMS with a fresh peek
    if (savedToday && (savedToday.fed || !onLms)) {
      setStreakBadge({ days: savedToday.days, phase: savedToday.phase, landed: true });
      return;
    }

    let cancelled = false;
    if (!onLms) {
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
            // pages that show the streak (achievements) pick up today's state
            router.refresh();
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [viewer.employeeId, router, onLms]);

  if (!event?.kind) return null;
  return createPortal(<StreakMoment event={event} kind={event.kind} onDone={() => setEvent(null)} />, document.body);
}

/* ------------------------------------------------------------- the moment */

function StreakMoment({ event, kind, onDone }: { event: CheckInResult; kind: CheckInKind; onDone: () => void }) {
  const { tt } = useT();
  const [step, setStep] = useState(0);
  const flyer = useRef<HTMLDivElement>(null);
  const flown = useRef(false);
  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const { before, after } = event;

  // play the script
  useEffect(() => {
    const timers = SCHEDULE[kind].map(([at, s]) => window.setTimeout(() => setStep((cur) => Math.max(cur, s)), at));
    return () => timers.forEach(clearTimeout);
  }, [kind]);

  const skip = useCallback(() => setStep(4), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") skip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [skip]);

  // fly into the menu
  useEffect(() => {
    if (step < 4 || flown.current) return;
    flown.current = true;
    const el = flyer.current;
    const finish = () => {
      landStreakBadge();
      window.setTimeout(onDone, 220);
    };
    const target = [...document.querySelectorAll<HTMLElement>("[data-streak-target]")].find(
      (t) => t.getClientRects().length > 0 && t.getBoundingClientRect().width > 0,
    );
    if (!el || reduced) {
      window.setTimeout(finish, reduced ? 400 : 0);
      return;
    }
    const from = el.getBoundingClientRect();
    const fx = from.left + from.width / 2;
    const fy = from.top + from.height / 2;
    let frames: Keyframe[];
    if (target) {
      const to = target.getBoundingClientRect();
      const dx = to.left + to.width / 2 - fx;
      const dy = to.top + to.height / 2 - fy;
      const s = Math.max(0.08, 22 / from.height);
      frames = [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.12}px, ${-40}px) scale(1.08)`, opacity: 1, offset: 0.18 },
        { transform: `translate(${dx * 0.6}px, ${dy * 0.45 - 60}px) scale(0.5)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.85 },
      ];
    } else {
      frames = [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: "translate(0,-160px) scale(0.2)", opacity: 0 },
      ];
    }
    const anim = el.animate(frames, { duration: 850, easing: "cubic-bezier(.45,.05,.35,1)", fill: "forwards" });
    anim.onfinish = finish;
  }, [step, onDone, reduced]);

  const cracked = step >= 1;
  const broken = step >= 2;
  const lit = step >= 3;
  const flying = step >= 4;

  // what the flame is made of right now
  const material: "fire" | "ice" | "stone" | "spark" =
    kind === "thaw-step" ? "ice"
    : kind === "thaw" ? (broken ? "fire" : "ice")
    : kind === "stone" ? (lit ? "fire" : broken ? "spark" : "stone")
    : kind === "first" ? (lit ? "fire" : "spark")
    : "fire";

  const number =
    kind === "continue" ? (lit ? after.days : before.days)
    : kind === "first" ? (lit ? 1 : 0)
    : kind === "thaw" ? (broken ? after.days : before.days)
    : kind === "thaw-step" ? before.days
    : lit ? 1 : broken ? 0 : before.lost;

  const numberColor =
    material === "ice" ? "text-[#3ea6f5]" : material === "stone" ? "text-[#78716c]" : material === "spark" ? "text-line-2" : "text-[#ff5a00]";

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
      className={cn(
        "fixed inset-0 z-[100] grid cursor-pointer place-items-center bg-[#1b1208]/55 backdrop-blur-[3px] transition-opacity duration-500",
        flying ? "pointer-events-none opacity-0" : "animate-backdrop",
      )}
      style={flying ? { transitionDelay: "150ms" } : undefined}
    >
      <div className="flex flex-col items-center px-6 text-center">
        {/* the flame and its number travel together */}
        <div ref={flyer} className="flex flex-col items-center will-change-transform">
          <div className="relative grid size-44 place-items-center">
            {/* glow behind */}
            <span
              className={cn(
                "absolute inset-4 rounded-full blur-2xl transition-colors duration-500",
                material === "fire" ? "bg-[#ff8a1f]/45" : material === "ice" ? "bg-[#7cc8ff]/40" : "bg-white/10",
              )}
            />
            <Flame kind={kind} material={material} cracked={cracked} broken={broken} lit={lit} />
            {lit ? <Burst key="burst" /> : null}
            {kind === "thaw" && broken ? <Shards /> : null}
            {kind === "thaw-step" && broken ? <Drips /> : null}
            {kind === "stone" && broken ? <Chunks /> : null}
          </div>
          <RollingNumber value={number} className={cn("-mt-1 text-6xl font-black tabular-nums drop-shadow-[0_2px_0_rgba(0,0,0,.08)]", numberColor)} />
          <span className="mt-0.5 text-sm font-bold uppercase tracking-[0.2em] text-white/80">{tt("day streak", "วันต่อเนื่อง")}</span>
        </div>

        <div className={cn("mt-5 transition-opacity duration-200", flying && "opacity-0")}>
          <p key={text[0]} className="animate-fade-up text-2xl font-bold text-white">{text[0]}</p>
          <p key={text[1]} className="animate-fade-up mx-auto mt-1.5 max-w-sm text-sm text-white/80">{text[1]}</p>
          {kind === "thaw" || kind === "thaw-step" ? (
            <ThawPips
              need={before.thaw?.need ?? 1}
              done={broken ? (before.thaw?.done ?? 0) + 1 : (before.thaw?.done ?? 0)}
            />
          ) : null}
          <WeekRow week={lit || broken ? after.week : before.week} lightToday={lit || (kind === "thaw-step" && broken)} />
          <p className="mt-6 text-xs text-white/50">{tt("Tap anywhere to continue", "แตะที่ใดก็ได้เพื่อไปต่อ")}</p>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- pieces */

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
  const size = 104;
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
          <span className="absolute size-8 animate-ping rounded-full bg-[#ffb02e]/40" />
          <span className="size-4 rounded-full bg-gradient-to-b from-[#fff3a6] to-[#ff8a1f] shadow-[0_0_18px_6px_rgba(255,138,31,.55)]" />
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
    const dist = 95 + (i % 3) * 30;
    return {
      dx: `${Math.cos(a) * dist}px`,
      dy: `${Math.sin(a) * dist + 30}px`,
      rot: `${(i % 2 ? 1 : -1) * (120 + i * 25)}deg`,
      w: 14 + (i % 3) * 8,
      h: 18 + (i % 4) * 7,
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
    size: 16 + (i % 3) * 7,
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
function RollingNumber({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState({ cur: value, prev: null as number | null, n: 0 });
  useEffect(() => {
    setShown((s) => (s.cur === value ? s : { cur: value, prev: s.cur, n: s.n + 1 }));
  }, [value]);
  const up = shown.prev === null || shown.cur >= shown.prev;
  const dir = { "--from": up ? "100%" : "-100%", "--to": up ? "-100%" : "100%" } as CSSProperties;
  return (
    <span className={cn("relative inline-grid overflow-hidden leading-none", className)} style={{ paddingBlock: "0.08em" }}>
      {shown.prev !== null ? (
        <span key={`o${shown.n}`} className="animate-streak-roll-out col-start-1 row-start-1" style={dir}>
          {shown.prev}
        </span>
      ) : null}
      <span key={`i${shown.n}`} className={cn("col-start-1 row-start-1", shown.n > 0 && "animate-streak-roll-in")} style={dir}>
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
