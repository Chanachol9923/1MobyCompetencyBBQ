"use client";

import type { ReactNode } from "react";
import { Check, Lock } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Choices that narrow the next one, top to bottom: each is a numbered step
 * whose number turns into a tick, and a step that cannot be used yet stays
 * where it is as a grey locked box. Nothing is hidden, so nothing jumps.
 */
export function Step({
  n,
  label,
  done,
  optional,
  hint,
  aside,
  children,
}: {
  n: number;
  label: string;
  done: boolean;
  optional?: boolean;
  hint?: string;
  aside?: string;
  children: ReactNode;
}) {
  const { tt } = useT();
  return (
    <div role="group" aria-label={label} className="flex gap-3">
      <span
        aria-hidden
        className={cn(
          "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors",
          done ? "bg-[#1f9d55] text-white" : "border border-line-2 bg-white text-muted",
        )}
      >
        {done ? <Check size={14} strokeWidth={3} /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-sm font-medium text-ink">
            {label}
            {optional ? <span className="ml-1.5 text-xs font-normal text-muted">{tt("Optional", "ไม่บังคับ")}</span> : null}
          </span>
          {aside ? <span className="text-xs tabular-nums text-muted">{aside}</span> : null}
        </div>
        {children}
        {hint ? <p className="mt-1.5 text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

/** a step that cannot be used yet: a grey box that says what to do first */
export function Locked({ text }: { text: string }) {
  return (
    <div className="flex min-h-10 cursor-not-allowed items-center gap-2 rounded-lg border border-line bg-[#f1f3f5] px-3 text-sm text-muted">
      <Lock size={14} className="shrink-0" />
      {text}
    </div>
  );
}
