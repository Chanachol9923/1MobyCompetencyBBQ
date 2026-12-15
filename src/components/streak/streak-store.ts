"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the day's feeding scene is on screen. The streak card keeps its
 * flame's place in grey until the scene's flame lands there, and the
 * notification cards wait for the scene to end.
 */
let playing = false;
const listeners = new Set<() => void>();

export function setStreakPlaying(next: boolean) {
  if (playing === next) return;
  playing = next;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useStreakPlaying(): boolean {
  return useSyncExternalStore(subscribe, () => playing, () => false);
}
