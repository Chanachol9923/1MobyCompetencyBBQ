"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Check } from "lucide-react";
import { categoryDictKey, pick, type CourseCategory } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { BIOMES, Emblem } from "./biomes";
import { KeepArt } from "./KeepArt";
import { road, wide } from "./places";
import { flagOf } from "./StatusFlag";
import { Clouds, DEEP, Islet, Serpent, Volcano, ZoneIsland } from "./WorldArt";

/** The world is drawn in a 1600 x 1000 box; each zone's island in it: x, y, width (its height follows the 1200 x 760 island box). */
const WORLD_W = 1600;
const WORLD_H = 1000;
const ISLE = 760 / 1200;
const THREE: Record<CourseCategory, [number, number, number]> = {
  MANAGERIAL: [470, 150, 660],
  CORE: [60, 470, 720],
  FUNCTIONAL: [820, 480, 720],
};
const TWO: [number, number, number][] = [
  [70, 330, 760],
  [790, 380, 760],
];
const isLate = (k: Keep) => k.dueDate !== null && k.dueDate < new Date().toISOString().slice(0, 10);

/**
 * The plan seen from the sky (owner, 2026-12-18), drawn like a game world map:
 * a deep sea with every side of competencies as its own island, each with its
 * own ground and every landmark already standing on it, and scenery between
 * them. Pressing an island flies down into it; the map of that island then
 * takes over (`WorldMap`).
 */
export function SkyMap({ groups, keeps, onPick }: { groups: CourseCategory[]; keeps: Keep[]; onPick: (g: CourseCategory) => void }) {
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
      className="relative overflow-hidden md:flex md:h-(--sky) md:items-center"
      style={{ background: DEEP.sea, "--sky": "clamp(480px, calc(100dvh - 230px), 860px)" } as CSSProperties}
    >
      {/* the world and the buttons over it keep one shape, so each name stays on its island */}
      <div
        className="relative mx-auto aspect-[1600/1000] w-full transition-transform duration-[900ms] ease-[cubic-bezier(.6,0,.3,1)] motion-reduce:transition-none md:w-[min(100%,calc(var(--sky)*1.6))]"
        style={down ? zoom(down) : undefined}
      >
        <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} aria-hidden className="absolute inset-0 size-full">
          <g stroke={DEEP.wave} strokeWidth="4" strokeLinecap="round" fill="none" opacity=".6">
            {[[120, 120], [380, 260], [1300, 90], [1460, 330], [760, 420], [140, 900], [1420, 920], [760, 960], [1180, 300], [300, 420]].map(([x, y]) => (
              <path key={`${x}-${y}`} d={`M${x} ${y} q10 -8 20 0 q10 8 20 0`} />
            ))}
          </g>
          {/* scenery far off: no side of competencies, only the world around them */}
          {groups.length === 2 ? <Volcano x={800} y={170} s={0.9} /> : <Volcano x={1420} y={150} s={0.6} />}
          <Islet x={150} y={150} s={1.2} kind="ice" />
          <Islet x={260} y={210} s={0.7} kind="ice" />
          <Islet x={1460} y={560} s={0.9} kind="sand" />
          <Islet x={1520} y={860} s={1.1} kind="green" />
          <Islet x={90} y={880} s={0.9} kind="green" />
          <Islet x={600} y={300} s={0.6} kind="rock" />
          <Islet x={1120} y={180} s={0.7} kind="rock" />
          <Islet x={780} y={930} s={0.8} kind="sand" />
          <Serpent x={groups.length === 2 ? 560 : 760} y={groups.length === 2 ? 880 : 420} />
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
              style={box(x, y, w)}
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

        {/* low clouds drift over everything, the way they do in the picture the owner sent */}
        <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} aria-hidden className="pointer-events-none absolute inset-0 size-full">
          <Clouds spots={[[700, 380, 1.2], [790, 420, 0.9], [1250, 700, 1], [300, 760, 0.8], [1100, 250, 0.9]]} />
        </svg>
      </div>

      {/* the edge of the world darkens, so the eye stays on the islands */}
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at center, transparent 55%, ${DEEP.far} 100%)` }} />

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

      <p className="pointer-events-none absolute inset-x-0 top-4 text-center">
        <span className="rounded-full bg-white/90 px-4 py-1.5 text-sm font-bold text-ink shadow">{tt("Pick an island to fly down to it", "เลือกเกาะที่จะบินลงไป")}</span>
      </p>
    </div>
  );
}
