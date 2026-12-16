"use client";

import { useEffect, useReducer, useRef } from "react";

const STEPS = 100;
/** keys pressed closer together than this are one step */
const TYPING_MS = 800;

/**
 * Undo and redo over everything an editor holds. Steps are found by comparing
 * what is on screen with what was there before, so no field reports to it.
 * `shape` tells typing from doing: adding or moving something is always a step.
 */
export function useDraftHistory<T>(draft: T, restore: (draft: T) => void, shape: (draft: T) => string) {
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const now = useRef(draft);
  const at = useRef(0);
  const [, render] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const before = now.current;
    now.current = draft;
    if (JSON.stringify(before) === JSON.stringify(draft)) return;
    const t = Date.now();
    const typing = t - at.current < TYPING_MS && past.current.length > 0 && shape(before) === shape(draft);
    at.current = t;
    if (!typing) past.current = [...past.current.slice(1 - STEPS), before];
    future.current = [];
    render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const go = (from: typeof past, to: typeof past) => {
    const step = from.current.at(-1);
    if (!step) return;
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, now.current];
    now.current = step;
    at.current = 0;
    restore(step);
    render();
  };

  return {
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    undo: () => go(past, future),
    redo: () => go(future, past),
    /** when the last change was made */
    changedAt: () => at.current,
    /** nothing before this can be returned to */
    clear() {
      past.current = [];
      future.current = [];
      render();
    },
  };
}
