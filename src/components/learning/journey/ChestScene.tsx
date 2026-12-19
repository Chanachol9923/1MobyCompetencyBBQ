"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Coin } from "@/components/reward/Coin";
import { landingBurst } from "@/components/streak/streak-fx";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { useCountUp } from "@/lib/useCountUp";
import { cn } from "@/lib/utils";
import { ChestArt } from "./ChestArt";

const GOLD = ["#ffd45c", "#ffb81f", "#fff0a8", "#e8a400"];
const COINS = 14;
/** `Coin` drawn as markup, for the coins made outside React */
const COIN_SVG =
  '<svg viewBox="0 0 24 24" width="100%" height="100%"><circle cx="12" cy="12.8" r="10" fill="#d08a00"/><circle cx="12" cy="11.6" r="10" fill="#ffc933"/><circle cx="12" cy="11.6" r="7" fill="none" stroke="#e8a400" stroke-width="1.6"/><path d="M9.2 8.6h3.6a2.4 2.4 0 0 1 0 4.8H10.4M10.4 8.6v6.6" fill="none" stroke="#b87400" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.4 8.4a6.4 6.4 0 0 1 3-2.6" fill="none" stroke="#fff6c7" stroke-width="1.4" stroke-linecap="round"/></svg>';
/** long enough for the drop and one strain, however fast the server answers */
const LEAST = 1250;

/** Throws coins up out of the chest; they fall, or fly to `home` when it is in sight. */
function fountain(x: number, y: number, home: DOMRect | null, onLand: () => void) {
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  for (let i = 0; i < COINS; i++) {
    const el = document.createElement("span");
    const size = rnd(20, 32);
    el.className = "pointer-events-none fixed left-0 top-0 z-[130] rounded-full";
    // the same coin as the points beside it (reward/Coin.tsx), so they read as money
    el.innerHTML = COIN_SVG;
    Object.assign(el.style, {
      width: `${size}px`,
      height: `${size}px`,
      boxShadow: "0 0 12px rgb(255 201 51 / .7)",
    });
    document.body.appendChild(el);
    const side = rnd(-1, 1);
    const top = { x: x + side * 190, y: y - rnd(150, 300) };
    const end = home ? { x: home.left + home.width / 2, y: home.top + home.height / 2 } : { x: x + side * 320, y: window.innerHeight + 60 };
    const at = (p: { x: number; y: number }, s: number) => `translate(${p.x - size / 2}px, ${p.y - size / 2}px) scale(${s})`;
    const run = el.animate(
      [
        { transform: at({ x, y }, 0.3), easing: "cubic-bezier(.15,.7,.4,1)" },
        { transform: at(top, 1), offset: 0.38, easing: "cubic-bezier(.6,0,.7,.9)" },
        { transform: at(end, home ? 0.55 : 1) },
      ],
      { duration: rnd(1150, 1500), delay: i * 45, fill: "both" },
    );
    const stop = () => {
      el.remove();
      if (i === COINS - 1) onLand();
    };
    run.onfinish = stop;
    run.oncancel = stop;
  }
}

/**
 * Opening a chest. It drops in and strains while the server is asked; then the
 * lid flies up, the light comes out, and the coins go to the person's count.
 */
export function ChestScene({
  open,
  home,
  onClose,
}: {
  /** asks the server; resolves with the points, or null when it was refused */
  open: () => Promise<number | null>;
  /** where the coins fly to */
  home: () => Element | null;
  onClose: () => void;
}) {
  const { tt } = useT();
  const [points, setPoints] = useState<number | null>(null);
  const [landed, setLanded] = useState(false);
  const chest = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    // once, also when React mounts it twice in development
    if (asked.current) return;
    asked.current = true;
    const quick = reducedMotion();
    void Promise.all([open().catch(() => null), new Promise((r) => setTimeout(r, quick ? 0 : LEAST))]).then(([got]) => {
      if (got === null) return close.current();
      setPoints(got);
      const b = chest.current?.getBoundingClientRect();
      if (quick || !b) return setLanded(true);
      const x = b.left + b.width / 2;
      const y = b.top + b.height * 0.45;
      landingBurst(x, y, GOLD, 2.4);
      const to = home()?.getBoundingClientRect() ?? null;
      const inSight = to && to.width > 0 && to.top > 0 && to.bottom < window.innerHeight;
      fountain(x, y, inSight ? to : null, () => setLanded(true));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const opened = points !== null;
  useEffect(() => {
    if (!opened) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        close.current();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [opened]);

  // nothing needs pressing: it goes on by itself after a look at the points
  useEffect(() => {
    if (!landed) return;
    const id = window.setTimeout(() => close.current(), 2400);
    return () => window.clearTimeout(id);
  }, [landed]);

  const n = useCountUp(points ?? 0, 900);
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tt("Opening the chest", "กำลังเปิดหีบ")}
      onClick={opened ? onClose : undefined}
      className="animate-backdrop fixed inset-0 z-[120] grid place-items-center overflow-hidden bg-[radial-gradient(circle_at_50%_45%,rgb(7_21_47/.72),rgb(7_21_47/.5))] backdrop-blur-[3px]"
    >
      <div className="relative grid place-items-center">
        {opened ? (
          <span aria-hidden className="animate-chest-beam absolute left-1/2 top-[110px] -translate-x-1/2 -translate-y-1/2">
            <span className="journey-rays absolute left-1/2 top-1/2 block size-[760px] [--ray:rgba(255,210,90,.5)]" />
            <span className="absolute left-1/2 top-1/2 block size-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,231,150,.75),transparent_65%)]" />
          </span>
        ) : null}
        <div className="animate-chest-drop relative">
          <div ref={chest} className={cn("w-[230px]", !opened && "[animation-delay:.75s] animate-chest-strain")}>
            <ChestArt open={opened} className="w-full overflow-visible drop-shadow-[0_22px_26px_rgb(0_0_0/.45)]" />
          </div>
        </div>
        <div className="relative mt-7 h-[130px] text-center text-white" aria-live="polite">
          {opened ? (
            <div className="animate-celebrate">
              <p className="flex items-center justify-center gap-2 text-5xl font-bold tabular-nums">
                <Coin size={38} /> +{n}
              </p>
              <p className="mt-2 text-sm text-white">{tt("points from this chest", "คะแนนจากหีบนี้")}</p>
              <button
                type="button"
                autoFocus
                onClick={onClose}
                className={cn(
                  "mt-4 min-h-11 rounded-xl bg-[#ffb81f] px-7 text-sm font-bold text-[#4a2c00] shadow-[0_4px_0_#c98500] transition active:translate-y-0.5",
                  !landed && "opacity-0",
                )}
              >
                {tt("Carry on", "ไปต่อ")}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
