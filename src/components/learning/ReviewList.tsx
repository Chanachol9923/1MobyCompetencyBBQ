"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, PlayCircle, Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n";
import { pick } from "./model";
import { clock, type LessonPlace } from "./lesson-place";
import type { ReviewSpot } from "@/server/study-passages";

/** One wrong answer of a failed post-test, and the part of the course that explains it. */
export type ReviewNote = {
  /** its number in the test, from 1 */
  no: number;
  stem: { en: string; th: string };
  spot: ReviewSpot;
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
    };
  };
}

export const placeOfSpot = (s: ReviewSpot): LessonPlace => ({
  chapterId: s.chapterId || null,
  documentId: s.documentId,
  sec: s.sec,
  page: s.page,
});

export function ReviewList({ notes, onGo }: { notes: ReviewNote[]; onGo: (place: LessonPlace) => void }) {
  const { tt, lang } = useT();
  const spotText = useSpotText();
  if (!notes.length) return null;
  return (
    <section className="rounded-xl border border-amber/50 bg-amber/5">
      <header className="flex items-start gap-2.5 px-4 pt-4 sm:px-5">
        <Sparkles size={18} className="mt-0.5 shrink-0 text-amber" />
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink">
            {tt(`Go over these ${notes.length} points, then retake the test`, `ทบทวน ${notes.length} จุดนี้ก่อนสอบใหม่`)}
          </h3>
          <p className="mt-0.5 text-sm text-muted">
            {tt("Found by Moby from the questions you missed. Press one to go straight there.", "โมบี้หาจากข้อที่คุณตอบพลาด กดเพื่อไปยังจุดนั้นได้เลย")}
          </p>
        </div>
      </header>
      <ol className="mt-2 divide-y divide-amber/25">
        {notes.map((n) => {
          const { where, when } = spotText(n.spot);
          const Icon = n.spot.sec !== null ? PlayCircle : FileText;
          return (
            <li key={n.no}>
              <button
                type="button"
                onClick={() => onGo(placeOfSpot(n.spot))}
                className="group flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-amber/10 sm:px-5"
              >
                <Icon size={20} className="mt-0.5 shrink-0 text-brand" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-ink group-hover:text-brand">
                    {where} <span className="whitespace-nowrap text-brand">· {when}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-sm text-muted">
                    {tt(`Question ${n.no}`, `ข้อ ${n.no}`)}: {lang === "th" ? n.stem.th : n.stem.en}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
