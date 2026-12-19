"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Expand } from "@/components/ui";
import { cn } from "@/lib/utils";

/**
 * What drops down under a row when it is opened. Its fields are only there
 * while it is open or on its way, so a long course does not carry hundreds.
 * Once open it cuts nothing off: the offer to translate hangs below its field.
 */
export function Drop({ open, children }: { open: boolean; children: ReactNode }) {
  const [there, setThere] = useState(open);
  const [shown, setShown] = useState(open);
  const [still, setStill] = useState(open);
  useEffect(() => {
    if (!open) {
      setStill(false);
      setShown(false);
      const gone = window.setTimeout(() => setThere(false), 400);
      return () => window.clearTimeout(gone);
    }
    setThere(true);
    // drawn closed first, so that there is something to grow from
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setShown(true))));
    const rest = window.setTimeout(() => setStill(true), 320);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(rest);
    };
  }, [open]);
  return there ? <Expand open={shown} className={cn(open && still && "[&>div]:overflow-visible")}>{children}</Expand> : null;
}
