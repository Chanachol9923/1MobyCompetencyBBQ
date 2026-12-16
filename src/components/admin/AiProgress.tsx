"use client";

import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/** Something the AI is making: what, how far, and that nobody has to wait for it. */
export function AiProgress({
  title,
  percent,
  note,
  action,
  className,
}: {
  title: string;
  /** 0-100 */
  percent: number;
  note: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div role="status" className={cn("animate-chat-in rounded-xl border border-brand/25 bg-brand-tint px-4 py-3", className)}>
      <div className="flex items-center gap-2.5">
        <Sparkles size={16} className="shrink-0 text-brand" />
        <p className="min-w-0 flex-1 text-sm font-medium text-ink">{title}</p>
        <b className="text-sm tabular-nums text-brand">{percent}%</b>
        {action}
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={title}
      >
        <div
          className="ai-bar h-full origin-left rounded-full bg-brand transition-transform duration-700 ease-[cubic-bezier(.2,.8,.2,1)]"
          // never quite empty, so it is seen to have begun
          style={{ transform: `scaleX(${Math.max(4, percent) / 100})` }}
        />
      </div>
      <p className="mt-2 text-[13px] text-muted">{note}</p>
    </div>
  );
}
