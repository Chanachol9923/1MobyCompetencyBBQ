"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowRight, Map as MapIcon } from "lucide-react";
import { Coin } from "@/components/reward/Coin";
import { openPlanChestAction } from "@/app/(app)/idp/actions";
import { ChestArt } from "@/components/learning/journey/ChestArt";
import { travel } from "@/components/layout/TravelVeil";
import { categoryDictKey, pick } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";
import type { Quest } from "@/server/plan-world";
import { BiomeAir, BiomeScene } from "./BiomeScene";
import { BIOMES, Emblem } from "./biomes";
import { KeepArt } from "./KeepArt";
import { StatusFlag } from "./StatusFlag";
import { DEEP } from "./WorldArt";

/** The picture of each island on the map, in `public/idp/`. */
const ISLAND_PICTURE = { forest: "forest", forge: "ice", peaks: "desert" } as const;

const KEY = "1moby-conquest:";

/** Whether this browser has shown the scene of a stronghold already. */
export function conquestSeen(id: string) {
  try {
    return localStorage.getItem(KEY + id) !== null;
  } catch {
    return true;
  }
}
const markSeen = (id: string) => {
  try {
    localStorage.setItem(KEY + id, "1");
  } catch {
    // private window: it may play once more
  }
};

/** Bits of colour let off from behind the prize. Set once, so a render does not deal them again. */
const BITS = Array.from({ length: 46 }, (_, i) => {
  const turn = (i * 137.5 * Math.PI) / 180;
  const far = 190 + ((i * 53) % 320);
  return { x: Math.cos(turn) * far, y: Math.sin(turn) * far * 0.75 - 90, spin: (i * 97) % 720, wait: (i % 9) * 0.035, size: 8 + (i % 4) * 3 };
});

/**
 * A stronghold is taken; and when it was the last one of its land, the whole
 * land is. The guardian sleeps, the flags go up one after another, the great
 * chest is opened right there, and the one main button goes on: to the next
 * stronghold, or to the map, which turns to the next land by itself (owner,
 * 2026-12-17).
 */
export function ConquestScene({ quest: q, onClose, demo }: { quest: Quest; onClose: () => void; /** only to look at: nothing is opened or remembered (god mode) */ demo?: boolean }) {
  const { t, tt, lang } = useT();
  const router = useRouter();
  const { notify } = useUi();
  const box = useRef<HTMLDivElement>(null);
  const [chest, setChest] = useState<"shut" | "busy" | "open">(q.hoard.state === "opened" ? "open" : "shut");
  const biome = BIOMES[q.group];
  const grand = q.landWon;
  const name = pick(lang, q.nameEn, q.nameTh);
  const landName = pick(lang, biome.nameEn, biome.nameTh);
  const here = q.group.toLowerCase();

  useEffect(() => {
    if (!demo) markSeen(q.id);
    const was = document.activeElement as HTMLElement | null;
    box.current?.focus();
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      was?.focus?.();
    };
  }, [onClose, q.id, demo]);

  const openChest = async () => {
    if (chest !== "shut") return;
    setChest("busy");
    if (demo) {
      window.setTimeout(() => setChest("open"), 900);
      return;
    }
    const res = await openPlanChestAction({ key: q.key, courseId: null }).catch(() => null);
    if (!res?.ok) {
      setChest("shut");
      notify(tt("Could not open it. Please try again.", "เปิดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"), "error");
      return;
    }
    setChest("open");
    router.refresh();
  };

  // the great chest opens by itself once everything stands; the button is there if it fails
  const open = useRef(openChest);
  open.current = openChest;
  useEffect(() => {
    if (!q.hoard.points) return;
    const id = window.setTimeout(() => void open.current(), 2900);
    return () => window.clearTimeout(id);
  }, [q.hoard.points]);

  const go = (href: string) => {
    onClose();
    travel(href, biome.id);
  };
  const on = grand
    ? q.nextLand
      ? {
          label: tt(`On to ${BIOMES[q.nextLand].nameEn}`, `ไปต่อที่${BIOMES[q.nextLand].nameTh}`),
          color: BIOMES[q.nextLand],
          href: `/idp?land=${here}&to=${q.nextLand.toLowerCase()}`,
        }
      : null
    : q.nextKeep
      ? {
          label: tt(`Next: ${q.nextKeep.nameEn}`, `จุดต่อไป: ${q.nextKeep.nameTh ?? q.nextKeep.nameEn}`),
          color: biome,
          href: `/idp/${q.nextKeep.key}`,
        }
      : q.nextLand
        ? {
            label: tt(`On to ${BIOMES[q.nextLand].nameEn}`, `ไปต่อที่${BIOMES[q.nextLand].nameTh}`),
            color: BIOMES[q.nextLand],
            href: `/idp?land=${here}&to=${q.nextLand.toLowerCase()}`,
          }
        : null;

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-labelledby="conquest-title"
      tabIndex={-1}
      className="conquest fixed inset-0 z-[90] overflow-y-auto overflow-x-clip text-white outline-none"
      style={{ background: grand ? DEEP.far : biome.deep, "--ray": `${grand ? "#ffd45c" : biome.bright}4d` } as CSSProperties}
    >
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        {/* a land won is the whole island in open sea; one summit is a place on the land */}
        {grand ? (
          <div className="absolute inset-0" style={{ background: `radial-gradient(80% 70% at 50% 40%, ${DEEP.sea}, ${DEEP.far})` }} />
        ) : (
          <>
            <div className="conquest-land absolute inset-0">
              <BiomeScene id={biome.id} />
            </div>
            <div className="absolute inset-0" style={{ background: `radial-gradient(75% 65% at 50% 42%, ${biome.deep}59, ${biome.deep}e0)` }} />
          </>
        )}
        <span className="journey-rays absolute left-1/2 top-[34%] size-[150vmax]" />
        <span className="conquest-wave absolute left-1/2 top-[34%] size-[70vmin] rounded-full border-[10px]" style={{ borderColor: biome.bright }} />
        <span className="conquest-wave absolute left-1/2 top-[34%] size-[70vmin] rounded-full border-[5px] border-white [animation-delay:.16s]" />
        <div className="absolute left-1/2 top-[36%]">
          {BITS.map((b, i) => (
            <i
              key={i}
              className="conquest-bit absolute rounded-[3px]"
              style={
                {
                  width: b.size,
                  height: b.size * (i % 3 ? 1 : 1.8),
                  background: [biome.bright, "#ffd45c", "#ffffff", biome.main][i % 4],
                  "--x": `${b.x}px`,
                  "--y": `${b.y}px`,
                  "--spin": `${b.spin}deg`,
                  animationDelay: `${0.35 + b.wait}s`,
                } as CSSProperties
              }
            />
          ))}
        </div>
        <BiomeAir biome={biome} />
      </div>

      <div className="relative mx-auto flex min-h-full max-w-[860px] flex-col items-center justify-center px-4 py-8 text-center">
        {/* the prize: the building, or the land's own sign when all of it is taken */}
        <div className="relative flex items-end justify-center">
          {grand ? (
            // the whole island, its own picture from the map, rising out of the sea
            // with the completed flag planted on top (owner, 2026-12-20)
            <span className="conquest-isle relative block w-[min(86vw,560px)]">
              <img src={`/idp/${ISLAND_PICTURE[biome.id]}.webp`} alt="" className="block w-full drop-shadow-[0_18px_30px_rgb(0_0_0/.35)]" />
              <StatusFlag kind="cleared" biome={biome} className="conquest-flag absolute left-1/2 top-[6%] w-[22%] -translate-x-[12%]" />
            </span>
          ) : (
            <span className="conquest-prize block w-[210px] sm:w-[250px]">
              <KeepArt biome={biome} shape={q.shape} open={false} flag="cleared" className="keep-cut w-full" />
            </span>
          )}
        </div>

        <p className="conquest-line mt-6 text-sm font-medium text-white/90" style={{ animationDelay: ".75s" }}>
          {grand ? t(categoryDictKey(q.group)) : landName}
        </p>
        <h2 id="conquest-title" className="conquest-line mt-1 text-balance text-[32px] font-bold leading-tight [text-shadow:0_3px_14px_rgb(0_0_0/.45)] sm:text-[46px]" style={{ animationDelay: ".85s" }}>
          {grand ? tt(`${biome.nameEn} is done`, `ผ่าน${biome.nameTh}ครบแล้ว`) : tt(`Summit reached: ${name}`, `ถึงยอด ${name} แล้ว`)}
        </h2>

        {/* only this summit; the rest of the land is not listed here (owner, 2026-12-20: too busy) */}
        {q.hoard.points ? (
          <button
            type="button"
            onClick={() => void openChest()}
            disabled={chest !== "shut"}
            className="conquest-line relative mt-6 flex items-center gap-3 rounded-2xl border-2 border-[#ffd45c] bg-black/45 py-2 pl-3 pr-5 text-left transition-transform active:scale-[.98] disabled:cursor-default"
            style={{ animationDelay: "1.2s" }}
          >
            <ChestArt open={chest === "open"} className={cn("w-[68px]", chest === "shut" && "animate-chest-call", chest === "busy" && "animate-chest-strain")} />
            <span>
              <span className="block text-base font-bold">{chest === "open" ? tt("The great chest is open", "เปิดหีบใหญ่แล้ว") : tt("Open the great chest", "เปิดหีบใหญ่")}</span>
              <span key={chest} className={cn("flex items-center gap-1.5 text-lg font-bold tabular-nums text-[#ffd45c]", chest === "open" && "animate-celebrate")}>
                <Coin size={17} /> +{q.hoard.points}
              </span>
            </span>
          </button>
        ) : null}

        <div className="conquest-line mt-7 flex w-full flex-col items-center justify-center gap-3 sm:flex-row" style={{ animationDelay: "1.4s" }}>
          {on ? (
            <button
              type="button"
              onClick={() => go(on.href)}
              className="inline-flex min-h-[52px] items-center gap-2.5 rounded-2xl border-2 border-white px-6 text-base font-bold shadow-[0_5px_0_rgb(0_0_0/.35)] transition-transform active:translate-y-1"
              style={{ background: `linear-gradient(135deg, ${on.color.main}, ${on.color.edge})` }}
            >
              <Emblem id={on.color.id} size={22} /> {on.label} <ArrowRight size={19} />
            </button>
          ) : (
            <p className="text-base font-bold">{tt("Everything open to you is done. Well walked.", "ผ่านครบทุกที่ที่เปิดให้แล้ว เยี่ยมมาก")}</p>
          )}
          <button type="button" onClick={() => go(`/idp?land=${here}`)} className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl px-5 text-sm font-medium text-white hover:bg-white/15">
            <MapIcon size={17} /> {tt("Back to the map", "กลับไปที่แผนที่")}
          </button>
          <button type="button" onClick={onClose} className="inline-flex min-h-[52px] items-center rounded-2xl px-5 text-sm font-medium text-white hover:bg-white/15">
            {tt("Stay here", "อยู่หน้านี้ต่อ")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
