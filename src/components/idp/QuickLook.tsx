"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Check, Footprints, Lock, Users } from "lucide-react";
import { Coin } from "@/components/reward/Coin";
import { categoryDictKey, coverClass, coverPicture, pick } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { BIOMES, Emblem } from "./biomes";
import { guardianLine, Learned } from "./GuardianTalk";
import { Moby } from "@/components/learning/Moby";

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
export function QuickLook({ keep: k, box, says }: { keep: Keep; box: DOMRect; says: string }) {
  const { t, tt, lang } = useT();
  const card = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number; right: boolean } | null>(null);
  const biome = BIOMES[k.group];
  const why = guardianLine(k, tt);
  /** finished here before, and not on the way that is shown already */
  const earlier = k.learned.filter((l) => !k.courses.some((c) => c.id === l.id));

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
          <p className="truncate text-xs text-white/90">
            {t(categoryDictKey(k.group))} · {says}
          </p>
        </div>
        {k.total ? <span className="shrink-0 text-lg font-bold tabular-nums">{k.percent}%</span> : null}
      </div>

      {why ? (
        <div className="px-4 py-3">
          {k.learned.length ? (
            <>
              <p className="mb-2.5 text-xs font-bold" style={{ color: biome.main }}>
                {tt("What you have learned here", "เรียนจบแล้วในสมรรถนะนี้")}
              </p>
              <Learned courses={k.learned} biome={biome} />
            </>
          ) : null}
          <div className={cn("flex items-end gap-2", k.learned.length && "mt-3 border-t border-line pt-3")}>
            <Moby land={biome.id} mood="talk" className="w-[64px] shrink-0" />
            <div className="relative min-w-0 flex-1 rounded-xl px-3 py-2 text-[13px] leading-relaxed" style={{ background: biome.wash }}>
              <i aria-hidden className="absolute -left-1 bottom-4 size-2.5 rotate-45" style={{ background: biome.wash }} />
              <b className="block text-xs" style={{ color: biome.main }}>
                {pick(lang, biome.guardianEn, biome.guardianTh)}
              </b>
              {why}
            </div>
          </div>
        </div>
      ) : (
        <>
          {k.state === "cleared" ? (
            <p className="px-4 pt-3 text-xs font-bold" style={{ color: biome.main }}>
              {tt("What you have learned here", "เรียนจบแล้วในสมรรถนะนี้")}
            </p>
          ) : null}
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
          {earlier.length ? (
            <div className="border-t border-line px-4 py-3">
              <p className="mb-2 text-xs font-bold" style={{ color: biome.main }}>
                {tt("Finished before", "เรียนจบไปก่อนหน้านี้")}
              </p>
              <Learned courses={earlier} biome={biome} most={2} />
            </div>
          ) : null}
          <div className="flex items-center gap-x-3 whitespace-nowrap border-t border-line bg-surface/70 px-4 py-2.5 text-xs text-muted">
            {due ? (
              <span className="flex items-center gap-1.5">
                <CalendarDays size={13} /> {tt(`Due ${due}`, `ครบกำหนด ${due}`)}
              </span>
            ) : null}
            {k.ahead ? (
              <span className="flex items-center gap-1.5 tabular-nums">
                <Coin size={13} /> {tt(`${k.ahead} points`, `${k.ahead} คะแนน`)}
              </span>
            ) : null}
            <span className="ml-auto flex items-center gap-1.5 font-bold" style={{ color: biome.main }}>
              <Footprints size={13} /> {k.state === "cleared" ? tt("Click to visit", "คลิกเพื่อเข้าชม") : tt("Click to go in", "คลิกเพื่อเข้าไป")}
            </span>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}
