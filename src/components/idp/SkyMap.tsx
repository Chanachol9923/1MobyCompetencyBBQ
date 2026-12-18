"use client";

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
import { road, wide } from "./places";
import { flagOf } from "./StatusFlag";
import type { IsleCourse, SideIsles } from "@/server/side-isles";
import { BeachIsland, Clouds, DEEP, Desert, Islet, Ship, SmallIsland, Turtle, ZoneIsland, KrakenArms } from "./WorldArt";

/** The gate a course opens through: the land of its group. */
const gateOf = (c: IsleCourse) => BIOMES[c.category].id;

/** The world is drawn in a 1600 x 1000 box; each zone's island in it: x, y, width (its height follows the 1200 x 760 island box). */
const WORLD_W = 1600;
const WORLD_H = 1000;
const ISLE = 760 / 1200;
const THREE: Record<CourseCategory, [number, number, number]> = {
  // like the two-island map: the desert (Managerial) where the desert stood, top centre
  MANAGERIAL: [500, 40, 560],
  CORE: [90, 400, 690],
  FUNCTIONAL: [830, 330, 670],
};
const TWO: [number, number, number][] = [
  [90, 400, 690],
  [820, 310, 690],
];
/** the two small islands: what the manager assigned (top left) and what the person took up (bottom right); x, y, width of a 600 x 380 box */
const SMALL = 380 / 600;
const FROM_BOSS: [number, number, number] = [60, 90, 390];
const OWN: [number, number, number] = [1190, 770, 330];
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
export function SkyMap({ groups, keeps, isles, onPick }: { groups: CourseCategory[]; keeps: Keep[]; isles?: SideIsles; onPick: (g: CourseCategory) => void }) {
  const { t, tt, lang } = useT();
  const [down, setDown] = useState<CourseCategory | null>(null);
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
    return { transformOrigin: `${cx}% ${cy}%`, transform: `translate(${50 - cx}%, ${50 - cy}%) scale(${(WORLD_W / w).toFixed(3)})` };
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
        className="sky-world relative mx-auto aspect-[1600/1000] w-full transition-transform duration-[900ms] ease-[cubic-bezier(.6,0,.3,1)] motion-reduce:transition-none md:w-[min(100%,calc(var(--sky)*1.6))]"
        style={down ? zoom(down) : undefined}
      >
        <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} aria-hidden className="absolute inset-0 size-full">
          <g stroke={DEEP.wave} strokeWidth="4" strokeLinecap="round" fill="none" opacity=".6">
            {[[120, 320], [380, 260], [1300, 90], [1460, 330], [760, 420], [140, 900], [1420, 640], [760, 980], [1180, 300], [300, 420], [980, 960], [620, 60]].map(([x, y], i) => (
              <path key={`${x}-${y}`} className="sea-swell" style={{ "--d": `${-(i % 5) * 0.9}s` } as CSSProperties} d={`M${x} ${y} q10 -8 20 0 q10 8 20 0`} />
            ))}
          </g>
          {/* scenery far off: no side of competencies, only the world around them */}
          {/* balanced round the two (or three) zones: ship top left, desert top centre, boat top right, beach bottom right, an islet bottom left */}
          {/* Managerial is the desert island itself; without it, the desert stays as scenery */}
          {groups.includes("MANAGERIAL") ? null : <Desert x={760} y={190} s={1.15} />}
          <Islet x={1420} y={120} s={0.6} kind="ice" />
          <Islet x={220} y={890} s={1.2} kind="green" />
          <Islet x={960} y={930} s={0.8} kind="sand" />
          <g className="sea-swim">
            <Turtle x={640} y={880} s={0.9} />
          </g>
          {/* a small sailing boat going to and fro between the islands */}
          <g className="sea-sail">
            <g transform="translate(1180 190)">
              <g className="sea-rock sea-svg-anim">
                <ellipse cx="0" cy="26" rx="56" ry="9" fill="#0b2a4f" opacity=".3" />
                <path d="M-46 4 H46 L32 22 H-34 Z" fill="#7a4a2c" />
                <path d="M-46 4 H46 L42 10 H-42 Z" fill="#a8693d" />
                <path d="M0 2 V-76" stroke="#5b4636" strokeWidth="4" />
                <path d="M3 -72 L42 -6 H3 Z" fill="#ff6b4a" />
                <path d="M-3 -60 L-34 -6 H-3 Z" fill="#fff" />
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
          const spots = wide(all.length);
          const whole = done === all.length && all.length > 0;
          return (
            <button
              key={g}
              type="button"
              onClick={() => pickIsland(g)}
              aria-label={`${t(categoryDictKey(g))}, ${pick(lang, b.nameEn, b.nameTh)}, ${tt(`${done} of ${all.length} done`, `ผ่านแล้ว ${done} จาก ${all.length}`)}`}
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
                  <span className="block text-[11px] text-muted">{pick(lang, b.nameEn, b.nameTh)}</span>
                </span>
                <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums", whole ? "bg-[#ffd75e] text-[#4a3200]" : "bg-surface text-ink")}>
                  {whole ? <Check size={12} strokeWidth={3.4} /> : null}
                  {done}/{all.length}
                </span>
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

        {/* big see-through clouds drifting over everything (owner: nothing may sit on top of a cloud);
            spread out in time so some are always in view */}
        <div aria-hidden className="pointer-events-none absolute inset-0 z-[55]">
          {[
            [8, 150, 70, -10],
            [30, 110, 85, -40],
            [52, 170, 95, -75],
            [72, 120, 80, -20],
            [18, 90, 75, -55],
            [86, 140, 90, -5],
          ].map(([top, w, t, d]) => (
            <svg
              key={top}
              viewBox="0 0 120 50"
              className="sky-drift absolute left-0 opacity-45"
              style={{ top: `${top}%`, width: `${w / 6}%`, "--t": `${t}s`, "--d": `${d}s` } as CSSProperties}
            >
              <path d="M14 44 C2 44 2 28 16 28 C16 14 36 10 44 22 C50 6 78 6 82 24 C96 18 112 28 104 44 Z" fill="#fff" />
              <path d="M14 44 H104" stroke="#d6e6f7" strokeWidth="5" strokeLinecap="round" />
            </svg>
          ))}
        </div>
        {/* low clouds over everything, the way they are in the picture the owner sent: above every
            island and tag (zones stack by height up to z 40, the small islands z 50), big and see-through so nothing is hidden */}
        <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} aria-hidden className="pointer-events-none absolute inset-0 z-[55] size-full opacity-75">
          <Clouds spots={[[805, 300, 1.3], [1480, 560, 1.4], [1060, 920, 1.5], [470, 900, 1.2], [140, 380, 1.1]]} />
        </svg>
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
                <span className="block text-xs text-muted">{pick(lang, b.nameEn, b.nameTh)}</span>
              </span>
              <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold tabular-nums">
                {done}/{all.length}
              </span>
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
        <span className="rounded-full bg-white/90 px-4 py-1.5 text-sm font-bold text-ink shadow">{tt("Pick an island to fly down to it", "เลือกเกาะที่จะบินลงไป")}</span>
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
            <KrakenArms behind />
            <g className="sea-rock sea-svg-anim" style={{ animationDuration: "6s" }}>
              <Ship />
            </g>
            <KrakenArms />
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
          className="absolute inset-x-[12%] inset-y-[18%] cursor-pointer rounded-full max-md:hidden"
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
        <span className="rounded-full bg-surface px-1.5 tabular-nums">{courses.length ? `${done}/${courses.length}` : "0"}</span>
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
        data-theme={from}
        className="quest-row flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left shadow"
      >
        <span className="quest-row-mark grid size-10 shrink-0 place-items-center rounded-xl">
          {from === "boss" ? <Anchor size={20} /> : <TreePalm size={20} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{title}</span>
          <span className="qb-sub block text-xs">{say(BOARD_WORDS[from].open)}</span>
        </span>
        <span className="qb-chip rounded-full px-2 py-0.5 text-xs font-bold tabular-nums">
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
    kicker: ["The ship", "เรือของหัวหน้า"],
    name: ["Captain's orders", "คำสั่งกัปตัน"],
    lead: ["Courses your manager posted on the ship for you", "คอร์สที่หัวหน้าสั่งไว้บนเรือให้คุณ"],
    start: ["Set sail", "ออกเรือ"],
    done: ["Done", "เสร็จแล้ว"],
    open: ["Open the captain's orders", "เปิดคำสั่งกัปตัน"],
  },
  own: {
    kicker: ["Beach island", "เกาะพักร้อน"],
    name: ["Beach board", "กระดานริมหาด"],
    lead: ["Courses you picked up yourself, at your own pace", "คอร์สที่คุณเลือกเอง เรียนตามจังหวะของคุณ"],
    start: ["Dive in", "เริ่มเลย"],
    done: ["Finished", "เรียนจบ"],
    open: ["Open the beach board", "เปิดกระดานริมหาด"],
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
      <div aria-hidden className="quest-dim absolute inset-0 bg-[#04142a]/70" onClick={onClose} />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={say(BOARD_WORDS[from].name)}
        tabIndex={-1}
        data-theme={from}
        className="quest-board relative flex max-h-[86dvh] w-[min(680px,100%)] flex-col rounded-[22px] p-3 pt-0 outline-none"
      >
        {/* the hanging sign */}
        <div className="relative z-10 mx-auto -mt-5 mb-2 flex flex-col items-center">
          <span className="quest-sign rounded-xl px-6 py-2 text-center">
            <span className="qb-kicker block text-[11px] font-black uppercase tracking-[0.25em]">
              {say(BOARD_WORDS[from].kicker)}
            </span>
            <span className="qb-title block text-lg font-black leading-tight">{say(BOARD_WORDS[from].name)}</span>
          </span>
        </div>
        <div className="qb-ink mb-2 flex items-center gap-2 px-1">
          <span className="qb-chip grid size-8 shrink-0 place-items-center rounded-full">
            {from === "boss" ? <Anchor size={16} /> : <TreePalm size={16} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold leading-tight">{title}</span>
            <span className="qb-sub block text-xs">
              {say(BOARD_WORDS[from].lead)}
              <span className="tabular-nums sm:hidden"> · {done}/{courses.length}</span>
            </span>
          </span>
          <span className="qb-chip shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums max-sm:hidden">
            {tt(`${done} of ${courses.length} done`, `เสร็จ ${done}/${courses.length}`)}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={tt("Close", "ปิด")}
            className="qb-close grid size-9 shrink-0 place-items-center rounded-full transition-transform hover:scale-105 active:scale-95"
          >
            <X size={18} />
          </button>
        </div>
        <ul className="quest-cork grid min-h-0 flex-1 grid-cols-1 gap-x-4 gap-y-5 overflow-y-auto rounded-2xl p-4 pt-5 sm:grid-cols-2 md:grid-cols-3">
          {order.map((c, i) => {
            const b = BIOMES[c.category];
            const state = c.complete ? "done" : c.progress > 0 ? "going" : "new";
            return (
              <li key={c.slug} className="quest-note-wrap" style={{ "--tilt": `${[-2, 1.5, -1, 2, -1.5, 1][i % 6]}deg`, animationDelay: `${Math.min(i, 8) * 45}ms` } as CSSProperties}>
                <Link
                  href={`/lms/${c.slug}`}
                  data-travel={gateOf(c)}
                  onClick={onClose}
                  className="quest-note relative flex h-full min-h-[104px] sm:min-h-[132px] flex-col rounded-md px-3 pb-3 pt-4 text-[#3b2a14]"
                >
                  {from === "boss" ? <i aria-hidden className="quest-seal" /> : <i aria-hidden className="quest-tape" style={{ background: b.bright }} />}
                  <span className="mb-1.5 flex items-center gap-1 text-[10px] font-black uppercase tracking-wider" style={{ color: b.edge }}>
                    <Emblem id={b.id} size={12} />
                    {pick(lang, b.nameEn, b.nameTh)}
                  </span>
                  <span className="line-clamp-3 flex-1 text-sm font-bold leading-snug">{pick(lang, c.titleEn, c.titleTh)}</span>
                  {state === "done" ? (
                    <span className="quest-stamp mt-2 self-end">{say(BOARD_WORDS[from].done)}</span>
                  ) : (
                    <span className="mt-2 flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e3cfa4]">
                        <span className="block h-full rounded-full" style={{ width: `${c.progress}%`, background: b.main }} />
                      </span>
                      <span className="shrink-0 text-xs font-bold tabular-nums">
                        {state === "new" ? say(BOARD_WORDS[from].start) : `${c.progress}%`}
                      </span>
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
