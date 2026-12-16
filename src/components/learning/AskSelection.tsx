"use client";

import { useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n";

/**
 * Select some words of a document and a small button offers to ask the
 * assistant about them. It stands above the selection and goes with it.
 */
export function AskSelection({
  within,
  onAsk,
}: {
  within: RefObject<HTMLElement | null>;
  onAsk: (text: string) => void;
}) {
  const { tt } = useT();
  const [at, setAt] = useState<{ x: number; y: number; text: string } | null>(null);

  useEffect(() => {
    let timer = 0;
    const read = () => {
      const sel = window.getSelection();
      const box = within.current;
      const text = (sel?.toString() ?? "").replaceAll(String.fromCharCode(0), "").replace(/\s+/g, " ").trim();
      if (!sel || sel.isCollapsed || !box || text.length < 3 || !box.contains(sel.anchorNode) || !box.contains(sel.focusNode)) {
        setAt(null);
        return;
      }
      const r = sel.getRangeAt(0).getBoundingClientRect();
      const b = box.getBoundingClientRect();
      // scrolled out of the reader
      if (r.bottom < b.top || r.top > b.bottom) {
        setAt(null);
        return;
      }
      setAt({
        x: Math.min(Math.max(r.left + r.width / 2, 90), window.innerWidth - 90),
        y: Math.max(r.top, b.top + 50, 110),
        text: text.slice(0, 400),
      });
    };
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 180);
    };
    document.addEventListener("selectionchange", soon);
    document.addEventListener("scroll", soon, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", soon);
      document.removeEventListener("scroll", soon, true);
    };
  }, [within]);

  if (!at) return null;
  return createPortal(
    <button
      type="button"
      // keep the selection while the button is pressed
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => {
        onAsk(at.text);
        window.getSelection()?.removeAllRanges();
        setAt(null);
        if (document.fullscreenElement) void document.exitFullscreen();
      }}
      style={{ left: at.x, top: at.y }}
      className="fixed z-40 -mt-2 inline-flex min-h-9 -translate-x-1/2 -translate-y-full items-center gap-1.5 whitespace-nowrap rounded-full bg-ink px-3.5 text-xs font-bold text-white shadow-lg transition-colors hover:bg-brand max-lg:min-h-11"
    >
      <Sparkles size={13} className="text-amber" /> {tt("Ask AI about this", "ถาม AI เรื่องนี้")}
    </button>,
    document.fullscreenElement ?? document.body,
  );
}
