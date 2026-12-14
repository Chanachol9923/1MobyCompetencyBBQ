"use client";

import { useSyncExternalStore } from "react";
import type { StreakPhase } from "@/lib/streak";

/**
 * What the menu badge shows. The daily check-in fills it; `landed` turns true
 * when the flying flame reaches the menu (or straight away on later pages of
 * the day), and `bump` counts landings so the badge can replay its pop.
 */
export type StreakBadge = { days: number; phase: StreakPhase; landed: boolean; bump: number };

let state: StreakBadge = { days: 0, phase: "none", landed: false, bump: 0 };
const listeners = new Set<() => void>();

export function setStreakBadge(patch: Partial<StreakBadge>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function landStreakBadge() {
  setStreakBadge({ landed: true, bump: state.bump + 1 });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const SERVER: StreakBadge = { days: 0, phase: "none", landed: false, bump: 0 };

export function useStreakBadge(): StreakBadge {
  return useSyncExternalStore(subscribe, () => state, () => SERVER);
}
