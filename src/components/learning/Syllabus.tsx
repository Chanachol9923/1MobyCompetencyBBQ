"use client";

import Link from "next/link";
import { Award, Check, ClipboardCheck, Clapperboard, FileText, Lock, PlayCircle } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatDuration, type DocumentCard, type ShortCard } from "./media-types";
import { pick } from "./model";
import type { PlayerChapter } from "@/server/learning";

/** What is open on the course page. */
export type LessonItem = { kind: "chapter" | "document"; id: string } | { kind: "test" };

const ROW =
  "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-white outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white max-lg:min-h-12";

/** The round mark at the start of a row: its number or kind, then a tick once it is done. */
function Mark({ done, active, children }: { done: boolean; active: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums transition-colors duration-300",
        done ? "bg-white text-brand" : active ? "bg-accent text-white" : "bg-white/15 text-white",
      )}
    >
      {done ? <Check size={15} strokeWidth={3} /> : children}
    </span>
  );
}

/**
 * Everything in the course, in the order it is meant to be taken: the
 * chapters, the post-test at their end, then the course's shorts and documents.
 */
export function Syllabus({
  slug,
  chapters,
  shorts,
  documents,
  open,
  isDone,
  toReview,
  progress,
  doneCount,
  allDone,
  passed,
  onOpen,
}: {
  slug: string;
  chapters: PlayerChapter[];
  shorts: ShortCard[];
  documents: DocumentCard[];
  open: LessonItem;
  isDone: (chapterId: string) => boolean;
  /** chapters and documents marked after a failed post-test */
  toReview: Set<string>;
  progress: number;
  doneCount: number;
  allDone: boolean;
  passed: boolean;
  onOpen: (item: LessonItem) => void;
}) {
  const { tt, lang } = useT();
  const isOpen = (kind: LessonItem["kind"], id?: string) => open.kind === kind && (kind === "test" || (open as { id: string }).id === id);
  const row = (active: boolean) => cn(ROW, active ? "bg-brand-dark ring-2 ring-inset ring-white/80" : "hover:bg-white/10");
  const heading = (text: string) => <h3 className="px-2.5 pb-1 pt-4 text-xs font-bold text-white/75">{text}</h3>;
  const review = (
    <span className="shrink-0 rounded-full bg-amber px-2 py-0.5 text-xs font-bold text-ink">{tt("Review", "ทบทวน")}</span>
  );

  return (
    <nav
      aria-label={tt("Course content", "เนื้อหาคอร์ส")}
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl bg-brand text-white"
    >
      <div className="shrink-0 px-4 pb-3 pt-4">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-white/85">
            {tt(`${doneCount} of ${chapters.length} chapters done`, `เรียนจบ ${doneCount} จาก ${chapters.length} บท`)}
          </span>
          <b className="tabular-nums">{progress}%</b>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20">
          <div
            className="h-full origin-left rounded-full bg-white transition-transform duration-700 ease-[cubic-bezier(.2,.8,.2,1)]"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3 [scrollbar-color:rgb(255_255_255/.35)_transparent]">
        <ol className="space-y-0.5">
          {chapters.map((c, i) => {
            const active = isOpen("chapter", c.id);
            const Icon = c.kind === "VIDEO" ? PlayCircle : FileText;
            return (
              <li key={c.id}>
                <button type="button" aria-current={active} onClick={() => onOpen({ kind: "chapter", id: c.id })} className={row(active)}>
                  <Mark done={isDone(c.id)} active={active}>
                    {i + 1}
                  </Mark>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 leading-snug">{pick(lang, c.titleEn, c.titleTh)}</span>
                    <span className="mt-0.5 flex items-center gap-1 text-xs font-normal text-white/75">
                      <Icon size={12} />
                      {c.kind === "VIDEO" ? tt("Video", "วิดีโอ") : tt("Document", "เอกสาร")} · {tt(`${c.minutes} min`, `${c.minutes} นาที`)}
                    </span>
                  </span>
                  {toReview.has(c.id) ? review : null}
                </button>
              </li>
            );
          })}
          {/* the last step of the course, in sight from the first day */}
          <li>
            <button
              type="button"
              aria-current={open.kind === "test"}
              onClick={() => onOpen({ kind: "test" })}
              className={row(open.kind === "test")}
            >
              <Mark done={passed} active={open.kind === "test"}>
                {allDone ? <ClipboardCheck size={15} /> : <Lock size={13} />}
              </Mark>
              <span className="min-w-0 flex-1">
                <span className="block leading-snug">{tt("Post-test and certificate", "แบบทดสอบหลังเรียนและใบรับรอง")}</span>
                <span className="mt-0.5 flex items-center gap-1 text-xs font-normal text-white/75">
                  <Award size={12} />
                  {passed
                    ? tt("Certificate earned", "ได้ใบรับรองแล้ว")
                    : allDone
                      ? tt("Ready to take", "พร้อมทำแล้ว")
                      : tt("Opens when every chapter is done", "เปิดเมื่อเรียนครบทุกบท")}
                </span>
              </span>
            </button>
          </li>
        </ol>

        {documents.length ? (
          <>
            {heading(tt("Documents", "เอกสาร"))}
            <ul className="space-y-0.5">
              {documents.map((d) => {
                const active = isOpen("document", d.id);
                return (
                  <li key={d.id}>
                    <button type="button" aria-current={active} onClick={() => onOpen({ kind: "document", id: d.id })} className={row(active)}>
                      <Mark done={d.completed} active={active}>
                        <FileText size={14} />
                      </Mark>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 leading-snug">{pick(lang, d.titleEn, d.titleTh)}</span>
                        <span className="mt-0.5 block text-xs font-normal text-white/75">{tt(`${d.pages} pages`, `${d.pages} หน้า`)}</span>
                      </span>
                      {toReview.has(d.id) ? review : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}

        {shorts.length ? (
          <>
            {heading("Shorts")}
            <ul className="space-y-0.5">
              {shorts.map((s) => (
                <li key={s.id}>
                  <Link href={`/lms/shorts?course=${slug}&s=${s.id}`} className={row(false)}>
                    <Mark done={s.completed} active={false}>
                      <Clapperboard size={14} />
                    </Mark>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 leading-snug">{pick(lang, s.titleEn, s.titleTh)}</span>
                      <span className="mt-0.5 block text-xs font-normal tabular-nums text-white/75">{formatDuration(s.durationSec)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </nav>
  );
}
