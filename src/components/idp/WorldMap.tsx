"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { Check, Clock, Hourglass, Lock, Map as MapIcon } from "lucide-react";
import { travel } from "@/components/layout/TravelVeil";
import { ChestArt } from "@/components/learning/journey/ChestArt";
import { Moby } from "@/components/learning/Moby";
import { categoryDictKey, pick, type CourseCategory } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { BIOMES, Emblem, type Biome } from "./biomes";
import { BiomeAir, BiomeScene, SEA } from "./BiomeScene";
import { CloudBank } from "./CloudBank";
import { GuardianTalk } from "./GuardianTalk";
import { KeepArt } from "./KeepArt";
import { FLAG_KINDS, flagLabel, flagOf, StatusFlag } from "./StatusFlag";
import { QuickLook, useQuickLook } from "./QuickLook";
import { SkyMap } from "./SkyMap";

export const keepHref = (key: string) => `/idp/${key}`;

/** Where the strongholds stand on a wide screen, in percent, climbing from the front to the mountains. */
const WIDE: Record<number, [number, number][]> = {
  1: [[50, 56]],
  2: [[30, 67], [68, 44]],
  3: [[20, 68], [52, 56], [80, 40]],
  4: [[15, 68], [39, 44], [62, 69], [85, 40]],
  5: [[12, 68], [31, 42], [51, 70], [69, 40], [89, 62]],
  6: [[11, 70], [27, 42], [44, 70], [59, 40], [75, 69], [89, 40]],
};
const wide = (n: number): [number, number][] =>
  WIDE[n] ?? Array.from({ length: n }, (_, i) => [8 + (84 / Math.max(1, n - 1)) * i, i % 2 ? 41 : 69]);
/** ...and on a phone, from side to side, the first one at the bottom. */
const ROW = 250;
const tall = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => [i % 2 ? 72 : 28, 100 - ((i + 0.5) / n) * 100]);

/** A road through the places, rounded at each. */
function road(points: [number, number][]) {
  let d = `M${points[0]![0]} ${points[0]![1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p = points[Math.max(0, i - 1)]!;
    const a = points[i]!;
    const b = points[i + 1]!;
    const n = points[Math.min(points.length - 1, i + 2)]!;
    d += ` C${a[0] + (b[0] - p[0]) / 6} ${a[1] + (b[1] - p[1]) / 6} ${b[0] - (n[0] - a[0]) / 6} ${b[1] - (n[1] - a[1]) / 6} ${b[0]} ${b[1]}`;
  }
  return d;
}

const isLate = (k: Keep) => k.dueDate !== null && k.dueDate < new Date().toISOString().slice(0, 10);
const inside = (k: Keep) => k.state === "ready" || k.state === "battle" || k.state === "cleared";
const taken = (k: Keep) => k.state === "cleared" || k.state === "held";

/** the one of a land to take on first: a chest that waits, then what is due soonest */
export const firstOf = (keeps: Keep[], land: CourseCategory) =>
  keeps
    .filter((k) => k.group === land && (k.state === "ready" || k.state === "battle"))
    .sort((a, b) => Number(b.chestWaiting) - Number(a.chestWaiting) || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"))[0];

/**
 * The plan as a world. Each competency group is a land with its own sky, and
 * each competency a stronghold in it: going in leads along its courses.
 *
 * The lands lie side by side, so going to another is a journey: the view
 * flies over with Moby, across whatever lies between them (owner, 2026-12-17).
 *
 * Nothing is hidden: a competency waiting for its review stands in the mist,
 * one with no course yet is locked, one at the expected level already flies
 * the person's flag, and pressing any of them has its guardian say why.
 */
export function WorldMap({
  keeps,
  groups,
  land,
  onLand,
  headFor,
  overview,
  hud,
}: {
  keeps: Keep[];
  groups: CourseCategory[];
  land: CourseCategory;
  onLand: (land: CourseCategory) => void;
  /** a land to travel on to by itself, once the map has been seen */
  headFor?: CourseCategory | null;
  /** nothing was chosen yet: start from the sky, with every island in view */
  overview?: boolean;
  hud?: ReactNode;
}) {
  const { t, tt, lang } = useT();
  const [trip, setTrip] = useState<{ from: CourseCategory; to: CourseCategory } | null>(null);
  /** the strongholds rise once, on arriving at the page; after a trip they are simply there */
  const [settled, setSettled] = useState(false);
  const waiting = useRef<CourseCategory | null>(null);
  const [told, setTold] = useState<Keep | null>(null);
  const [dive, setDive] = useState<string | null>(null);
  const look = useQuickLook();
  const [sky, setSky] = useState(Boolean(overview) && groups.length > 1);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const biome = BIOMES[land];
  const flying = new Set(keeps.map((k) => flagOf(k, isLate(k))));
  const most = Math.max(...groups.map((g) => keeps.filter((k) => k.group === g).length), 1);

  const go = (g: CourseCategory) => {
    look.close();
    // pressed while still under way: on to there from where this one ends
    if (trip) {
      waiting.current = g;
      return;
    }
    if (g === land) return;
    setSettled(true);
    if (!reducedMotion()) setTrip({ from: land, to: g });
    onLand(g);
  };
  const arrive = () => {
    setTrip(null);
    const on = waiting.current;
    waiting.current = null;
    if (on && on !== land) {
      setTrip({ from: land, to: on });
      onLand(on);
    }
  };
  // sent here to go on to the next land: first a look at the one just taken
  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => {
    if (!headFor) return;
    const id = window.setTimeout(() => goRef.current(headFor), 1300);
    return () => window.clearTimeout(id);
  }, [headFor]);

  const enter = (e: MouseEvent<HTMLAnchorElement>, k: Keep, x: number, y: number) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || reducedMotion()) return;
    e.preventDefault();
    if (dive) return;
    look.close();
    setDive(`${x}% ${y}%`);
    timer.current = window.setTimeout(() => {
      travel(keepHref(k.key), BIOMES[k.group].id);
      // still here after a while (no connection): come back out
      timer.current = window.setTimeout(() => setDive(null), 7600);
    }, 260);
  };

  /* the lands on screen: one, or every one from here to there while under way */
  const at = groups.indexOf(trip?.from ?? land);
  const to = groups.indexOf(land);
  const first = Math.min(at, to);
  const lands = trip ? groups.slice(first, Math.max(at, to) + 1) : [land];
  const strip = trip
    ? {
        className: "world-trip",
        style: {
          width: `${lands.length * 100}%`,
          "--here": `${(-(at - first) * 100) / lands.length}%`,
          "--there": `${(-(to - first) * 100) / lands.length}%`,
          "--trip": `${lands.length > 2 ? 2.7 : 1.9}s`,
        } as CSSProperties,
      }
    : { className: "", style: { width: "100%" } as CSSProperties };
  const right = to > at;

  if (sky) {
    return (
      <section aria-label={tt("Your islands", "เกาะของคุณ")} className="relative isolate overflow-hidden rounded-[28px] shadow-[0_18px_44px_rgb(16_24_40/.14)]">
        <SkyMap
          groups={groups}
          keeps={keeps}
          onPick={(g) => {
            setSettled(false);
            onLand(g);
            setSky(false);
          }}
        />
      </section>
    );
  }

  return (
    <section
      aria-label={tt("Your world", "โลกของคุณ")}
      className="relative isolate overflow-hidden rounded-[28px] text-white shadow-[0_18px_44px_rgb(16_24_40/.14)]"
      style={{ background: SEA.deep }}
    >
      {/* ------------------------------------------------ the lands themselves */}
      <div aria-hidden className={cn("absolute inset-y-0 left-0 -z-10 flex", strip.className)} style={strip.style}>
        {lands.map((g) => {
          const b = BIOMES[g];
          return (
            <div key={g} className="relative h-full flex-1 overflow-hidden">
              <BiomeScene id={b.id} />
              {trip ? null : <BiomeAir biome={b} />}
            </div>
          );
        })}
        {/* where one land ends and the next begins: a bank of cloud */}
        {lands.slice(1).map((g, i) => (
          <CloudBank key={`edge-${g}`} className="absolute inset-y-0 h-full w-[130px] -translate-x-1/2" style={{ left: `${((i + 1) * 100) / lands.length}%` }} />
        ))}
      </div>

      {/* ------------------------------------------------- the three lands */}
      <div className="relative z-20 flex gap-2 p-3 sm:gap-3 sm:p-4">
      {groups.length > 1 ? (
        <button
          type="button"
          onClick={() => {
            look.close();
            setSky(true);
          }}
          title={tt("All islands", "ดูทุกเกาะ")}
          className="flex min-h-[60px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl bg-white/80 px-3 text-ink transition-colors hover:bg-white"
        >
          <MapIcon size={22} />
          <span className="text-[11px] font-bold max-sm:sr-only">{tt("All islands", "ทุกเกาะ")}</span>
        </button>
      ) : null}
      <div role="tablist" aria-label={tt("Islands", "เกาะ")} className="grid min-w-0 flex-1 gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))` }}>
        {groups.map((g) => {
          const b = BIOMES[g];
          const all = keeps.filter((k) => k.group === g);
          const won = all.filter(taken).length;
          const whole = all.length > 0 && won === all.length;
          const on = g === land;
          return (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => go(g)}
              className={cn(
                "relative flex min-h-[60px] items-center gap-3 overflow-hidden rounded-2xl border-2 px-3 py-2 text-left transition-[transform,border-color,box-shadow] duration-200 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:px-1 max-sm:text-center",
                on ? "shadow-[0_8px_22px_rgb(16_24_40/.2)]" : "border-white/0 bg-white/80 text-ink hover:-translate-y-0.5 hover:bg-white",
              )}
              style={on ? { background: b.main, borderColor: "#fff" } : undefined}
            >
              <Emblem id={b.id} size={30} className="shrink-0 max-sm:size-6" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-bold leading-tight max-sm:text-[13px]">{t(categoryDictKey(g))}</span>
                <span className={cn("block truncate text-xs max-sm:hidden", on ? "text-white/85" : "text-muted")}>{pick(lang, b.nameEn, b.nameTh)}</span>
              </span>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums max-sm:py-0.5 max-sm:text-[11px]",
                  whole ? "bg-[#ffd75e] text-[#4a3200]" : on ? "bg-black/20" : "bg-ink/10",
                )}
              >
                {whole ? <Check size={13} strokeWidth={3.4} /> : null}
                {whole ? <span className="max-sm:hidden">{tt("Cleared", "เคลียร์แล้ว")}</span> : null}
                <span className="sr-only">{tt("done", "ผ่านแล้ว")} </span>
                {won}/{all.length}
              </span>
            </button>
          );
        })}
      </div>
      </div>

      {/* ----------------------------------------------------- the strongholds */}
      <div className={cn("world-map relative", dive && "map-dive pointer-events-none")} style={{ "--tall": `${most * ROW + 40}px`, transformOrigin: dive ?? undefined } as CSSProperties}>
        <div
          className={cn("flex h-full", strip.className, trip && "pointer-events-none")}
          style={strip.style}
          onAnimationEnd={(e) => (e.target === e.currentTarget && trip ? arrive() : undefined)}
        >
          {lands.map((g) => (
            <Strongholds
              key={g}
              land={g}
              keeps={keeps.filter((k) => k.group === g)}
              before={groups.indexOf(g) > 0}
              after={groups.indexOf(g) < groups.length - 1}
              rise={!settled}
              look={look}
              onEnter={enter}
              onTell={(k) => {
                look.close();
                setTold(k);
              }}
            />
          ))}
        </div>

        {/* Moby leads the way over */}
        {trip ? (
          <div aria-hidden className="world-flight pointer-events-none absolute inset-x-0 top-[24%] z-20 max-md:top-24 grid justify-items-center" style={{ "--trip": lands.length > 2 ? "2.7s" : "1.9s" } as CSSProperties}>
            <div className="relative" style={{ scale: right ? "-1 1" : undefined }}>
              <svg viewBox="0 0 200 110" className="absolute left-[78%] top-0 h-full w-[230px] overflow-visible">
                {[[20, 130], [46, 180], [74, 110], [96, 150]].map(([y, w], i) => (
                  <path key={y} d={`M12 ${y} h${w}`} stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".7" className="wind-line" style={{ animationDelay: `${i * -0.17}s` }} />
                ))}
              </svg>
              <div className="rotate-[7deg]">
                <Moby land={biome.id} mood="happy" className="w-[136px] drop-shadow-[0_14px_18px_rgb(0_0_0/.4)] md:w-[168px]" />
              </div>
            </div>
            <p className="mt-5 flex items-center gap-3 rounded-2xl border-2 px-6 py-3 text-xl font-bold shadow-[0_14px_34px_rgb(0_0_0/.45)] md:text-2xl" style={{ background: biome.main, borderColor: "#fff" }}>
              <Emblem id={biome.id} size={28} />
              {pick(lang, biome.nameEn, biome.nameTh)}
            </p>
          </div>
        ) : null}
      </div>

      {/* what is nearest the eye goes by fastest */}
      {trip ? (
        <div aria-hidden className={cn("world-clouds pointer-events-none absolute inset-y-0 z-10 flex w-[260%]", right ? "left-full" : "world-clouds-back right-full")} style={{ "--trip": lands.length > 2 ? "2.7s" : "1.9s" } as CSSProperties}>
          {[0, 1, 2].map((i) => (
            <CloudBank key={i} low className="h-full flex-1" style={{ opacity: 0.5 }} />
          ))}
        </div>
      ) : null}

      {hud}

      {/* what the flags mean: the ones flying somewhere in this world */}
      <ul className="relative z-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 bg-white/85 px-4 py-2.5 text-xs text-ink">
        {FLAG_KINDS.filter((f) => flying.has(f)).map((f) => (
          <li key={f} className="flex items-center gap-1.5">
            <StatusFlag kind={f} biome={biome} className="h-6 w-5" />
            {tt(...flagLabel(f))}
          </li>
        ))}
      </ul>

      {look.at ? <QuickLook keep={look.at.keep} box={look.at.box} says={stateText(look.at.keep, isLate(look.at.keep), tt)} /> : null}

      <GuardianTalk
        keep={told}
        shape={told ? keeps.filter((k) => k.group === told.group).indexOf(told) : 0}
        late={told ? isLate(told) : false}
        onClose={() => setTold(null)}
      />
    </section>
  );
}

/** One land's strongholds and the road through them, on to the land next to it. */
function Strongholds({
  land,
  keeps,
  before,
  after,
  rise,
  look,
  onEnter,
  onTell,
}: {
  land: CourseCategory;
  keeps: Keep[];
  before: boolean;
  after: boolean;
  rise: boolean;
  look: ReturnType<typeof useQuickLook>;
  onEnter: (e: MouseEvent<HTMLAnchorElement>, k: Keep, x: number, y: number) => void;
  onTell: (k: Keep) => void;
}) {
  const { tt, lang } = useT();
  const biome = BIOMES[land];
  const places = wide(keeps.length);
  const placesTall = tall(keeps.length);
  const next = firstOf(keeps, land);
  const roads: [number, number][][] = [
    placesTall.map(([x, y]) => [x, y + 4]),
    [...(before ? [[-1, 62] as [number, number]] : []), ...places.map(([x, y]): [number, number] => [x, y + 7]), ...(after ? [[101, 62] as [number, number]] : [])],
  ];

  return (
    <div className="relative h-full flex-1">
      {roads.map((set, i) =>
        set.length > 1 ? (
          <svg key={i} aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className={cn("absolute inset-0 h-full w-full", i ? "max-md:hidden" : "md:hidden")}>
            <path d={road(set)} fill="none" stroke="#fff" strokeWidth="4" strokeDasharray="10 10" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : null,
      )}
      {keeps.map((k, i) => {
        const [x, y] = places[i]!;
        const [mx, my] = placesTall[i]!;
        const can = inside(k);
        const won = taken(k);
        const late = isLate(k);
        const face = (
          <>
            {k === next ? <Call k={k} biome={biome} shape={i} /> : null}
            {/* light falling on it, and the ground it stands on */}
            <span aria-hidden className={cn("keep-halo", k === next && "keep-halo-next")} style={{ "--halo": won ? "#ffe58a" : can ? "#ffffff" : "#ffffff00" } as CSSProperties} />
            <span className={cn("relative block transition-transform duration-300 ease-out group-hover:-translate-y-2 group-hover:scale-[1.07] group-active:scale-95", k === next && "keep-alive")}>
              <KeepArt
                biome={biome}
                shape={i}
                open={can}
                flag={flagOf(k, late)}
                className={cn("keep-cut mx-auto w-[172px] md:w-(--keep)", k.state === "sealed" && "keep-cut-grey", k.state === "fog" && "keep-cut-mist")}
              />
              {k.state === "fog" ? <Mist /> : null}
              {k.state === "sealed" ? (
                <span className="absolute bottom-5 left-1/2 grid size-10 -translate-x-1/2 place-items-center rounded-full border-2 border-white/80 bg-[#3a3d49]">
                  <Lock size={18} />
                </span>
              ) : null}
              {k.chestWaiting ? <ChestArt className="animate-chest-call absolute right-0 bottom-3 w-14" /> : null}
            </span>
            <span
              className="relative mx-auto -mt-4 block w-[168px] rounded-xl border-2 bg-white px-3 py-1.5 text-center text-ink shadow-[0_6px_16px_rgb(16_24_40/.18)] md:w-[calc(var(--keep)-16px)]"
              style={{ borderColor: won ? "#f2b705" : can ? biome.main : "#ffffff" }}
            >
              <span className="line-clamp-2 text-[13px] font-bold leading-snug md:text-sm">{pick(lang, k.nameEn, k.nameTh)}</span>
              {can && !won ? (
                <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-[#e6ebf1]">
                  <i className="block h-full rounded-full" style={{ width: `${Math.max(k.percent, k.done ? 4 : 0)}%`, background: biome.main }} />
                </span>
              ) : null}
              <span className={cn("mt-1 flex items-center justify-center gap-1 whitespace-nowrap text-xs", won ? "font-bold text-[#9a6b00]" : late ? "font-bold text-[#c2410c]" : "text-muted")}>
                {won ? <Check size={13} strokeWidth={3} /> : k.state === "fog" ? <Hourglass size={12} /> : late ? <Clock size={12} /> : null}
                {stateText(k, late, tt)}
              </span>
            </span>
          </>
        );
        const shared = {
          ...look.on(k),
          className: cn(
            "world-keep group absolute block w-[172px] rounded-2xl text-left outline-offset-4 focus-visible:outline-3 focus-visible:outline-white md:w-(--keep)",
            rise && "animate-keep-rise",
          ),
          style: { "--x": `${x}%`, "--y": `${y}%`, "--mx": `${mx}%`, "--my": `${my}%`, animationDelay: `${0.1 + i * 0.08}s` } as CSSProperties,
        };
        return can ? (
          <Link key={k.key} href={keepHref(k.key)} onClick={(e) => onEnter(e, k, window.innerWidth < 768 ? mx : x, window.innerWidth < 768 ? my : y)} {...shared}>
            {face}
          </Link>
        ) : (
          <button key={k.key} type="button" onClick={() => onTell(k)} {...shared}>
            {face}
          </button>
        );
      })}
    </div>
  );
}

/** "Come here": over the one to take on next, above its flag, which flies lower on a dungeon. */
function Call({ k, biome, shape }: { k: Keep; biome: Biome; shape: number }) {
  const { tt } = useT();
  return (
    <span
      aria-hidden
      className={cn(
        "animate-hop pointer-events-none absolute left-1/2 z-10 whitespace-nowrap rounded-xl bg-white px-3.5 py-1.5 text-sm font-bold shadow-[0_6px_16px_rgb(0_0_0/.3)]",
        ["-top-[48px]", "-top-[60px]", "-top-[28px]"][shape % 3],
      )}
      style={{ color: biome.main }}
    >
      {k.chestWaiting ? tt("Open the chest", "เปิดหีบ") : k.state === "battle" ? tt("Keep going", "เดินต่อ") : tt("Go in", "เข้าไปเลย")}
      <i className="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 bg-white" />
    </span>
  );
}

function stateText(k: Keep, late: boolean, tt: (en: string, th: string) => string) {
  switch (k.state) {
    case "fog":
      return tt("Waiting for your supervisor", "รอหัวหน้าประเมิน");
    case "held":
      return tt("Already yours", "เป็นของคุณแล้ว");
    case "sealed":
      return tt("No course yet", "ยังไม่มีคอร์ส");
    case "cleared":
      return tt("Summit reached", "ถึงยอดแล้ว");
    default: {
      if (late) return tt("Past its due date", "เลยกำหนดแล้ว");
      const left = k.total - k.done;
      return k.state === "ready" ? tt(`${left} ${left === 1 ? "stop" : "stops"} inside`, `มี ${left} จุด`) : tt(`${left} ${left === 1 ? "stop" : "stops"} left`, `เหลืออีก ${left} จุด`);
    }
  }
}

const Mist = () => (
  <svg viewBox="0 0 200 180" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
    {[[40, 120, 34], [78, 104, 40], [124, 110, 42], [164, 124, 32], [100, 142, 44], [58, 146, 32], [146, 150, 34]].map(([x, y, r]) => (
      <circle key={`${x}`} cx={x} cy={y} r={r} fill="#eef2f6" opacity=".72" />
    ))}
  </svg>
);
