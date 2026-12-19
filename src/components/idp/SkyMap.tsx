"use client";

import { Tally } from "./Tally";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Anchor, ArrowRight, BookOpen, Check, Compass, TreePalm, UserCheck, X } from "lucide-react";
import { categoryDictKey, pick, type CourseCategory } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { BIOMES, Emblem } from "./biomes";
import { KeepArt } from "./KeepArt";
import { road, spotsOn } from "./places";
import { flagOf } from "./StatusFlag";
import type { IsleCourse, SideIsles } from "@/server/side-isles";
import { BeachIsland, DEEP, Islet, Ship, SmallIsland, Turtle, ZoneIsland } from "./WorldArt";

/** The gate a course opens through: the land of its group. */
const gateOf = (c: IsleCourse) => BIOMES[c.category].id;

/** The world is drawn in a 1600 x 1000 box; each zone's island in it: x, y, width (its height follows the 1200 x 760 island box). */
/** the clouds: left %, top %, width %, delay s; placed where no name tag, and not the turtle, is;
 *  never clipped, so one drifting past an edge is not cut (owner, 2026-12-20) */
const CLOUDS: [number, number, number, number][] = [
  [4, 4, 16, 0],
  [62, 2, 14, -20],
  [86, 30, 12, -8],
  [-3, 50, 15, -34],
  [22, 80, 13, -12],
];
const WORLD_W = 1600;
const WORLD_H = 1000;
const ISLE = 760 / 1200;
const THREE: Record<CourseCategory, [number, number, number]> = {
  // like the two-island map: the desert (Managerial) where the desert stood, top centre
  // lifted 60 from where they were (owner, 2026-12-20: the map sat too low)
  MANAGERIAL: [480, 70, 560],
  CORE: [110, 410, 660],
  FUNCTIONAL: [880, 300, 640],
};
const TWO: [number, number, number][] = [
  [110, 390, 680],
  [840, 270, 680],
];
/** the two small islands: what the manager assigned (top left) and what the person took up (bottom right); x, y, width of a 600 x 380 box */
const SMALL = 380 / 600;
const FROM_BOSS: [number, number, number] = [30, 140, 360];
const OWN: [number, number, number] = [1190, 700, 340];
/**
 * Where pressing opens their boards: the outline of each picture
 * (public/idp/ship.webp, beach.webp) and a little around it, so the bow, the
 * sails and the palms count and the open sea beside them does not.
 */
const SHIP_SHAPE =
  "polygon(16% 0%, 14% 6%, 14% 11%, 6% 20%, 3% 25%, 3% 44%, 5% 53%, 8% 63%, 17% 72%, 32% 82%, 49% 91%, 71% 100%, 86% 100%, 89% 91%, 94% 82%, 97% 77%, 97% 67%, 94% 58%, 84% 53%, 78% 48%, 76% 34%, 63% 25%, 60% 15%, 44% 11%, 42% 6%, 28% 0%)";
const BEACH_SHAPE =
  "polygon(38% 0%, 29% 1%, 26% 11%, 7% 20%, 6% 34%, 10% 42%, 5% 56%, 4% 67%, 8% 82%, 15% 91%, 31% 100%, 68% 100%, 85% 91%, 94% 77%, 95% 58%, 89% 48%, 90% 39%, 93% 34%, 93% 20%, 74% 11%, 71% 1%, 61% 0%)";
/** where the courses stand on a small island, in percent of its box: no path, just places on the grass */
const PINS: [number, number][] = [[30, 48], [52, 38], [72, 52], [40, 68], [62, 72], [50, 55]];
/** ...and on the ship's deck, in a row along it */
const DECK: [number, number][] = [[22, 54], [35, 54], [48, 54], [61, 54], [74, 54], [28, 60]];
const isLate = (k: Keep) => k.dueDate !== null && k.dueDate < new Date().toISOString().slice(0, 10);

/**
 * The plan seen from the sky (owner, 2026-12-18), drawn like a game world map:
 * a deep sea with every side of competencies as its own island, each with its
 * own ground and every landmark already standing on it, and scenery between
 * them. Pressing an island flies down into it; the map of that island then
 * takes over (`WorldMap`).
 */
export function SkyMap({
  groups,
  keeps,
  isles,
  onPick,
  from = null,
}: {
  groups: CourseCategory[];
  keeps: Keep[];
  isles?: SideIsles;
  onPick: (g: CourseCategory) => void;
  /** coming back up out of this island: start zoomed into it and fly up */
  from?: CourseCategory | null;
}) {
  const { t, tt, lang } = useT();
  const [down, setDown] = useState<CourseCategory | null>(() => (from && !reducedMotion() ? from : null));
  useEffect(() => {
    if (!from) return;
    // two frames, so the zoomed-in start is painted before it eases out
    let b = 0;
    const a = requestAnimationFrame(() => (b = requestAnimationFrame(() => setDown(null))));
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, [from]);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const place = (g: CourseCategory) => (groups.length === 2 ? TWO[groups.indexOf(g)]! : THREE[g]);
  const pickIsland = (g: CourseCategory) => {
    if (down) return;
    if (reducedMotion()) return onPick(g);
    setDown(g);
    timer.current = window.setTimeout(() => onPick(g), 900);
  };
  /** fly down: the picked island grows until it fills the frame, centred */
  const zoom = (g: CourseCategory): CSSProperties => {
    const [x, y, w] = place(g);
    const cx = ((x + w / 2) / WORLD_W) * 100;
    const cy = ((y + (w * ISLE) / 2) / WORLD_H) * 100;
    // the island ends the size it has in the island view (`ISLAND_FIT`), so the change over is one picture
    return { transformOrigin: `${cx}% ${cy}%`, transform: `translate(${50 - cx}%, ${50 - cy}%) scale(${((WORLD_W / w) * 0.86).toFixed(3)})` };
  };
  const box = (x: number, y: number, w: number): CSSProperties => ({
    left: `${(x / WORLD_W) * 100}%`,
    top: `${(y / WORLD_H) * 100}%`,
    width: `${(w / WORLD_W) * 100}%`,
    height: `${((w * ISLE) / WORLD_H) * 100}%`,
  });

  return (
    <div
      className="sky-fill relative overflow-hidden md:flex md:h-(--sky) md:items-center"
      style={{ background: DEEP.sea, "--sky": "clamp(480px, calc(100dvh - 230px), 860px)" } as CSSProperties}
    >
      {/* the world and the buttons over it keep one shape, so each name stays on its island */}
      <div
        className={cn(
          "sky-world relative mx-auto aspect-[1600/1000] w-full transition-transform duration-[900ms] ease-[cubic-bezier(.65,0,.35,1)] will-change-transform motion-reduce:transition-none md:w-[min(100%,calc(var(--sky)*1.6))]",
          down && "sky-zooming",
        )}
        style={down ? zoom(down) : undefined}
      >
        <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} aria-hidden className="absolute inset-0 size-full overflow-visible">
          {/* open sea from edge to edge, no sky and no horizon (owner, 2026-12-19); it starts in the colour of the page above it, so no seam shows */}
          <defs>
            <linearGradient id="skymap-sea" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1000">
              <stop offset="0" stopColor={DEEP.sea} />
              <stop offset="1" stopColor="#1f4fbf" />
            </linearGradient>
          </defs>
          <rect x="-2000" y="-1600" width="5600" height="4200" fill="url(#skymap-sea)" />
          <g stroke={DEEP.wave} strokeWidth="4" strokeLinecap="round" fill="none" opacity=".75">
            {[[90, 60], [420, 110], [700, 30], [1010, 90], [1380, 50], [1240, -60], [240, -50], [120, 330], [380, 240], [1460, 300], [760, 440], [60, 700], [1420, 840], [700, 980], [1150, 250], [300, 450], [990, 860], [1540, 560], [40, 960], [860, 260], [1560, 260]].map(([x, y], i) => (
              <path key={`${x}-${y}`} className="sea-swell" style={{ "--d": `${-(i % 5) * 0.9}s` } as CSSProperties} d={`M${x} ${y} q10 -9 20 0 q10 9 20 0 q10 -9 20 0`} />
            ))}
          </g>
          {/* scenery far off: no side of competencies, only the world around them */}
          {/* balanced round the two (or three) zones: ship top left, desert top centre, boat top right, beach bottom right, an islet bottom left */}
          {/* Managerial is the desert island itself; without it, the desert stays as scenery */}
          {groups.includes("MANAGERIAL") ? null : (
            <g transform={`translate(${THREE.MANAGERIAL[0]} ${THREE.MANAGERIAL[1]}) scale(${THREE.MANAGERIAL[2] / 1200})`}>
              <ZoneIsland id="peaks" />
            </g>
          )}
          <Islet x={1540} y={700} s={0.55} kind="ice" />
          <Islet x={150} y={860} s={0.9} kind="green" />
          <g className="sea-swim">
            <Turtle x={860} y={880} s={0.75} />
          </g>
          {/* a small sailing boat going to and fro between the islands */}
          <g className="sea-sail">
            <g transform="translate(1300 186) scale(.62)">
              <g className="sea-rock sea-svg-anim">
                <image href="/idp/boat.webp" x={-60} y={-110} width={120} height={135} preserveAspectRatio="xMidYMid meet" />
              </g>
              <path d="M-80 26 q12 -6 24 0 M58 26 q12 -6 24 0" stroke="#bfe6ff" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".7" />
            </g>
          </g>
          {/* gulls crossing high */}
          <g className="gulls">
            {[[0, 0], [34, 14], [64, -6]].map(([gx, gy]) => (
              <g key={gx} transform={`translate(${gx} ${120 + gy})`}>
                <path className="flap sea-svg-anim" d="M-12 0 q6 -8 12 0 q6 -8 12 0" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
              </g>
            ))}
          </g>
        </svg>

        {/* each zone is one button: its island, its landmarks and its name */}
        {groups.map((g, i) => {
          const b = BIOMES[g];
          const [x, y, w] = place(g);
          const all = keeps.filter((k) => k.group === g);
          const done = all.filter((k) => k.state === "cleared" || k.state === "held").length;
          const spots = spotsOn(b.id, all.length);
          const whole = done === all.length && all.length > 0;
          return (
            <button
              key={g}
              type="button"
              onClick={() => pickIsland(g)}
              aria-label={`${t(categoryDictKey(g))}, ${tt(`${done} of ${all.length} done`, `ผ่านแล้ว ${done} จาก ${all.length}`)}`}
              className="group absolute rounded-[40%] outline-offset-4 focus-visible:outline-4 focus-visible:outline-white max-md:pointer-events-none"
              style={{ ...box(x, y, w), zIndex: Math.round(y / 10) }}
            >
              <span className="absolute inset-0 block transition-transform duration-300 ease-out md:group-hover:-translate-y-2">
                <svg viewBox="0 0 1200 760" aria-hidden className="absolute inset-0 size-full overflow-visible">
                  <ZoneIsland id={b.id} />
                </svg>
                {spots.length > 1 ? (
                  <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
                    <path d={road(spots.map(([sx, sy]) => [sx, sy + 7]))} fill="none" stroke="#fff6dc" strokeWidth="3" strokeDasharray="7 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </svg>
                ) : null}
                {all.map((k, n) => {
                  const [sx, sy] = spots[n]!;
                  return (
                    <span key={k.key} aria-hidden className="absolute w-[17%] -translate-x-1/2 -translate-y-1/2" style={{ left: `${sx}%`, top: `${sy}%` }}>
                      <KeepArt
                        biome={b}
                        shape={n}
                        open={k.state !== "sealed" && k.state !== "fog"}
                        flag={flagOf(k, isLate(k))}
                        className={cn("keep-cut w-full", k.state === "sealed" && "keep-cut-grey", k.state === "fog" && "keep-cut-mist")}
                      />
                    </span>
                  );
                })}
              </span>
              {/* the zone's name: a tag pinned into its shore */}
              <span
                className={cn(
                  "animate-keep-rise absolute left-1/2 top-[3%] flex items-center gap-2 whitespace-nowrap rounded-full bg-white py-1.5 pl-1.5 pr-3.5 text-left text-ink shadow-[0_10px_24px_rgb(5_20_45/.35)] transition-transform duration-200 max-md:hidden md:group-hover:scale-105",
                  down && "invisible",
                )}
                style={{ animationDelay: `${0.15 + i * 0.1}s` }}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full text-white" style={{ background: b.main }}>
                  <Emblem id={b.id} size={17} />
                </span>
                <span>
                  <span className="block text-sm font-bold leading-tight">{t(categoryDictKey(g))}</span>
                </span>
                <Tally done={done} total={all.length} label={tt("done", "ผ่านแล้ว")} className="bg-surface ring-0" />
                <ArrowRight size={15} className="text-muted transition-transform group-hover:translate-x-0.5" />
                <i className="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 bg-white" />
              </span>
            </button>
          );
        })}

        {isles ? (
          <>
            <Isle nudge ship at={FROM_BOSS} tone="meadow" courses={isles.fromManager} hidden={Boolean(down)} title={tt("From your manager", "หัวหน้ามอบหมาย")} icon={<UserCheck size={16} />} empty={tt("Nothing assigned yet", "ยังไม่มีคอร์สที่มอบหมาย")} />
            <Isle at={OWN} tone="garden" courses={isles.ownChoice} hidden={Boolean(down)} title={tt("Your own picks", "คอร์สที่เลือกเรียนเอง")} icon={<Compass size={16} />} empty={tt("Pick any course in Learning", "เลือกคอร์สใดก็ได้ในหน้าเรียนรู้")} emptyHref="/lms" />
          </>
        ) : null}

        {/* big see-through clouds drifting over the sea and the islands (owner, 2026-12-20: bring them back,
            more life); under the name tags so no name is covered, and never in the way of a press */}
        <div aria-hidden className="pointer-events-none absolute inset-0 z-[5]">
          {CLOUDS.map(([x, y, w, d], i) => (
            <svg key={i} viewBox="0 0 220 90" overflow="visible" className="sky-cloud absolute" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, "--d": `${d}s`, "--dur": `${60 + i * 9}s` } as CSSProperties}>
              {/* a puffy white body with a pale blue underside, in a soft halo that melts
                  into the sea, so it reads as a cloud and has no hard edge (owner, 2026-12-20) */}
              <defs>
                <filter id={`cloud-halo-${i}`} x="-30%" y="-60%" width="160%" height="220%">
                  <feGaussianBlur stdDeviation="9" />
                </filter>
                <filter id={`cloud-soft-${i}`} x="-10%" y="-20%" width="120%" height="140%">
                  <feGaussianBlur stdDeviation="1.6" />
                </filter>
              </defs>
              <g filter={`url(#cloud-halo-${i})`} opacity=".55">
                <ellipse cx="110" cy="58" rx="104" ry="34" fill="#e4efff" />
              </g>
              <g filter={`url(#cloud-soft-${i})`}>
                <g fill="#ffffff" opacity=".93">
                  <circle cx="62" cy="52" r="24" />
                  <circle cx="98" cy="38" r="32" />
                  <circle cx="140" cy="46" r="26" />
                  <circle cx="170" cy="58" r="18" />
                  <circle cx="40" cy="64" r="16" />
                  <rect x="40" y="54" width="140" height="26" rx="13" />
                </g>
                <path d="M30 70 C60 82 160 84 186 68 C182 78 170 82 150 82 H58 C42 82 32 78 30 70 Z" fill="#cfe0f8" opacity=".9" />
              </g>
            </svg>
          ))}
        </div>

        {/* a fine grain over the whole picture, like a printed poster */}
        <div aria-hidden className="map-grain pointer-events-none absolute inset-0 z-[56]" />
      </div>


      {/* on a phone the islands are small: the same choices as a list under them */}
      <div className="relative space-y-2 px-3 pb-3 md:hidden">
        {groups.map((g) => {
          const b = BIOMES[g];
          const all = keeps.filter((k) => k.group === g);
          const done = all.filter((k) => k.state === "cleared" || k.state === "held").length;
          return (
            <button key={g} type="button" onClick={() => pickIsland(g)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white px-3 text-left text-ink shadow">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: b.main }}>
                <Emblem id={b.id} size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold leading-tight">{t(categoryDictKey(g))}</span>
              </span>
              <Tally done={done} total={all.length} label={tt("done", "ผ่านแล้ว")} className="bg-surface ring-0" />
              <ArrowRight size={16} className="text-muted" />
            </button>
          );
        })}
      </div>

      {isles && isles.fromManager.length + isles.ownChoice.length ? (
        <div className="relative space-y-2 px-3 pb-3 md:hidden">
          <BoardButton courses={isles.fromManager} from="boss" title={tt("From your manager", "หัวหน้ามอบหมาย")} />
          <BoardButton courses={isles.ownChoice} from="own" title={tt("Your own picks", "คอร์สที่เลือกเรียนเอง")} />
        </div>
      ) : null}

      <p className="pointer-events-none absolute inset-x-0 bottom-3 z-[60] text-center max-md:hidden">
        <span className="rounded-full bg-white/90 px-4 py-1.5 text-sm font-bold text-ink shadow">{tt("Pick a category to see its competencies", "เลือกด้านเพื่อดูสมรรถนะในด้านนั้น")}</span>
      </p>
    </div>
  );
}

/**
 * A small island of courses outside the sides of competencies: all of them
 * together, no path, each a pin that opens its course.
 */
function Isle({
  at: [x, y, w],
  tone,
  courses,
  title,
  icon,
  empty,
  emptyHref,
  hidden,
  nudge,
  ship,
}: {
  at: [number, number, number];
  tone: "meadow" | "garden";
  courses: IsleCourse[];
  title: string;
  icon: React.ReactNode;
  empty: string;
  emptyHref?: string;
  hidden: boolean;
  /** the courses not finished yet keep hopping, to be noticed (owner: what the manager assigned) */
  nudge?: boolean;
  /** carried on the big wooden ship instead of an island */
  ship?: boolean;
}) {
  const { tt, lang } = useT();
  const shown = courses.slice(0, PINS.length);
  const more = courses.length - shown.length;
  const done = courses.filter((c) => c.complete).length;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (hidden) setOpen(false);
  }, [hidden]);
  return (
    <div
      className={cn("absolute z-50 max-md:pointer-events-none", hidden && "invisible")}
      style={{ left: `${(x / WORLD_W) * 100}%`, top: `${(y / WORLD_H) * 100}%`, width: `${(w / WORLD_W) * 100}%`, height: `${((w * SMALL) / WORLD_H) * 100}%` }}
    >
      <svg viewBox="0 0 600 380" aria-hidden className="absolute inset-0 size-full overflow-visible">
        {ship ? (
          <>
            <g className="sea-rock sea-svg-anim" style={{ animationDuration: "6s" }}>
              <Ship />
            </g>
          </>
        ) : tone === "garden" ? (
          <BeachIsland />
        ) : (
          <SmallIsland tone={tone} />
        )}
      </svg>
      {/* the ship or island itself opens its quest board too */}
      {courses.length ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => setOpen(true)}
          style={{ clipPath: ship ? SHIP_SHAPE : BEACH_SHAPE }}
          className="absolute inset-0 cursor-pointer max-md:hidden"
        />
      ) : null}
      <button
        type="button"
        disabled={!courses.length}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="absolute left-1/2 top-[2%] z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-white py-1 pl-1 pr-3 text-xs font-bold text-ink shadow-[0_8px_20px_rgb(5_20_45/.35)] transition-transform enabled:hover:scale-105 max-md:hidden"
      >
        <span className="grid size-6 place-items-center rounded-full bg-ink text-white">{icon}</span>
        {title}
        <Tally done={done} total={courses.length} label={tt("done", "เสร็จแล้ว")} className="bg-surface ring-0" />
      </button>
      {open ? <QuestBoard courses={courses} title={title} from={ship ? "boss" : "own"} onClose={close} /> : null}
      {shown.length === 0 ? (
        emptyHref ? (
          <Link href={emptyHref} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-brand shadow max-md:hidden">
            {empty}
          </Link>
        ) : (
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-white/80 px-3 py-1 text-[11px] font-bold text-muted max-md:hidden">{empty}</span>
        )
      ) : null}
      {shown.map((c, i) => {
        const [px, py] = (ship ? DECK : PINS)[i]!;
        const name = pick(lang, c.titleEn, c.titleTh);
        return (
          <Link
            key={c.slug}
            href={`/lms/${c.slug}`}
            data-travel={gateOf(c)}
            aria-label={`${name}, ${c.complete ? tt("done", "เรียนจบแล้ว") : `${c.progress}%`}`}
            className="group/pin absolute -translate-x-1/2 -translate-y-full max-md:hidden"
            style={{ left: `${px}%`, top: `${py}%` }}
          >
            <span className={cn("block", nudge && !c.complete && "animate-hop")} style={{ animationDelay: `${i * 0.25}s` }}>
            {/* the pin: a round marker with how far along it is as its rim, on a short stem */}
            <span
              className="grid size-9 place-items-center rounded-full p-[3px] shadow-[0_6px_14px_rgb(5_20_45/.35)] transition-transform duration-200 group-hover/pin:-translate-y-1 group-hover/pin:scale-110"
              style={{ background: c.complete ? "#ffc21a" : `conic-gradient(${BIOMES[c.category].main} ${c.progress}%, #ffffff ${c.progress}%)` }}
            >
              <span className="grid size-full place-items-center rounded-full bg-white" style={{ color: BIOMES[c.category].main }}>
                {c.complete ? <Check size={16} strokeWidth={3.4} className="text-[#b07d00]" /> : <BookOpen size={15} />}
              </span>
            </span>
            <i className="mx-auto block h-2.5 w-1 rounded-b bg-white" />
            </span>
            <span className="pointer-events-none absolute bottom-full left-1/2 mb-1 w-max max-w-[200px] -translate-x-1/2 rounded-lg bg-ink px-2 py-1 text-[11px] font-bold leading-snug text-white opacity-0 transition-opacity group-hover/pin:opacity-100 group-focus-visible/pin:opacity-100">
              {name}
            </span>
          </Link>
        );
      })}
      {more > 0 ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={tt("See every course", "ดูทุกคอร์ส")}
          className="absolute bottom-[14%] right-[12%] min-h-7 rounded-full bg-white px-2.5 text-[11px] font-bold text-ink shadow transition-transform hover:scale-105 max-md:hidden"
        >
          +{more}
        </button>
      ) : null}
    </div>
  );
}

/** On a phone the ship and the beach are rows under the map, each opening its quest board. */
function BoardButton({ courses, from, title }: { courses: IsleCourse[]; from: "boss" | "own"; title: string }) {
  const { tt } = useT();
  const say = (w: readonly [string, string]) => tt(w[0], w[1]);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!courses.length) return null;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="quest-row flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left shadow"
      >
        <span className="quest-row-mark grid size-10 shrink-0 place-items-center rounded-xl">
          {from === "boss" ? <Anchor size={20} /> : <TreePalm size={20} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{title}</span>
          <span className="block text-xs text-muted">{say(BOARD_WORDS[from].open)}</span>
        </span>
        <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold tabular-nums">
          {courses.filter((c) => c.complete).length}/{courses.length}
        </span>
      </button>
      {open ? <QuestBoard courses={courses} title={title} from={from} onClose={close} /> : null}
    </>
  );
}

/**
 * The quest board of the ship or the beach island (owner, 2026-12-18): a
 * wooden bulletin board with one pinned note per course, each opening through
 * its land's gate. Rendered on the page body so no zoom of the map moves it.
 */
/** What each board says, so it reads like the place that was pressed. */
const BOARD_WORDS = {
  boss: {
    name: ["Captain's orders", "คำสั่งกัปตัน"],
    lead: ["Courses your manager posted on the ship for you", "คอร์สที่หัวหน้าสั่งไว้บนเรือให้คุณ"],
    open: ["Open the captain's orders", "เปิดคำสั่งกัปตัน"],
  },
  own: {
    name: ["Your own picks", "คอร์สที่เลือกเรียนเอง"],
    lead: ["Courses you picked up yourself, at your own pace", "คอร์สที่คุณเลือกเอง เรียนตามจังหวะของคุณ"],
    open: ["Open your own picks", "เปิดคอร์สที่เลือกเรียนเอง"],
  },
} as const;

function QuestBoard({ courses, title, from, onClose }: { courses: IsleCourse[]; title: string; from: "boss" | "own"; onClose: () => void }) {
  const { tt, lang } = useT();
  const say = (w: readonly [string, string]) => tt(w[0], w[1]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      back?.focus?.();
    };
  }, [onClose]);
  const done = courses.filter((c) => c.complete).length;
  // unfinished quests first, the ones under way before the new ones
  const order = [...courses].sort((a, b) => Number(a.complete) - Number(b.complete) || b.progress - a.progress);
  return createPortal(
    <div className="fixed inset-0 z-[90] grid place-items-center p-3" role="presentation">
      <div aria-hidden className="quest-dim absolute inset-0 bg-[#04142a]/60" onClick={onClose} />
      {/* the map's own look (owner, 2026-12-19): a plain card with the place's picture over a strip of sky and sea */}
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={say(BOARD_WORDS[from].name)}
        tabIndex={-1}
        className="quest-board relative flex max-h-[86dvh] w-[min(600px,100%)] flex-col overflow-hidden rounded-[28px] bg-[var(--color-card)] text-ink shadow-[0_30px_70px_rgb(2_12_30/.5)] outline-none"
      >
        <div aria-hidden className="quest-head relative h-32 shrink-0 sm:h-40">
          <img src={from === "boss" ? "/idp/ship.webp" : "/idp/beach.webp"} alt="" className="absolute bottom-1 left-1/2 h-[92%] -translate-x-1/2 object-contain" />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={tt("Close", "ปิด")}
          className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/90 text-ink shadow transition-transform hover:scale-105 active:scale-95"
        >
          <X size={18} />
        </button>
        <div className="flex items-end gap-3 px-5 pb-3 pt-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-tight">{title}</h2>
            <p className="text-sm text-muted">{say(BOARD_WORDS[from].lead)}</p>
          </div>
          <Tally done={done} total={courses.length} label={tt("done", "เสร็จแล้ว")} className="bg-surface ring-0" />
        </div>
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-4">
          {order.map((c, i) => {
            const b = BIOMES[c.category];
            const state = c.complete ? "done" : c.progress > 0 ? "going" : "new";
            return (
              <li key={c.slug} className="quest-note-wrap" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <Link
                  href={`/lms/${c.slug}`}
                  data-travel={gateOf(c)}
                  onClick={onClose}
                  className="quest-note group flex min-h-16 items-center gap-3 rounded-2xl bg-surface px-3 py-2.5"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: b.main }}>
                    <Emblem id={b.id} size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-bold" style={{ color: b.edge }}>{pick(lang, b.nameEn, b.nameTh)}</span>
                    <span className="line-clamp-2 block text-sm font-bold leading-snug">{pick(lang, c.titleEn, c.titleTh)}</span>
                    {state === "going" ? (
                      <span className="mt-1 flex items-center gap-2">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10">
                          <span className="block h-full rounded-full bg-[#f5a524]" style={{ width: `${c.progress}%` }} />
                        </span>
                        <span className="shrink-0 text-xs font-bold tabular-nums">{c.progress}%</span>
                      </span>
                    ) : null}
                  </span>
                  {state === "done" ? (
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#2fa55a]/15 px-2.5 py-1 text-xs font-bold text-[#1f7f42]">
                      <Check size={14} strokeWidth={3} />
                      {tt("Completed", "เรียนจบแล้ว")}
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-muted">
                      {state === "new" ? tt("Not started", "ยังไม่เริ่ม") : null}
                      <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
