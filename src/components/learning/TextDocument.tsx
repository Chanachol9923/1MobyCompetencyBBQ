"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, CheckCircle2, FileText, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AskSelection } from "./AskSelection";
import type { PlaceRequest } from "./lesson-place";
import { QuoteNote } from "./PdfReader";
import { findQuote } from "./quote-match";

/** `pendingApprovals` in a text is shown as code, not with backticks. */
function withCode(text: string): ReactNode[] {
  return text.split(/(`[^`]+`)/).map((part, i) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
      <code key={i} className="rounded bg-surface px-1 py-0.5 font-mono text-[0.88em]">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

const SIZES = [15, 17, 19, 22] as const;

/**
 * A document that was written here rather than uploaded as a PDF. It reads on
 * a sheet in the same frame as the PDF reader, can be highlighted by the
 * assistant in the same way, and is finished by the button at its end.
 */
export function TextDocument({
  title,
  summary,
  points,
  body,
  minutes,
  place,
  complete,
  onComplete,
  onAsk,
}: {
  title: string;
  summary: string | null;
  points: string[];
  /** blank lines separate paragraphs */
  body: string | null;
  minutes: number;
  place: PlaceRequest | null;
  complete: boolean;
  onComplete: () => void;
  onAsk?: (text: string) => void;
}) {
  const { tt } = useT();
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(1);
  const [read, setRead] = useState(0);
  const [closed, setClosed] = useState(0);

  const paragraphs = useMemo(() => (body ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean), [body]);
  const quote = place?.quote && place.n !== closed ? place.quote : null;

  // the first block that says the quoted words, and which words those are
  const mark = useMemo(() => {
    if (!quote) return null;
    const blocks = [summary ?? "", ...paragraphs, ...points];
    for (const [i, text] of blocks.entries()) {
      const at = findQuote(text, quote);
      if (at) return { i, at };
    }
    return null;
  }, [quote, summary, paragraphs, points]);

  useEffect(() => {
    if (!mark) return;
    const el = stage.current;
    const m = el?.querySelector<HTMLElement>("mark");
    if (!el || !m) return;
    const top = m.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
    el.scrollTo({ top: Math.max(0, top - el.clientHeight * 0.3), behavior: "smooth" });
  }, [mark, place?.n]);

  const show = (text: string, i: number) =>
    mark?.i === i ? (
      <>
        {withCode(text.slice(0, mark.at[0]))}
        <mark key={place?.n} className="marker-text">
          {withCode(text.slice(mark.at[0], mark.at[1]))}
        </mark>
        {withCode(text.slice(mark.at[1]))}
      </>
    ) : (
      withCode(text)
    );

  const tool =
    "grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35 max-lg:size-10";

  return (
    <div className="flex h-[min(calc(100dvh-224px),920px)] min-h-[420px] flex-col overflow-hidden rounded-xl border border-line bg-[#e9ebef]">
      <div className="relative flex shrink-0 items-center gap-2 border-b border-line bg-white px-3 py-1.5">
        <FileText size={16} className="shrink-0 text-brand" />
        <p className="min-w-0 flex-1 truncate text-sm text-muted">{tt(`About ${minutes} min to read`, `อ่านประมาณ ${minutes} นาที`)}</p>
        <button type="button" className={tool} aria-label={tt("Smaller text", "ตัวอักษรเล็กลง")} disabled={size === 0} onClick={() => setSize(size - 1)}>
          <Minus size={16} />
        </button>
        <span aria-hidden className="text-sm text-muted">
          Aa
        </span>
        <button
          type="button"
          className={tool}
          aria-label={tt("Larger text", "ตัวอักษรใหญ่ขึ้น")}
          disabled={size === SIZES.length - 1}
          onClick={() => setSize(size + 1)}
        >
          <Plus size={16} />
        </button>
        <span
          aria-hidden
          className="absolute inset-x-0 -bottom-px h-0.5 origin-left bg-brand transition-transform duration-200"
          style={{ transform: `scaleX(${read})` }}
        />
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={stage}
          tabIndex={0}
          aria-label={title}
          onScroll={(e) => {
            const el = e.currentTarget;
            const room = el.scrollHeight - el.clientHeight;
            setRead(room > 4 ? Math.min(1, el.scrollTop / room) : 1);
          }}
          className="scroll-thin absolute inset-0 overflow-y-auto overscroll-contain p-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50 sm:p-6"
        >
          <article
            className="mx-auto max-w-[760px] bg-white px-6 py-8 text-ink shadow-[0_1px_3px_rgba(16,24,40,.14),0_6px_20px_rgba(16,24,40,.08)] sm:px-14 sm:py-14"
            style={{ fontSize: SIZES[size] }}
          >
            <h2 className="text-[1.65em] font-bold leading-tight tracking-tight">{title}</h2>
            {summary ? <p className="mt-4 text-[1.08em] font-medium leading-[1.7]">{show(summary, 0)}</p> : null}
            {paragraphs.map((p, i) => (
              <p key={i} className="mt-5 leading-[1.8] text-ink/85">
                {show(p, i + 1)}
              </p>
            ))}
            {points.length ? (
              <div className="mt-8 border-t border-line pt-6">
                <h3 className="font-bold">{tt("What to take away", "สิ่งที่ควรจำ")}</h3>
                <ul className="mt-3 space-y-2.5">
                  {points.map((p, i) => (
                    <li key={i} className="flex gap-3 leading-[1.7] text-ink/85">
                      <Check size={18} className="mt-[.35em] shrink-0 text-brand" />
                      <span className="min-w-0">{show(p, paragraphs.length + 1 + i)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className={cn("mt-10 flex text-sm", complete && "text-success")}>
              {complete ? (
                <span className="inline-flex min-h-10 items-center gap-1.5 font-medium">
                  <CheckCircle2 size={17} /> {tt("You have read this", "อ่านจบแล้ว")}
                </span>
              ) : (
                <Button onClick={onComplete}>
                  <Check size={16} /> {tt("I have read this", "อ่านจบแล้ว")}
                </Button>
              )}
            </div>
          </article>
        </div>
        {quote ? <QuoteNote text={mark ? null : quote} onClose={() => setClosed(place!.n)} /> : null}
      </div>
      {onAsk ? <AskSelection within={stage} onAsk={onAsk} /> : null}
    </div>
  );
}
