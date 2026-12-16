"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { useUi, type ToastMessage } from "@/lib/ui-state";

const EXIT_MS = 180;

/**
 * The one place every "did that work?" answer appears, bottom centre, above
 * the phone tab bar. The store clears `toast` to null, which would make the
 * message vanish; a local copy is kept for one exit animation instead.
 */
export function Toast() {
  const { toast, dismissToast } = useUi();
  const { tt } = useT();
  const [shown, setShown] = useState<ToastMessage | null>(null);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    if (toast) {
      setShown(toast);
      setLeaving(false);
      return;
    }
    setLeaving(true);
    timer.current = window.setTimeout(() => setShown(null), EXIT_MS);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [toast]);

  if (!shown) return null;
  const error = shown.tone === "error";

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4 max-lg:bottom-[calc(4.75rem+env(safe-area-inset-bottom))]"
      role={error ? "alert" : "status"}
      aria-live={error ? "assertive" : "polite"}
    >
      <div
        className={cn(
          "pointer-events-auto relative flex w-full max-w-lg items-start gap-3 overflow-hidden rounded-xl px-4 py-3 text-sm font-medium text-white shadow-xl",
          error ? "bg-accent" : "bg-ink",
          leaving ? "animate-toast-out" : "animate-toast-in",
        )}
      >
        {error ? (
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
        ) : (
          // "saved" is felt, not just read: the tick lands with a small bounce
          // and one ring spreads from it. Keyed on the toast, so a second
          // confirmation replays it; reduced motion collapses both.
          <span
            key={shown.id}
            className="animate-celebrate mt-0.5 grid shrink-0 place-items-center rounded-full"
          >
            <span className="animate-success-ring grid place-items-center rounded-full">
              <CheckCircle2 size={18} className="text-success" />
            </span>
          </span>
        )}
        <span className="min-w-0 flex-1 leading-relaxed">{shown.message}</span>
        {shown.undo ? (
          <button
            type="button"
            onClick={shown.undo}
            className="-my-1.5 flex h-9 shrink-0 items-center gap-2 rounded-md px-2.5 font-bold text-white underline decoration-white/40 underline-offset-4 transition-colors hover:bg-white/15 max-lg:h-11"
          >
            {tt("Undo", "เลิกทำ")}
            <kbd className="font-sans text-xs font-medium text-white/60 no-underline max-lg:hidden">Ctrl+Z</kbd>
          </button>
        ) : null}
        <button
          type="button"
          onClick={dismissToast}
          aria-label={tt("Dismiss", "ปิด")}
          className="-mr-1 grid size-7 shrink-0 place-items-center rounded-md text-white/80 transition-colors hover:bg-white/15 hover:text-white max-lg:-my-1.5 max-lg:size-10"
        >
          <X size={15} />
        </button>
        {/* the line runs out when the action is really sent */}
        {shown.holdMs && !leaving ? (
          <span
            key={`hold-${shown.id}`}
            aria-hidden
            className="animate-hold absolute inset-x-0 bottom-0 h-0.5 origin-left bg-white/60"
            style={{ animationDuration: `${shown.holdMs}ms` }}
          />
        ) : null}
      </div>
    </div>
  );
}
