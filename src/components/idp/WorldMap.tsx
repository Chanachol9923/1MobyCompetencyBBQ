"use client";

import { Tally } from "./Tally";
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
import { BiomeAir, BiomeScene, ISLAND_FIT } from "./BiomeScene";
import { DEEP } from "./WorldArt";
import { CloudBank } from "./CloudBank";
import { SeaMist } from "./SeaMist";
import { GuardianTalk } from "./GuardianTalk";
import { KeepArt } from "./KeepArt";
import { flagOf } from "./StatusFlag";
import { QuickLook, useQuickLook } from "./QuickLook";
import { road, spotsOn } from "./places";
import { SkyMap } from "./SkyMap";
import type { SideIsles } from "@/server/side-isles";

export const keepHref = (key: string) => `/idp/${key}`;

/** ...and on a phone, from side to side, the first one at the bottom. */
const ROW = 250;
const tall = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => [i % 2 ? 72 : 28, 100 - ((i + 0.5) / n) * 100]);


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
  isles,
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
  /** the two small islands of courses outside the sides: from the manager, and of the person's own choosing */
  isles?: SideIsles;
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
  /** the island the sky map flies up from, and whether the island view has just been flown down into */
  const [upFrom, setUpFrom] = useState<CourseCategory | null>(null);
  const [fromSky, setFromSky] = useState(false);
  const toSky = () => {
    look.close();
    setUpFrom(land);
    setSky(true);
  };
  /** pressing the sea round the island, not the island or anything on it, goes back up to every island */
  const seaClick = (e: MouseEvent<HTMLElement>) => {
    if (groups.length < 2 || trip || dive) return;
    const el = e.target as HTMLElement;
    // the open sea beyond the map's box is the section itself (owner, 2026-12-20: it did nothing)
    if (!el.closest(".world-map") && el !== e.currentTarget) return;
    if (el.closest("button, a, input, [role=dialog], [role=tablist], [data-keep]")) return;
    const lands = e.currentTarget.querySelector<HTMLElement>(".idp-lands");
    if (!lands) return;
    const r = lands.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    if ((nx / 0.4) ** 2 + (ny / 0.42) ** 2 > 1) toSky();
  };
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const biome = BIOMES[land];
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
  // the trip ends when the strip's animation ends; if that event never comes
  // (the tab was in the background, the animation was cut short), it ends on
  // time anyway, or every later press would only queue and the tabs seem dead
  const arriveRef = useRef(arrive);
  arriveRef.current = arrive;
  useEffect(() => {
    if (!trip) return;
    const span = groups.indexOf(trip.to) - groups.indexOf(trip.from);
    const id = window.setTimeout(() => arriveRef.current(), (Math.abs(span) > 1 ? 2700 : 1900) + 400);
    return () => window.clearTimeout(id);
  }, [trip, groups]);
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
      <section aria-label={tt("Your islands", "เกาะของคุณ")} className="idp-world relative isolate overflow-hidden">
        <SkyMap
          groups={groups}
          keeps={keeps}
          isles={isles}
          from={upFrom}
          onPick={(g) => {
            setSettled(false);
            setFromSky(true);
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
      className={cn("idp-world relative isolate overflow-hidden text-white", fromSky && "isle-arrive")}
      style={{ background: DEEP.sea }}
      onClick={seaClick}
      onAnimationEnd={(e) => (e.target === e.currentTarget ? setFromSky(false) : undefined)}
    >
      <SeaMist />
      {/* ------------------------------------------------ the lands themselves */}
      {/* the same width as the landmarks over it (`.idp-lands`), so they stay on their island on a wide screen */}
      <div aria-hidden className="idp-lands absolute inset-y-0 left-1/2 -z-10 w-full -translate-x-1/2 overflow-hidden">
      <div className={cn("absolute inset-y-0 left-0 flex", strip.className)} style={strip.style}>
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
      </div>

      {/* ------------------------------------------------- the three lands */}
      <div className="relative z-20 flex gap-2 p-3">
      {groups.length > 1 ? (
        <button
          type="button"
          onClick={toSky}
          title={tt("All islands", "ดูทุกเกาะ")}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/85 px-3.5 text-ink transition-colors hover:bg-white"
        >
          <MapIcon size={18} />
          <span className="text-sm font-bold max-sm:sr-only">{tt("All islands", "ทุกเกาะ")}</span>
        </button>
      ) : null}
      <div role="tablist" aria-label={tt("Islands", "เกาะ")} className="flex min-w-0 flex-1 gap-2 max-sm:grid" style={{ gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))` }}>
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
                "relative flex min-h-11 items-center gap-2 overflow-hidden rounded-full border-2 py-1 pl-2 pr-1.5 text-left transition-[transform,border-color,box-shadow] duration-200 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:px-1 max-sm:text-center",
                on ? "shadow-[0_8px_22px_rgb(16_24_40/.2)]" : "border-white/0 bg-white/80 text-ink hover:-translate-y-0.5 hover:bg-white",
              )}
              style={on ? { background: b.main, borderColor: "#fff" } : undefined}
            >
              <Emblem id={b.id} size={20} className="shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold leading-tight max-sm:text-[13px]">{t(categoryDictKey(g))}</span>
              </span>
              <Tally done={won} total={all.length} label={tt("done", "ผ่านแล้ว")} className="max-sm:py-0.5" />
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
  // in the middle band of the map: the tabs sit above it and the plan's cards below
  // the island is drawn ISLAND_FIT of its 1200 x 760 box, and the box (about 1.75 wide to 1 high, `.idp-lands`) cuts a little off its top and bottom
  const places = spotsOn(biome.id, keeps.length).map(([x, y]): [number, number] => [50 + (x - 50) * ISLAND_FIT, (380 + (y * 7.6 - 380) * ISLAND_FIT - 37) / 6.86]);
  const placesTall = tall(keeps.length);
  const next = firstOf(keeps, land);
  const roads: [number, number][][] = [
    placesTall.map(([x, y]) => [x, y + 4]),
    // the path stays on the island: it no longer runs out over the sea to the next one (owner, 2026-12-18)
    places.map(([x, y]): [number, number] => [x, y + 7]),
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
              <span className={cn("mt-1 flex items-center justify-center gap-1 whitespace-nowrap text-xs", won ? "font-bold text-[#9a6b00]" : late ? "font-bold text-[#c2410c]" : k.state === "ready" ? "font-bold text-[#c8302f]" : "text-muted")}>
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
      {k.chestWaiting ? tt("Collect points", "รับแต้ม") : k.state === "battle" ? tt("Continue", "เรียนต่อ") : tt("Open", "เปิดดู")}
      <i className="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 bg-white" />
    </span>
  );
}

/** What a competency's state is, in plain words (owner, 2026-12-18: not everything a game). */
export function stateText(k: Keep, late: boolean, tt: (en: string, th: string) => string) {
  switch (k.state) {
    case "fog":
      return tt("Waiting for your supervisor's assessment", "รอหัวหน้าประเมิน");
    case "held":
      return tt("No skill gap", "ไม่มีช่องว่างทักษะ");
    case "sealed":
      return tt("No course assigned", "ยังไม่มีคอร์สที่มอบหมาย");
    case "cleared":
      return tt("Completed", "เรียนครบแล้ว");
    default:
      if (late) return tt("Overdue", "เลยกำหนด");
      return k.state === "ready" ? tt("Not started", "ยังไม่เริ่ม") : tt("In progress", "กำลังเรียน");
  }
}

const Mist = () => (
  <svg viewBox="0 0 200 180" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
    {[[40, 120, 34], [78, 104, 40], [124, 110, 42], [164, 124, 32], [100, 142, 44], [58, 146, 32], [146, 150, 34]].map(([x, y, r]) => (
      <circle key={`${x}`} cx={x} cy={y} r={r} fill="#eef2f6" opacity=".72" />
    ))}
  </svg>
);
