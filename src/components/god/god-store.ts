"use client";

import { useSyncExternalStore } from "react";

/** What the god mode switches stand at, in this browser. The server decides who may use them. */
export type GodSettings = {
  on: boolean;
  /** tests open with every right answer picked */
  autoPass: boolean;
  /** the tools beside the menu are out */
  panel: boolean;
  tab: "learn" | "person" | "scenes" | "history";
};

const KEY = "1moby-god";
const OFF: GodSettings = { on: false, autoPass: false, panel: false, tab: "learn" };
let now: GodSettings | null = null;
const listeners = new Set<() => void>();

function read(): GodSettings {
  if (typeof window === "undefined") return OFF;
  if (!now) {
    try {
      now = { ...OFF, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<GodSettings>) };
    } catch {
      now = OFF;
    }
  }
  // switched off means off, whatever was ticked under it
  return now;
}

export const godStore = {
  read: () => {
    const s = read();
    return { ...s, autoPass: s.on && s.autoPass };
  },
  set(change: Partial<GodSettings>) {
    now = { ...read(), ...change };
    try {
      localStorage.setItem(KEY, JSON.stringify(now));
    } catch {
      // holds for this visit
    }
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};

export const useGodSettings = () => useSyncExternalStore(godStore.subscribe, read, () => OFF);

/**
 * Forgets which scenes and lights this browser has shown, so they play again.
 * Going back in time needs it, or the second time round would be silent.
 */
export function forgetSeen() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (/^1moby-(conquest|journey|walk|streak):/.test(key)) localStorage.removeItem(key);
    }
  } catch {
    // nothing was remembered
  }
}
