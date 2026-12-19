"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Expand } from "@/components/ui";

/**
 * What drops down under a row when it is opened. Its fields are only there
 * while it is open or on its way, so a long course does not carry hundreds.
 */
export function Drop({ open, children }: { open: boolean; children: ReactNode }) {
  const [there, setThere] = useState(open);
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (!open) {
      setShown(false);
      const gone = window.setTimeout(() => setThere(false), 280);
      return () => window.clearTimeout(gone);
    }
    setThere(true);
    // drawn closed first, so that there is something to grow from
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setShown(true))));
    return () => cancelAnimationFrame(frame);
  }, [open]);
  return there ? <Expand open={shown}>{children}</Expand> : null;
}
