"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Small motion helpers shared by the whole app.
 *
 * The CSS animations in `globals.css` are already collapsed by the global
 * `prefers-reduced-motion` rule; animations started from script (the Web
 * Animations API) are not, so every helper here checks for itself.
 *
 * Frequency decides how much moves: things people do all day (tabs, ratings,
 * table rows, "next") stay quiet; these helpers are for the rare moments that
 * deserve to be felt — a submitted assessment, a passed test, a finished import.
 */

export const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const TONES = {
  success: "0 185 22",
  brand: "0 107 255",
  amber: "250 162 27",
} as const;

/**
 * A confirmed save, made felt: the element swells slightly and a soft ring
 * spreads out from it once. Box-shadow and transform only, so nothing around
 * it moves.
 */
export function pulse(el: Element | null | undefined, tone: keyof typeof TONES = "success") {
  if (!el || reducedMotion() || !("animate" in el)) return;
  const rgb = TONES[tone];
  el.animate(
    [
      { transform: "scale(1)", boxShadow: `0 0 0 0 rgb(${rgb} / .45)` },
      { transform: "scale(1.035)", offset: 0.3 },
      { transform: "scale(1)", boxShadow: `0 0 0 14px rgb(${rgb} / 0)` },
    ],
    { duration: 560, easing: "cubic-bezier(.2,.8,.2,1)" },
  );
}

/**
 * Resistance at an edge. When someone pushes past the first or last item of a
 * feed, the content gives a little and springs back, rather than stopping dead
 * and looking broken. `direction` is where they tried to go: 1 = further
 * down / right, -1 = back up / left.
 */
export function rubberBand(
  el: HTMLElement | null | undefined,
  direction: 1 | -1,
  axis: "x" | "y" = "y",
) {
  if (!el || reducedMotion()) return;
  // one bounce at a time — a held key or a fast wheel would otherwise stack them
  if (el.getAnimations().some((a) => a.id === "rubber-band")) return;
  const dist = -direction * 18;
  const move = axis === "y" ? `translateY(${dist}px)` : `translateX(${dist}px)`;
  const anim = el.animate(
    [{ transform: "none" }, { transform: move, offset: 0.35 }, { transform: "none" }],
    { duration: 360, easing: "cubic-bezier(.2,.8,.2,1)" },
  );
  anim.id = "rubber-band";
}

/**
 * True for one moment after `value` flips from false to true while the same
 * thing (`key`) is on screen — "this just happened", as opposed to "this was
 * already so when the page opened". Celebrations hang off this, so revisiting a
 * finished chapter does not replay the confetti of finishing it.
 */
export function useJustBecame(value: boolean, key?: unknown, ms = 900) {
  const [just, setJust] = useState(false);
  const prev = useRef({ value, key });
  useEffect(() => {
    const before = prev.current;
    prev.current = { value, key };
    if (before.key !== key || !value) {
      setJust(false);
      return;
    }
    if (!before.value) {
      setJust(true);
      const id = window.setTimeout(() => setJust(false), ms);
      return () => window.clearTimeout(id);
    }
  }, [value, key, ms]);
  return just;
}
