"use client";

import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

type Drag = { from: number; to: number; dy: number; size: number };

/**
 * Putting a list in order by its handles: with a mouse or a finger the row
 * follows and the others make room; with the keyboard the arrows move it.
 * `itemRef(i)` goes on each row, `handle(i)` on its handle, `style(i)` on the row.
 */
export function useSortable(count: number, gap: number, onMove: (from: number, to: number) => void) {
  const rows = useRef<(HTMLElement | null)[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const start = useRef<{ y: number; scroll: number; mid: number[] } | null>(null);
  const live = useRef<Drag | null>(null);

  const itemRef = useCallback((i: number) => (el: HTMLElement | null) => void (rows.current[i] = el), []);
  const put = (d: Drag | null) => {
    live.current = d;
    setDrag(d);
  };

  const handle = (i: number) => ({
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.button !== 0 || count < 2) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.focus();
      const boxes = rows.current.slice(0, count).map((r) => r!.getBoundingClientRect());
      start.current = { y: e.clientY, scroll: window.scrollY, mid: boxes.map((b) => b.top + b.height / 2) };
      put({ from: i, to: i, dy: 0, size: boxes[i]!.height + gap });
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const s = start.current;
      const d = live.current;
      if (!s || !d) return;
      // near an edge the page comes along
      if (e.clientY < 150) window.scrollBy(0, -10);
      else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 10);
      const dy = e.clientY - s.y + (window.scrollY - s.scroll);
      // a row gives way once the edge coming at it has passed its middle
      const half = (d.size - gap) / 2;
      const at = s.mid[d.from]! + dy;
      let to = d.from;
      while (to + 1 < count && at + half > s.mid[to + 1]!) to++;
      while (to > 0 && at - half < s.mid[to - 1]!) to--;
      put({ ...d, dy, to });
    },
    onPointerUp() {
      const d = live.current;
      start.current = null;
      put(null);
      if (d && d.to !== d.from) onMove(d.from, d.to);
    },
    onPointerCancel() {
      start.current = null;
      put(null);
    },
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : -1;
      if (to < 0 || to >= count) return;
      e.preventDefault();
      onMove(i, to);
      requestAnimationFrame(() => rows.current[to]?.querySelector<HTMLElement>("[data-handle]")?.focus());
    },
  });

  const style = (i: number) => {
    if (!drag) return undefined;
    if (i === drag.from) return { transform: `translateY(${drag.dy}px)`, zIndex: 10, position: "relative" as const };
    const shift = i > drag.from && i <= drag.to ? -drag.size : i < drag.from && i >= drag.to ? drag.size : 0;
    return { transform: `translateY(${shift}px)`, transition: "transform .2s cubic-bezier(.2,.8,.2,1)" };
  };

  return { itemRef, handle, style, dragging: drag?.from ?? null };
}
