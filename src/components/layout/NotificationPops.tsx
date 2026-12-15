"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { NotificationRow } from "@/components/announcements/types";
import { pick } from "@/components/announcements/format";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";
import { NotificationIcon } from "./NotificationIcon";

const STAY_MS = 6500;
/** after the pointer leaves a card it was holding */
const LINGER_MS = 2500;
const LEAVE_MS = 320;

/**
 * New notifications, each shown once in the bottom right corner and gone by
 * itself; the bell keeps them. Drawn on the body, because the top bar's blur
 * would otherwise become the frame a fixed box sits in. Over the page and the
 * tab bar, under any open card.
 */
export function NotificationPops({
  items,
  onOpen,
  onGone,
}: {
  items: NotificationRow[];
  onOpen: (n: NotificationRow) => void;
  onGone: (id: string) => void;
}) {
  const { toast } = useUi();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed bottom-4 right-6 z-[45] w-[360px] transition-transform duration-300",
        "max-lg:inset-x-3 max-lg:bottom-[calc(4.25rem+env(safe-area-inset-bottom))] max-lg:w-auto sm:max-lg:left-auto sm:max-lg:w-[360px]",
        // a phone has room for one: the newest
        "max-sm:[&>*:not(:last-child)]:hidden",
        // the "saved" message sits bottom centre; step over it where they meet
        toast && "max-[1400px]:-translate-y-[84px]",
      )}
    >
      {items.map((n) => (
        <Pop key={n.id} n={n} onOpen={onOpen} onGone={onGone} />
      ))}
    </div>,
    document.body,
  );
}

function Pop({
  n,
  onOpen,
  onGone,
}: {
  n: NotificationRow;
  onOpen: (n: NotificationRow) => void;
  onGone: (id: string) => void;
}) {
  const { tt, lang } = useT();
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);

  const leaveIn = useCallback((ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setLeaving(true), ms);
  }, []);
  const hold = () => window.clearTimeout(timer.current);

  useEffect(() => {
    leaveIn(STAY_MS);
    return () => window.clearTimeout(timer.current);
  }, [leaveIn]);

  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => onGone(n.id), LEAVE_MS);
    return () => window.clearTimeout(t);
  }, [leaving, n.id, onGone]);

  const body = pick(lang, n.bodyEn, n.bodyTh);
  return (
    // the row closes as the card leaves, so the ones above glide down
    <div
      className={cn(
        "grid transition-[grid-template-rows] duration-300 ease-out",
        leaving ? "grid-rows-[0fr]" : "grid-rows-[1fr]",
      )}
    >
      <div className={cn("min-h-0", leaving && "overflow-hidden")}>
        <div
          onMouseEnter={hold}
          onMouseLeave={() => leaveIn(LINGER_MS)}
          onFocus={hold}
          onBlur={() => leaveIn(LINGER_MS)}
          className={cn(
            "animate-pop-in-side relative my-1.5 rounded-2xl border border-line bg-white shadow-[0_12px_32px_rgba(16,32,64,.16)] transition-[opacity,transform] duration-300 ease-in",
            leaving ? "pointer-events-none translate-x-6 opacity-0" : "pointer-events-auto",
          )}
        >
          <button
            type="button"
            onClick={() => {
              setLeaving(true);
              onOpen(n);
            }}
            className="flex w-full items-start gap-3 rounded-2xl py-3.5 pl-4 pr-11 text-left transition-colors duration-150 hover:bg-surface/60"
          >
            <NotificationIcon n={n} size={42} />
            <span className="min-w-0 flex-1 self-center">
              <span className="line-clamp-2 text-sm font-semibold leading-snug text-ink">
                {pick(lang, n.titleEn, n.titleTh)}
              </span>
              {body ? <span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{body}</span> : null}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setLeaving(true)}
            aria-label={tt("Dismiss", "ปิด")}
            className="absolute right-2 top-2 grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink"
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
