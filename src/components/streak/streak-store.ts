"use client";

import { useSyncExternalStore } from "react";
import { dayNumber, type StreakPhase } from "@/lib/streak";

/**
 * What the menu badge shows. The daily check-in fills it; `landed` turns true
 * when the flying flame reaches the menu (or straight away on later pages of
 * the day), and `bump` counts landings so the badge can replay its pop. `seen`
 * is true once Achievements has been opened today: the badge is there to call
 * people to that page, so it goes until tomorrow. `flying` is the way there,
 * when the flame has left the menu and not reached the card yet. `playing` is
 * the day's feeding scene, which other messages wait for.
 */
export type StreakBadge = { days: number; phase: StreakPhase; landed: boolean; bump: number; seen: boolean; flying: boolean; playing: boolean };

let state: StreakBadge = { days: 0, phase: "none", landed: false, bump: 0, seen: true, flying: false, playing: false };
const listeners = new Set<() => void>();

export function setStreakBadge(patch: Partial<StreakBadge>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function landStreakBadge() {
  setStreakBadge({ landed: true, bump: state.bump + 1 });
}

/** the last day Achievements was opened in this browser, per person */
let seenKey: string | null = null;

export function loadSeen(employeeId: string) {
  seenKey = `1moby-streak-seen:${employeeId}`;
  let seen = false;
  try {
    seen = localStorage.getItem(seenKey) === String(dayNumber());
  } catch {
    /* without storage the flame simply shows again */
  }
  setStreakBadge({ seen });
}

/** The flame is in its card on Achievements: nothing more in the menu today. */
export function arriveHome() {
  try {
    if (seenKey) localStorage.setItem(seenKey, String(dayNumber()));
  } catch {
    /* as above */
  }
  setStreakBadge({ seen: true, flying: false });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const SERVER: StreakBadge = { days: 0, phase: "none", landed: false, bump: 0, seen: true, flying: false, playing: false };

export function useStreakBadge(): StreakBadge {
  return useSyncExternalStore(subscribe, () => state, () => SERVER);
}
