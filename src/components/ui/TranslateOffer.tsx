"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Loader2, Languages, Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type Twin = {
  /** what has been typed in the other language */
  from: string[];
  /** what stands in this one */
  value: string[];
  /** the language of this one */
  to: "en" | "th";
  /** which field it is, in English, for the AI */
  what?: string;
  /** as many as `value`; only the empty ones have changed */
  onFill: (value: string[]) => void;
};

/** One field and its twin in the other language. */
export const twin = (from: string, value: string, to: "en" | "th", what: string, fill: (v: string) => void): Twin => ({
  from: [from],
  value: [value],
  to,
  what,
  onFill: (v) => fill(v[0] ?? ""),
});

/**
 * Fields come in pairs, Thai and English. When one has been typed and the
 * person steps into the other, empty one, a small button offers to have the AI
 * write it. It never shows over something already written and never replaces it.
 */
export function TranslateOffer({
  twin: { from, value, to, what, onFill },
  place = "below",
  className,
  children,
}: {
  twin: Twin;
  place?: "below" | "corner";
  className?: string;
  children: ReactNode;
}) {
  const { tt } = useT();
  const [inside, setInside] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  const now = useRef({ value, onFill });
  now.current = { value, onFill };
  const leaving = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.clearTimeout(leaving.current);
    };
  }, []);
  useEffect(() => {
    if (state !== "done") return;
    const id = window.setTimeout(() => setState("idle"), 3500);
    return () => window.clearTimeout(id);
  }, [state]);

  const empty = from.flatMap((t, i) => (t.trim() && !(value[i] ?? "").trim() ? [i] : []));
  const offered = inside && empty.length > 0;
  const shown = state === "busy" || state === "done" || offered;

  const write = async () => {
    if (state === "busy") return;
    setState("busy");
    try {
      const res = await fetch("/api/admin/translate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ texts: empty.map((i) => from[i]!.trim()), to, what }),
      });
      const data = (await res.json().catch(() => ({}))) as { texts?: string[] };
      if (!res.ok || !data.texts) throw new Error();
      if (!alive.current) return;
      const { value: cur, onFill: fill } = now.current;
      const next = from.map((_, i) => cur[i] ?? "");
      // whatever was typed by hand in the meantime stays
      empty.forEach((i, k) => {
        if (!next[i]!.trim()) next[i] = data.texts![k]!;
      });
      fill(next);
      setState("done");
    } catch {
      if (alive.current) setState("failed");
    }
  };

  return (
    <span
      className={cn("relative block", className)}
      onFocus={() => {
        window.clearTimeout(leaving.current);
        setInside(true);
      }}
      onBlur={() => {
        leaving.current = window.setTimeout(() => {
          setInside(false);
          setState((s) => (s === "failed" ? "idle" : s));
        }, 120);
      }}
    >
      {children}
      {shown ? (
        <button
          type="button"
          // the field keeps the cursor
          onPointerDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.preventDefault();
            if (state !== "done") void write();
          }}
          aria-live="polite"
          className={cn(
            "animate-chat-in absolute z-30 inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium text-white shadow-lg transition-colors max-lg:min-h-11",
            place === "below" ? "left-2 top-[calc(100%+6px)]" : "-top-3 right-3",
            state === "done" ? "bg-success" : "bg-ink hover:bg-brand",
          )}
        >
          {place === "below" ? (
            <span
              aria-hidden
              className={cn("absolute -top-1 left-5 size-2.5 rotate-45", state === "done" ? "bg-success" : "bg-inherit")}
            />
          ) : null}
          {state === "busy" ? (
            <>
              <Loader2 size={14} className="animate-spin" /> {tt("Translating…", "กำลังแปล…")}
            </>
          ) : state === "done" ? (
            <>
              <Check size={14} /> {tt("Translated. Please check it.", "แปลให้แล้ว ตรวจอีกครั้งนะ")}
            </>
          ) : state === "failed" ? (
            <>
              <Languages size={14} /> {tt("It did not work. Try again", "แปลไม่สำเร็จ ลองอีกครั้ง")}
            </>
          ) : (
            <>
              <Sparkles size={14} className="text-amber" />
              {to === "th"
                ? tt("Write it in Thai from the English", "ให้ AI แปลจากภาษาอังกฤษ")
                : tt("Write it in English from the Thai", "ให้ AI แปลจากภาษาไทย")}
            </>
          )}
        </button>
      ) : null}
    </span>
  );
}
