"use client";

import { useEffect, useRef } from "react";

/** A little longer than `Drop` takes. */
const HOLD_MS = 500;

/**
 * Nothing the person pressed may move (owner, 2026-12-20). When a row opens, the
 * one open above it folds and would pull it away from under the pointer, and
 * near the end of the page the browser would drag everything down as the page
 * gets shorter. `stay(row)` holds the row where it is while that happens: it
 * scrolls by what went missing above, and lends the list some height below for
 * as long as the page would be too short without it.
 */
export function useStay<T extends HTMLElement>() {
  const root = useRef<T>(null);
  const frame = useRef(0);
  const undo = useRef<() => void>(() => {});
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      undo.current();
    },
    [],
  );

  function stay(row: Element | null) {
    const box = root.current;
    if (!row || !box) return;
    cancelAnimationFrame(frame.current);
    undo.current();
    const top = row.getBoundingClientRect().top;
    const from = performance.now();
    box.style.minHeight = `${box.offsetHeight}px`;
    let mine = true;
    const letGo = () => (mine = false);
    window.addEventListener("wheel", letGo, { passive: true });
    window.addEventListener("touchmove", letGo, { passive: true });

    /** how tall the list must be for the page to reach where it is scrolled to */
    const needed = () => window.scrollY + window.innerHeight - (document.documentElement.scrollHeight - box.offsetHeight);
    let own = 0;
    const settle = () => {
      const h = needed();
      box.style.minHeight = h > own + 1 ? `${Math.ceil(h)}px` : "";
      if (h <= own + 1) window.removeEventListener("scroll", settle);
    };
    const back = () => {
      const off = row.getBoundingClientRect().top - top;
      if (mine && Math.abs(off) >= 0.5) window.scrollBy({ top: off, behavior: "instant" });
    };
    // the last word before a frame is drawn: a height that changed after `hold` ran
    const sizes = new ResizeObserver(back);
    box.querySelectorAll("li").forEach((li) => sizes.observe(li));
    undo.current = () => {
      sizes.disconnect();
      window.removeEventListener("wheel", letGo);
      window.removeEventListener("touchmove", letGo);
      window.removeEventListener("scroll", settle);
      undo.current = () => {};
    };

    let tall = 0;
    let calm = 0;
    const hold = () => {
      back();
      // on a slow computer the opening starts late: not done until nothing grows any more
      const height = box.scrollHeight;
      calm = height === tall ? calm + 1 : 0;
      tall = height;
      const gone = performance.now() - from;
      if (gone < HOLD_MS || (calm < 8 && gone < 2500)) {
        frame.current = requestAnimationFrame(hold);
        return;
      }
      sizes.disconnect();
      // its own height, read before anything is drawn, so the page does not jump
      const y = window.scrollY;
      const lent = box.style.minHeight;
      box.style.minHeight = "";
      own = box.offsetHeight;
      box.style.minHeight = lent;
      if (window.scrollY !== y) window.scrollTo({ top: y, behavior: "instant" });
      settle();
      if (box.style.minHeight) window.addEventListener("scroll", settle, { passive: true });
    };
    frame.current = requestAnimationFrame(hold);
  }

  return { root, stay };
}
