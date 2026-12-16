"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Clock, Hourglass, Lock } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { ChestArt } from "@/components/learning/journey/ChestArt";
import { categoryDictKey, pick, type CourseCategory } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { BIOMES, Emblem } from "./biomes";
import { BiomeAir, BiomeScene } from "./BiomeScene";
import { KeepArt } from "./KeepArt";
import { FLAG_KINDS, flagLabel, flagOf, StatusFlag } from "./StatusFlag";
import { QuickLook, useQuickLook } from "./QuickLook";

export const keepHref = (key: string) => `/idp/${key}`;

/** Where the strongholds stand on a wide screen, in percent, climbing from the front to the mountains. */
const WIDE: Record<number, [number, number][]> = {
  1: [[50, 56]],
  2: [[30, 70], [68, 44]],
  3: [[20, 72], [52, 56], [80, 38]],
  4: [[15, 73], [39, 47], [62, 72], [85, 40]],
  5: [[12, 73], [31, 43], [51, 74], [69, 42], [89, 66]],
  6: [[11, 74], [27, 42], [44, 74], [59, 40], [75, 73], [89, 40]],
};
const wide = (n: number): [number, number][] =>
  WIDE[n] ?? Array.from({ length: n }, (_, i) => [8 + (84 / Math.max(1, n - 1)) * i, i % 2 ? 41 : 74]);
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

/**
 * The plan as a world. Each competency group is a land with its own sky, and
 * each competency a stronghold in it: going in leads along its courses.
 *
 * Nothing is hidden: a competency waiting for its review stands in the mist,
 * one with no course yet is locked, one at the expected level already flies
 * the person's flag, and pressing any of them says why.
 */
export function WorldMap({
  keeps,
  groups,
  land,
  onLand,
}: {
  keeps: Keep[];
  groups: CourseCategory[];
  land: CourseCategory;
  onLand: (land: CourseCategory) => void;
}) {
  const { t, tt, lang } = useT();
  const router = useRouter();
  const [last, setLast] = useState<CourseCategory | null>(null);
  const [from, setFrom] = useState("50%");
  const [told, setTold] = useState<Keep | null>(null);
  const [dive, setDive] = useState<string | null>(null);
  const look = useQuickLook();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const biome = BIOMES[land];
  const here = keeps.filter((k) => k.group === land);
  const flying = new Set(keeps.map((k) => flagOf(k, isLate(k))));
  const most = Math.max(...groups.map((g) => keeps.filter((k) => k.group === g).length), 1);
  const name = (k: Keep) => pick(lang, k.nameEn, k.nameTh);
  /** the one to take on first: what is due soonest */
  const next = here
    .filter((k) => k.state === "ready" || k.state === "battle")
    .sort((a, b) => Number(b.chestWaiting) - Number(a.chestWaiting) || (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"))[0];

  const go = (g: CourseCategory, e: MouseEvent<HTMLButtonElement>) => {
    if (g === land) return;
    const box = e.currentTarget.parentElement!.getBoundingClientRect();
    const mine = e.currentTarget.getBoundingClientRect();
    setFrom(`${Math.round(((mine.left + mine.width / 2 - box.left) / box.width) * 100)}%`);
    setLast(land);
    onLand(g);
  };

  const enter = (e: MouseEvent<HTMLAnchorElement>, k: Keep, x: number, y: number) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || reducedMotion()) return;
    e.preventDefault();
    if (dive) return;
    look.close();
    setDive(`${x}% ${y}%`);
    timer.current = window.setTimeout(() => {
      router.push(keepHref(k.key));
      // still here after a while (no connection): come back out
      timer.current = window.setTimeout(() => setDive(null), 4000);
    }, 480);
  };

  const places = wide(here.length);
  const placesTall = tall(here.length);

  return (
    <section
      aria-label={tt("Your world", "โลกของคุณ")}
      className="relative isolate overflow-hidden rounded-[28px] text-white shadow-[0_18px_44px_rgb(16_24_40/.2)]"
      style={{ background: biome.deep }}
    >
      {/* the land being left lies under the one that opens over it */}
      {last && last !== land ? (
        <div key={`was-${last}`} className="absolute inset-0 -z-10">
          <BiomeScene id={BIOMES[last].id} className="biome-behind" />
        </div>
      ) : null}
      <div
        key={land}
        className={cn("absolute inset-0 -z-10", last && "animate-biome-reveal")}
        style={{ "--from-x": from } as CSSProperties}
        onAnimationEnd={(e) => (e.target === e.currentTarget ? setLast(null) : undefined)}
      >
        {/* a little out of focus, so the strongholds are what the eye lands on */}
        <BiomeScene id={biome.id} className="biome-behind" />
        <div className="absolute inset-0" style={{ background: `radial-gradient(120% 90% at 50% 45%, transparent 45%, ${biome.deep}a6)` }} />
        <BiomeAir biome={biome} />
      </div>

      {/* ------------------------------------------------- the three lands */}
      <div role="tablist" aria-label={tt("Lands", "ดินแดน")} className="relative z-20 grid gap-2 p-3 sm:gap-3 sm:p-4" style={{ gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))` }}>
        {groups.map((g) => {
          const b = BIOMES[g];
          const all = keeps.filter((k) => k.group === g);
          const won = all.filter((k) => k.state === "cleared" || k.state === "held").length;
          const on = g === land;
          return (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={(e) => go(g, e)}
              className={cn(
                "relative flex min-h-[60px] items-center gap-3 overflow-hidden rounded-2xl border-2 px-3 py-2 text-left transition-[transform,border-color,box-shadow] duration-200 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:px-1 max-sm:text-center",
                on ? "border-white shadow-[0_8px_22px_rgb(0_0_0/.35)]" : "border-white/25 hover:-translate-y-0.5 hover:border-white/70",
              )}
              style={{ background: `linear-gradient(135deg, ${b.main}, ${b.edge})` }}
            >
              <Emblem id={b.id} size={30} className={cn("shrink-0 max-sm:size-6", on ? "text-white" : "text-white/80")} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-bold leading-tight max-sm:text-[13px]">{t(categoryDictKey(g))}</span>
                <span className="block truncate text-xs text-white/85 max-sm:hidden">{pick(lang, b.nameEn, b.nameTh)}</span>
              </span>
              <span className="shrink-0 rounded-full bg-black/25 px-2.5 py-1 text-xs font-bold tabular-nums max-sm:py-0.5 max-sm:text-[11px]">
                <span className="sr-only">{tt("taken", "ยึดได้แล้ว")} </span>
                {won}/{all.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* ----------------------------------------------------- the strongholds */}
      <div
        key={`map-${land}`}
        className={cn("world-map relative", dive && "map-dive pointer-events-none")}
        style={{ "--tall": `${most * ROW + 40}px`, transformOrigin: dive ?? undefined } as CSSProperties}
      >
        {[placesTall, places].map((set, i) =>
          here.length > 1 ? (
            <svg
              key={i}
              aria-hidden
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className={cn("absolute inset-0 h-full w-full", i ? "max-md:hidden" : "md:hidden")}
            >
              <path d={road(set.map(([x, y]) => [x, y + (i ? 7 : 4)]))} fill="none" stroke="rgb(0 0 0 / .28)" strokeWidth="15" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={road(set.map(([x, y]) => [x, y + (i ? 7 : 4)]))} fill="none" stroke="#fff3cf" strokeWidth="6" strokeDasharray="1 17" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
          ) : null,
        )}
        {here.map((k, i) => {
          const [x, y] = places[i]!;
          const [mx, my] = placesTall[i]!;
          const can = inside(k);
          const won = k.state === "cleared" || k.state === "held";
          const late = isLate(k);
          const says = stateText(k, late, tt);
          const face = (
            <>
              {k === next ? (
                <span
                  aria-hidden
                  className={cn(
                    "animate-hop pointer-events-none absolute left-1/2 z-10 whitespace-nowrap rounded-xl bg-white px-3.5 py-1.5 text-sm font-bold shadow-[0_6px_16px_rgb(0_0_0/.3)]",
                    // over the flag, which flies lower on a dungeon
                    ["-top-[52px]", "-top-[66px]", "-top-[28px]"][i % 3],
                  )}
                  style={{ color: biome.main }}
                >
                  {k.chestWaiting ? tt("Open the chest", "เปิดหีบ") : k.state === "battle" ? tt("Fight on", "ลุยต่อ") : tt("Go in", "บุกเลย")}
                  <i className="absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 bg-white" />
                </span>
              ) : null}
              {/* light falling on it, and the ground it stands on */}
              <span
                aria-hidden
                className={cn("keep-halo", k === next && "keep-halo-next")}
                style={{ "--halo": won ? "#ffd75e" : can ? biome.bright : "#ffffff55" } as CSSProperties}
              />
              <span
                className={cn(
                  "relative block transition-transform duration-300 ease-out group-hover:-translate-y-2 group-hover:scale-[1.07] group-active:scale-95",
                  k === next && "keep-alive",
                )}
              >
                <KeepArt
                  biome={biome}
                  shape={i}
                  open={can}
                  flag={flagOf(k, late)}
                  className={cn("keep-cut mx-auto w-[172px] md:w-[218px]", k.state === "sealed" && "keep-cut-grey", k.state === "fog" && "keep-cut-mist")}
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
                className="relative mx-auto -mt-4 block w-[168px] rounded-xl border-2 px-3 py-1.5 text-center shadow-[0_8px_18px_rgb(0_0_0/.35)] md:w-[190px]"
                style={{ background: won ? "#3a2c05" : biome.deep, borderColor: won ? "#ffd75e" : can ? biome.bright : "#ffffff55" }}
              >
                <span className="line-clamp-2 text-[13px] font-bold leading-snug md:text-sm">{name(k)}</span>
                {can && !won ? (
                  <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-white/20">
                    <i className="block h-full rounded-full" style={{ width: `${Math.max(k.percent, k.done ? 4 : 0)}%`, background: biome.bright }} />
                  </span>
                ) : null}
                <span className={cn("mt-1 flex items-center justify-center gap-1 text-xs", won ? "font-bold text-[#ffd75e]" : late ? "font-bold text-[#ffb09a]" : "text-white/85")}>
                  {won ? <Check size={13} strokeWidth={3} /> : k.state === "fog" ? <Hourglass size={12} /> : late ? <Clock size={12} /> : null}
                  {says}
                </span>
              </span>
            </>
          );
          const shared = {
            ...look.on(k),
            className:
              "world-keep animate-keep-rise group absolute block w-[172px] rounded-2xl text-left outline-offset-4 focus-visible:outline-3 focus-visible:outline-white md:w-[218px]",
            style: {
              "--x": `${x}%`,
              "--y": `${y}%`,
              "--mx": `${mx}%`,
              "--my": `${my}%`,
              animationDelay: `${(last ? 0.34 : 0.1) + i * 0.08}s`,
            } as CSSProperties,
          };
          return can ? (
            <Link key={k.key} href={keepHref(k.key)} onClick={(e) => enter(e, k, window.innerWidth < 768 ? mx : x, window.innerWidth < 768 ? my : y)} {...shared}>
              {face}
            </Link>
          ) : (
            <button key={k.key} type="button" onClick={() => {
                look.close();
                setTold(k);
              }} {...shared}>
              {face}
            </button>
          );
        })}
      </div>

      {/* what the flags mean: the ones flying somewhere in this world */}
      <ul className="relative z-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 bg-black/35 px-4 py-2.5 text-xs">
        {FLAG_KINDS.filter((f) => flying.has(f)).map((f) => (
          <li key={f} className="flex items-center gap-1.5">
            <StatusFlag kind={f} biome={biome} className="h-6 w-5" />
            {tt(...flagLabel(f))}
          </li>
        ))}
      </ul>

      {look.at ? (
        <QuickLook
          keep={look.at.keep}
          box={look.at.box}
          says={stateText(look.at.keep, isLate(look.at.keep), tt)}
          why={inside(look.at.keep) ? null : whyText(look.at.keep, tt)}
        />
      ) : null}

      <Modal
        open={told !== null}
        onClose={() => setTold(null)}
        width="max-w-md"
        title={told ? name(told) : ""}
        subtitle={told ? `${t(categoryDictKey(told.group))} · ${pick(lang, BIOMES[told.group].nameEn, BIOMES[told.group].nameTh)}` : undefined}
        footer={<Button onClick={() => setTold(null)}>{t("action.close")}</Button>}
      >
        {told ? <p className="text-sm leading-relaxed text-ink">{whyText(told, tt)}</p> : null}
      </Modal>
    </section>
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
      return tt("Conquered", "พิชิตแล้ว");
    default: {
      if (late) return tt("Past its due date", "เลยกำหนดแล้ว");
      const left = k.total - k.done;
      return k.state === "ready" ? tt(`${left} stops inside`, `มี ${left} ด่าน`) : tt(`${left} stops left`, `เหลืออีก ${left} ด่าน`);
    }
  }
}

function whyText(k: Keep, tt: (en: string, th: string) => string) {
  const at = `${k.manager}/${k.expected}`;
  if (k.state === "fog") {
    return tt(
      "Your supervisor has not scored this competency yet. Once they have, the mist lifts and you will see whether there is something to conquer here.",
      "หัวหน้ายังไม่ได้ประเมินด้านนี้ เมื่อประเมินแล้วหมอกจะจาง และคุณจะเห็นว่ามีอะไรให้พิชิตหรือไม่",
    );
  }
  if (k.state === "held") {
    return tt(
      `You are at the level your role expects (${at}), so this place is already yours. Nothing to do here for now.`,
      `คุณอยู่ในระดับที่ตำแหน่งคาดหวังแล้ว (${at}) ที่นี่จึงเป็นของคุณอยู่แล้ว ตอนนี้ไม่มีอะไรต้องทำ`,
    );
  }
  return tt(
    `There is a gap here (${at}), but no course for it yet. The gate opens by itself when one is added. You can also ask your supervisor for another way to practise.`,
    `ด้านนี้ยังต่ำกว่าที่คาดหวัง (${at}) แต่ยังไม่มีคอร์สรองรับ เมื่อมีคอร์สแล้วประตูจะเปิดเอง ระหว่างนี้ปรึกษาหัวหน้าเรื่องการฝึกแบบอื่นได้`,
  );
}

const Mist = () => (
  <svg viewBox="0 0 200 180" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
    {[[40, 120, 34], [78, 104, 40], [124, 110, 42], [164, 124, 32], [100, 142, 44], [58, 146, 32], [146, 150, 34]].map(([x, y, r]) => (
      <circle key={`${x}`} cx={x} cy={y} r={r} fill="#eef2f6" opacity=".72" />
    ))}
  </svg>
);
