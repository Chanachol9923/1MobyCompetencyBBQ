"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { StreakFlame, type FlameLook } from "@/components/streak/StreakFlame";
import { ICE_COLORS, SPARK_COLORS, landingBurst, spawnFixed } from "@/components/streak/streak-fx";
import { arriveHome, setStreakBadge, useStreakBadge } from "@/components/streak/streak-store";
import { flameDigits } from "@/components/streak/StreakNavBadge";
import { reducedMotion } from "@/lib/motion";

/** It stirs in the menu, floats across, then lands and settles. */
const WAKE = 520;
const FLOAT = 1700;
const SETTLE = 750;
/** let the page finish arriving before anything moves over it */
const HOLD = 450;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const bezier = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

type Flight = { x: number; y: number; scale: number; days: number; look: FlameLook; width: number };

/**
 * The flame in the menu comes home to the streak card when Achievements is
 * opened. `home` is where it lands; `away` is true until it has, so the card
 * can keep the place empty; `flight` is what to render meanwhile.
 *
 * On the day's first feed the big scene plays instead and flies to the same
 * place by itself (StreakCheckIn), which ends in `arriveHome` too.
 */
export function useHomecoming(home: RefObject<HTMLElement | null>) {
  const { days, phase, landed, seen } = useStreakBadge();
  const [flight, setFlight] = useState<Flight | null>(null);
  const ready = landed && !seen;

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      const to = home.current;
      const from = [...document.querySelectorAll<HTMLElement>("[data-streak-target] [data-flame]")].find(
        (el) => el.getBoundingClientRect().width > 0,
      );
      if (!to || !from || reducedMotion()) return arriveHome();
      const r = from.getBoundingClientRect();
      // its own size, whatever entrance the card is still playing
      const width = to.offsetWidth;
      setFlight({
        x: r.left + r.width / 2,
        y: r.bottom,
        scale: r.width / width,
        days,
        look: phase === "lit" ? "fire" : phase === "frozen" || phase === "thawing" ? "ice" : "ember",
        width,
      });
      // it has left the menu
      setStreakBadge({ flying: true });
    }, HOLD);
    return () => {
      window.clearTimeout(timer);
      // gone to another page half way: it is back in the menu, for next time
      setFlight(null);
      setStreakBadge({ flying: false });
    };
    // the streak itself does not change while the flame is in the menu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, home]);

  const done = useCallback(() => {
    setFlight(null);
    arriveHome();
  }, []);

  return {
    away: !seen,
    flight: flight ? createPortal(<FlyingFlame flight={flight} home={home} onDone={done} />, document.body) : null,
  };
}

/**
 * Drawn at its landing size and scaled down to start with, so it stays sharp.
 * Every frame aims at where the card is now, so scrolling on the way is fine.
 */
function FlyingFlame({ flight, home, onDone }: { flight: Flight; home: RefObject<HTMLElement | null>; onDone: () => void }) {
  const mover = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = mover.current;
    const flame = body.current;
    const target = home.current;
    if (!el || !flame || !target) return onDone();

    // on a phone the card can be below the fold
    const box = target.getBoundingClientRect();
    if (box.top < 70 || box.bottom > window.innerHeight - 90) target.scrollIntoView({ block: "center", behavior: "smooth" });

    const colours = flight.look === "ice" ? ICE_COLORS : SPARK_COLORS;
    const t0 = performance.now();
    let raf = 0;
    let lastEmber = 0;
    let embers = 0;
    let touched = false;

    // everything hangs from the foot of the flame, so it squashes onto its base
    const place = (x: number, y: number, scale: number, turn: number, sx: number, sy: number) => {
      el.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      flame.style.transform = `rotate(${turn}deg) scale(${sx}, ${sy})`;
    };

    const tick = (now: number) => {
      const t = now - t0;
      const r = target.getBoundingClientRect();
      const ex = r.left + r.width / 2;
      const ey = r.bottom;

      if (t < WAKE) {
        // crouch, shiver, then stretch upwards
        const k = t / WAKE;
        const crouch = Math.sin(Math.min(1, k / 0.6) * Math.PI) * 0.26;
        const stretch = k > 0.6 ? ((k - 0.6) / 0.4) ** 2 * 0.2 : 0;
        place(
          flight.x,
          flight.y - stretch * 30,
          flight.scale * (1 + k * 0.12),
          Math.sin(k * Math.PI * 6) * 5 * (1 - k),
          1 + crouch * 0.7 - stretch * 0.5,
          1 - crouch + stretch,
        );
      } else if (t < WAKE + FLOAT) {
        const k = (t - WAKE) / FLOAT;
        const p = easeInOut(k);
        const sy0 = flight.y - 6;
        const top = Math.max(150, Math.min(sy0, ey) - 130);
        const x = bezier(flight.x, flight.x + (ex - flight.x) * 0.2, ex - (ex - flight.x) * 0.08, ex, p);
        const y = bezier(sy0, top, top - 20, ey, p);
        // a little bigger than life at the top of the arc
        const scale = flight.scale * 1.12 + (1 - flight.scale * 1.12) * p + Math.sin(p * Math.PI) * 0.22;
        const air = Math.sin(k * Math.PI);
        // the stretch it took off with eases away instead of snapping back
        const pull = 0.2 * Math.exp(-9 * k);
        place(x, y, scale, Math.sin(k * Math.PI * 3) * 9 * air, 1 - air * 0.05 - pull * 0.5, 1 + air * 0.1 + pull);
        if (number.current) number.current.style.opacity = String(Math.max(0, 1 - Math.max(0, p - 0.7) / 0.25));
        if (now - lastEmber > 34) {
          lastEmber = now;
          const w = flight.width * scale;
          spawnFixed(
            "animate-streak-trail rounded-full",
            {
              left: `${x + (Math.random() - 0.5) * w * 0.5}px`,
              top: `${y - w * (0.15 + Math.random() * 0.35)}px`,
              width: `${Math.max(4, w * 0.13)}px`,
              height: `${Math.max(4, w * 0.13)}px`,
              background: colours[embers++ % colours.length],
              boxShadow: `0 0 10px ${colours[1]}`,
            },
            750,
          );
        }
      } else {
        if (!touched) {
          touched = true;
          if (number.current) number.current.style.opacity = "0";
          landingBurst(ex, ey - r.height * 0.42, colours, 1.9);
        }
        // the weight of the landing, dying away
        const k = Math.min(1, (t - WAKE - FLOAT) / SETTLE);
        const squash = 0.3 * Math.exp(-4 * k) * Math.sin(k * Math.PI * 4) * (1 - k);
        place(ex, ey, 1, 0, 1 + squash * 0.8, 1 - squash);
        if (k >= 1) return onDone();
      }
      raf = requestAnimationFrame(tick);
    };
    place(flight.x, flight.y, flight.scale, 0, 1, 1);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [flight, home, onDone]);

  return (
    <div ref={mover} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[105] size-0">
      <div
        ref={body}
        className="absolute bottom-0 grid origin-bottom"
        style={{ left: -flight.width / 2, width: flight.width } as CSSProperties}
      >
        <StreakFlame look={flight.look} size={flight.width} bare />
        <span
          ref={number}
          className="absolute inset-x-0 top-[74%] -translate-y-1/2 text-center font-black leading-none tabular-nums"
          style={{ fontSize: flameDigits(flight.days, flight.width), color: flight.look === "ice" ? "#0b5c9e" : "#8a2600" }}
        >
          {flight.days}
        </span>
      </div>
    </div>
  );
}
