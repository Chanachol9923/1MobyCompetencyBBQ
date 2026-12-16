"use client";

import { useEffect, useState } from "react";
import type { PathStepView } from "@/server/journeys";

/**
 * Stops finished since this browser last showed the way, in order, so they can
 * light up one by one. `id` names the way: a journey, or a stronghold.
 */
export function useFresh(id: string, steps: PathStepView[]) {
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    const key = `1moby-journey:${id}`;
    const done = steps.flatMap((s) => s.stops.filter((n) => n.state === "done").map((n) => n.id));
    try {
      const seen = localStorage.getItem(key);
      if (seen) {
        const had = new Set(seen.split(","));
        // after a long absence only the last few play, so nobody waits for it
        const now = done.filter((s) => !had.has(s)).slice(-8);
        if (now.length) setFresh(now);
      }
      localStorage.setItem(key, done.join(",") || "-");
    } catch {
      // private window: nothing lights up, nothing is lost
    }
  }, [id, steps]);
  return fresh;
}
