"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Check, Gem, Lock, Swords, Users } from "lucide-react";
import { coverClass, coverPicture, pick } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { BIOMES, Emblem } from "./biomes";

const WIDTH = 330;
const GAP = 14;
/** long enough that crossing the map does not flash cards */
const WAIT_MS = 140;

/**
 * Which stronghold is being looked at: the one under a mouse, or the one the
 * keyboard is on. A finger has no hover, so on a phone a tap simply goes in.
 */
export function useQuickLook() {
  const [at, setAt] = useState<{ keep: Keep; box: DOMRect } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const close = useCallback(() => {
    window.clearTimeout(timer.current);
    setAt(null);
  }, []);

  useEffect(() => {
    if (!at) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("scroll", close, { passive: true, capture: true });
    window.addEventListener("resize", close);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [at, close]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const open = (keep: Keep, el: HTMLElement, wait: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAt({ keep, box: el.getBoundingClientRect() }), wait);
  };
  const on = (keep: Keep) => ({
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      // from one to the next the card moves over at once
      if (e.pointerType === "mouse") open(keep, e.currentTarget, at ? 40 : WAIT_MS);
    },
    onPointerLeave: close,
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      if (e.currentTarget.matches(":focus-visible")) open(keep, e.currentTarget, 0);
    },
    onBlur: close,
  });
  return { at, on, close };
}

/**
 * What is inside a stronghold, without going in: its courses in the order they
 * are walked, how far each one is, when it is due and what there is to win. It
 * only tells; it never takes the mouse, so nothing under it is blocked.
 */
export function QuickLook({ keep: k, box, says, why }: { keep: Keep; box: DOMRect; says: string; why: string | null }) {
  const { tt, lang } = useT();
  const card = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number; right: boolean } | null>(null);
  const biome = BIOMES[k.group];

  useLayoutEffect(() => {
    const h = card.current!.offsetHeight;
    const right = box.right + GAP + WIDTH < window.innerWidth - 8;
    const left = right ? box.right + GAP : Math.max(8, box.left - GAP - WIDTH);
    const top = Math.min(Math.max(72, box.top + box.height / 2 - h / 2), window.innerHeight - h - 12);
    setPlace({ left, top, right });
  }, [box, k]);

  const due = k.dueDate
    ? new Date(`${k.dueDate}T00:00:00`).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short" })
    : null;

  return createPortal(
    <div
      ref={card}
      role="tooltip"
      className={cn("pointer-events-none fixed z-50 overflow-hidden rounded-2xl bg-white text-ink shadow-[0_18px_50px_rgb(0_0_0/.38)]", place && "animate-quick-look")}
      style={{
        width: WIDTH,
        left: place?.left ?? 0,
        top: place?.top ?? 0,
        visibility: place ? undefined : "hidden",
        transformOrigin: place?.right === false ? "right center" : "left center",
      }}
    >
      <div className="flex items-center gap-3 px-4 py-3 text-white" style={{ background: `linear-gradient(135deg, ${biome.main}, ${biome.edge})` }}>
        <Emblem id={biome.id} size={26} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold leading-snug">{pick(lang, k.nameEn, k.nameTh)}</p>
          <p className="text-xs text-white/90">{says}</p>
        </div>
        {k.total ? <span className="shrink-0 text-lg font-bold tabular-nums">{k.percent}%</span> : null}
      </div>

      {why ? (
        <p className="px-4 py-3 text-sm leading-relaxed text-muted">{why}</p>
      ) : (
        <>
          <ol className="space-y-2.5 px-4 py-3">
            {k.courses.slice(0, 5).map((c, i) => {
              const done = c.done === c.total;
              return (
                <li key={c.id} className="flex items-center gap-3">
                  <span
                    className={cn("relative aspect-video w-16 shrink-0 rounded-lg bg-gradient-to-br", coverClass(c.cover))}
                    style={coverPicture(c.cover)}
                  >
                    <i
                      className="absolute -left-1.5 -top-1.5 grid size-5 place-items-center rounded-full border-2 border-white text-[10px] font-bold not-italic text-white"
                      style={{ background: done ? "#00a815" : c.locked ? "#8b95a1" : biome.main }}
                    >
                      {done ? <Check size={11} strokeWidth={4} /> : c.locked ? <Lock size={9} strokeWidth={3} /> : i + 1}
                    </i>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-medium leading-snug">{pick(lang, c.titleEn, c.titleTh)}</span>
                    <span className="mt-1 flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                        <i className="block h-full rounded-full" style={{ width: `${(c.done / c.total) * 100}%`, background: done ? "#00a815" : biome.main }} />
                      </span>
                      <span className="text-[11px] tabular-nums text-muted">
                        {c.done}/{c.total}
                      </span>
                    </span>
                  </span>
                </li>
              );
            })}
            {k.courses.length > 5 ? (
              <li className="text-xs text-muted">{tt(`and ${k.courses.length - 5} more courses`, `และอีก ${k.courses.length - 5} คอร์ส`)}</li>
            ) : null}
            {k.tasks ? (
              <li className="flex items-center gap-2 text-sm">
                <Users size={15} className="shrink-0 text-muted" />
                {tt(`${k.tasks} set by your supervisor`, `งานจากหัวหน้า ${k.tasks} รายการ`)}
              </li>
            ) : null}
          </ol>
          <div className="flex items-center gap-x-3 whitespace-nowrap border-t border-line bg-surface/70 px-4 py-2.5 text-xs text-muted">
            {due ? (
              <span className="flex items-center gap-1.5">
                <CalendarDays size={13} /> {tt(`Due ${due}`, `ครบกำหนด ${due}`)}
              </span>
            ) : null}
            {k.ahead ? (
              <span className="flex items-center gap-1.5 tabular-nums">
                <Gem size={13} /> {tt(`${k.ahead} points`, `${k.ahead} คะแนน`)}
              </span>
            ) : null}
            <span className="ml-auto flex items-center gap-1.5 font-bold" style={{ color: biome.main }}>
              <Swords size={13} /> {k.state === "cleared" ? tt("Click to visit", "คลิกเพื่อเข้าชม") : tt("Click to go in", "คลิกเพื่อบุก")}
            </span>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}
