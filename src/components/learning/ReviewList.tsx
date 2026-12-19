"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, FileText, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { pick } from "./model";
import { clock, type LessonPlace } from "./lesson-place";
import type { ReviewSpot } from "@/server/study-passages";

/** One wrong answer of a failed post-test, and the part of the course that explains it. */
export type ReviewNote = {
  /** its number in the test, from 1 */
  no: number;
  stem: { en: string; th: string };
  spot: ReviewSpot;
  /** they have been to the place since */
  seen?: boolean;
};

/**
 * What to look at again after a failed post-test, kept on this device until
 * the test is passed, so it can be worked through one by one. It says where,
 * never what the right answer is.
 */
export function useReviewNotes(courseId: string, passed: boolean) {
  const key = `1moby-review:${courseId}`;
  const [notes, setNotes] = useState<ReviewNote[]>([]);

  useEffect(() => {
    try {
      if (passed) localStorage.removeItem(key);
      const kept = passed ? null : localStorage.getItem(key);
      setNotes(kept ? (JSON.parse(kept) as ReviewNote[]) : []);
    } catch {
      // private mode, or something unreadable: start without any
    }
  }, [key, passed]);

  const keep = useCallback(
    (next: ReviewNote[]) => {
      setNotes(next);
      try {
        if (next.length) localStorage.setItem(key, JSON.stringify(next));
        else localStorage.removeItem(key);
      } catch {
        // they stay until the page is left
      }
    },
    [key],
  );
  return [notes, keep] as const;
}

/** Where a place is, written out: the chapter or document, then from when to when or the page. */
export function useSpotText() {
  const { tt, lang } = useT();
  return (s: ReviewSpot) => {
    const name = pick(lang, s.title.en, s.title.th);
    return {
      where: s.documentId ? tt(`Document: ${name}`, `เอกสาร ${name}`) : tt(`Chapter ${s.chapterNo}: ${name}`, `บทที่ ${s.chapterNo} ${name}`),
      when:
        s.sec !== null
          ? s.endSec !== null
            ? tt(`watch ${clock(s.sec)} to ${clock(s.endSec)}`, `ดูนาทีที่ ${clock(s.sec)} ถึง ${clock(s.endSec)}`)
            : tt(`watch from ${clock(s.sec)}`, `ดูตั้งแต่นาทีที่ ${clock(s.sec)}`)
          : s.page !== null
            ? tt(`read page ${s.page}`, `อ่านหน้า ${s.page}`)
            : tt("go over the whole chapter", "ทบทวนทั้งบท"),
      /** the same, short enough for a button */
      go:
        s.sec !== null
          ? tt("Watch", "ดูนาทีที่") + ` ${clock(s.sec)}` + (s.endSec !== null ? `–${clock(s.endSec)}` : "")
          : s.page !== null
            ? tt(`Read page ${s.page}`, `อ่านหน้า ${s.page}`)
            : s.documentId
              ? tt("Open the document", "เปิดเอกสาร")
              : tt("Open the chapter", "เปิดบทนี้"),
    };
  };
}

export const placeOfSpot = (s: ReviewSpot): LessonPlace => ({
  chapterId: s.chapterId || null,
  itemId: s.itemId,
  documentId: s.documentId,
  sec: s.sec,
  page: s.page,
});

/**
 * The questions that went wrong, under the chapter that explains them, each
 * with one button that goes to the very minute or page.
 */
export function ReviewList({
  notes,
  onGo,
  onRetake,
}: {
  notes: ReviewNote[];
  onGo: (note: ReviewNote) => void;
  /** the way to the test, when this is not shown beside it */
  onRetake?: () => void;
}) {
  const { tt, lang } = useT();
  const spotText = useSpotText();
  if (!notes.length) return null;

  const order = (s: ReviewSpot) => (s.chapterNo ?? 99) * 1e5 + (s.sec ?? s.page ?? 0);
  const places = new Map<string, ReviewNote[]>();
  for (const n of [...notes].sort((a, b) => order(a.spot) - order(b.spot))) {
    const key = n.spot.documentId ?? n.spot.chapterId ?? "";
    places.set(key, [...(places.get(key) ?? []), n]);
  }
  const seen = notes.filter((n) => n.seen).length;
  const all = seen === notes.length;

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pb-3 pt-4 sm:px-5">
        <div className="min-w-0 flex-1 basis-60">
          <h3 className="text-base font-bold text-ink">{tt("Review before you retake the test", "ทบทวนก่อนสอบใหม่")}</h3>
          <p className="mt-0.5 text-sm text-muted">
            {notes.length === 1
              ? tt("You missed 1 question. The button opens the part that explains it.", "คุณตอบพลาด 1 ข้อ กดปุ่มเพื่อเปิดช่วงที่อธิบายเรื่องนั้น")
              : tt(
                  `You missed ${notes.length} questions. The button beside each one opens the part that explains it.`,
                  `คุณตอบพลาด ${notes.length} ข้อ กดปุ่มท้ายแต่ละข้อเพื่อเปิดช่วงที่อธิบายเรื่องนั้น`,
                )}
          </p>
        </div>
        <p className="shrink-0 text-sm font-medium tabular-nums text-ink">
          {tt(`${seen} of ${notes.length} reviewed`, `ดูแล้ว ${seen} จาก ${notes.length}`)}
        </p>
      </header>
      {[...places].map(([key, list]) => (
        <div key={key} className="border-t border-line">
          <h4 className="bg-surface/60 px-4 py-2 text-sm font-bold text-ink sm:px-5">{spotText(list[0]!.spot).where}</h4>
          <ul className="divide-y divide-line/60">
            {list.map((n) => (
              <li key={n.no} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full",
                    n.seen ? "bg-success text-white" : "border-2 border-line",
                  )}
                >
                  {n.seen ? <Check size={15} strokeWidth={3} aria-label={tt("Reviewed", "ดูแล้ว")} /> : null}
                </span>
                <p className="min-w-0 flex-1 text-sm leading-relaxed text-ink">
                  <span className="block text-xs text-muted">{tt(`Question ${n.no}`, `ข้อ ${n.no}`)}</span>
                  {(lang === "th" && n.stem.th) || n.stem.en}
                </p>
                <Button variant="outline" size="sm" className="shrink-0 whitespace-nowrap tabular-nums max-sm:ml-11" onClick={() => onGo(n)}>
                  {n.spot.sec !== null ? <PlayCircle size={16} /> : <FileText size={16} />} {spotText(n.spot).go}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {onRetake ? (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
          <p className="text-sm text-muted">
            {all ? tt("You have been through all of them.", "ดูครบทุกข้อแล้ว") : tt("You can retake the test whenever you like.", "จะสอบใหม่เมื่อไรก็ได้")}
          </p>
          <Button variant={all ? "primary" : "outline"} size="sm" onClick={onRetake}>
            {tt("Go to the post-test", "ไปทำแบบทดสอบหลังเรียน")} <ArrowRight size={15} />
          </Button>
        </footer>
      ) : null}
    </section>
  );
}
