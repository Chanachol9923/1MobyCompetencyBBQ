"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { categoryDictKey, pick, type CourseCategory } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { BIOMES, Emblem } from "./biomes";
import { IslandArt, Islets, SEA } from "./BiomeScene";
import { KeepArt } from "./KeepArt";
import { road, wide } from "./places";
import { flagOf } from "./StatusFlag";

/** Where each island lies on the map of all of them, in the 1200 x 760 drawing: x, y, width. */
const THREE: Record<CourseCategory, [number, number, number]> = {
  MANAGERIAL: [330, 10, 540],
  CORE: [20, 300, 560],
  FUNCTIONAL: [620, 320, 560],
};
/** with two, side by side and a little larger, one a little higher than the other */
const TWO: [number, number, number][] = [
  [10, 150, 600],
  [600, 210, 600],
];
const H = 760 / 1200;
const isLate = (k: Keep) => k.dueDate !== null && k.dueDate < new Date().toISOString().slice(0, 10);

/**
 * The plan seen from the sky (owner, 2026-12-18): every island at once, each
 * with how far along it is. Pressing one flies down into it; the map of that
 * island then takes over (`WorldMap`).
 */
export function SkyMap({ groups, keeps, onPick }: { groups: CourseCategory[]; keeps: Keep[]; onPick: (g: CourseCategory) => void }) {
  const { t, tt, lang } = useT();
  const place = (g: CourseCategory) => (groups.length === 2 ? TWO[groups.indexOf(g)]! : THREE[g]);
  const [down, setDown] = useState<CourseCategory | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const pickIsland = (g: CourseCategory) => {
    if (down) return;
    if (reducedMotion()) return onPick(g);
    setDown(g);
    timer.current = window.setTimeout(() => onPick(g), 820);
  };
  /** fly down: the picked island grows until it fills the frame, centred */
  const zoom = (g: CourseCategory) => {
    const [x, y, w] = place(g);
    const cx = ((x + w / 2) / 1200) * 100;
    const cy = ((y + (w * H) / 2) / 760) * 100;
    return { transformOrigin: `${cx}% ${cy}%`, transform: `translate(${50 - cx}%, ${50 - cy}%) scale(${(1200 / w) * 0.98})` };
  };

  return (
    <div
      className="relative overflow-hidden pb-2 pt-14 md:flex md:h-(--sky) md:items-center md:pt-10"
      style={{ background: SEA.deep, "--sky": "clamp(480px, calc(100dvh - 260px), 820px)" } as React.CSSProperties}
    >
      {/* the drawing and the buttons over it keep the same shape, so each label stays on its island */}
      <div
        className="relative mx-auto aspect-[1200/760] w-full transition-transform md:w-[min(100%,calc((var(--sky)-48px)*1.5789))] duration-[820ms] ease-[cubic-bezier(.6,0,.3,1)] motion-reduce:transition-none"
        style={down ? zoom(down) : undefined}
      >
        <svg viewBox="0 0 1200 760" aria-hidden className="absolute inset-0 size-full">
          <g stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".7">
            {[[90, 80], [240, 230], [1010, 120], [1120, 300], [560, 300], [120, 720], [1080, 730], [600, 740]].map(([x, y]) => (
              <path key={`${x}-${y}`} d={`M${x} ${y} q8 -7 16 0 q8 7 16 0`} />
            ))}
          </g>
          <Islets spots={[[110, 150, 1.1], [1080, 200, 0.9], [590, 330, 0.7], [1140, 700, 0.8], [40, 700, 0.7]]} />
        </svg>

        {/* each island is one button: the island with every landmark on it, as it is when you are there */}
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
              style={{ left: `${(x / 1200) * 100}%`, top: `${(y / 760) * 100}%`, width: `${(w / 1200) * 100}%`, height: `${((w * H) / 760) * 100}%` }}
            >
              <span className="absolute inset-0 block transition-transform duration-300 ease-out group-hover:-translate-y-1.5">
                <svg viewBox="0 0 1200 760" aria-hidden className="absolute inset-0 size-full overflow-visible">
                  <g transform="translate(600 400) scale(.92) translate(-600 -400)">
                    <IslandArt id={b.id} />
                  </g>
                </svg>
                {spots.length > 1 ? (
                  <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
                    <path d={road(spots.map(([sx, sy]) => [sx, sy + 7]))} fill="none" stroke="#fff" strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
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
              {/* the island's name sits at its shore, out of the way of its landmarks */}
              <span
                className={cn("animate-keep-rise absolute left-1/2 top-[2%] flex items-center gap-2 whitespace-nowrap rounded-2xl bg-white py-1.5 pl-1.5 pr-3 text-left text-ink shadow-[0_8px_20px_rgb(16_24_40/.22)] transition-transform duration-200 max-md:hidden md:group-hover:scale-105", down && "invisible")}
                style={{ animationDelay: `${0.15 + i * 0.1}s` }}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-xl text-white" style={{ background: b.main }}>
                  <Emblem id={b.id} size={18} />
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
              </span>
            </button>
          );
        })}
      </div>

      {/* on a phone the islands are small: the same choices as a list under them */}
      <div className="space-y-2 px-3 pb-2 md:hidden">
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
