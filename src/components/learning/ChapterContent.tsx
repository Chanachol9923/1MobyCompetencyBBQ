"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import {
  Captions,
  CaptionsOff,
  Check,
  ChevronRight,
  Clock,
  FileText,
  Pause,
  Play,
  PlayCircle,
} from "lucide-react";
import { Expand, IconSwap } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  CHAPTER_KIND_LABEL,
  coverClass,
  pick,
  type ChapterKind,
} from "./model";
import type { PlayerChapter } from "@/server/learning";
import { PdfReader } from "./PdfReader";
import { TextDocument } from "./TextDocument";
import { clock, type PlaceRequest, type Whereabouts } from "./lesson-place";
import { useCaptionsPref, useTrackMode } from "./captions-pref";

/* ------------------------------------------------------------ kind badges */

export const KIND_ICON: Record<ChapterKind, typeof PlayCircle> = {
  VIDEO: PlayCircle,
  PDF: FileText,
};

export function KindBadge({
  kind,
  className,
}: {
  kind: ChapterKind;
  className?: string;
}) {
  const { lang } = useT();
  const Icon = KIND_ICON[kind];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        kind === "VIDEO" && "bg-accent/10 text-accent",
        kind === "PDF" && "bg-brand-tint text-brand",
        className,
      )}
    >
      <Icon size={11} /> {CHAPTER_KIND_LABEL[kind][lang]}
    </span>
  );
}

/* ---------------------------------------------------------------- content */

/** What a panel needs to know about the course around the chapter. */
export type PanelCourse = {
  titleEn: string;
  titleTh: string | null;
  cover: string | null;
};

type PanelProps = {
  course: PanelCourse;
  chapter: PlayerChapter;
  /** zero-based position in the course */
  index: number;
  complete: boolean;
  /** a moment, page or line of this chapter that was asked for */
  place: PlaceRequest | null;
  /** kept at where the learner is, for the assistant */
  here: RefObject<Whereabouts>;
  onComplete: () => void;
  /** it is over: the video played out, the text said to be read. A video counts as
   *  watched a little earlier, and a PDF is never over by itself. */
  onEnd: () => void;
  onAsk?: (text: string) => void;
};

/**
 * Renders one chapter according to its content type. Mount with
 * `key={chapter.id}` so local playback / page state resets per chapter.
 *
 * Reaching the end of a video, the last page of a PDF or pressing "I have read
 * this" on a written document all call `onComplete`, which is the server action that
 * writes the `ChapterProgress` row. The panel itself never records anything.
 */
export function ChapterContent(props: PanelProps) {
  // more clips or PDFs after the chapter's own file (owner, 2026-12-18)
  const parts = props.chapter.mediaUrl ? props.chapter.files.filter((f) => f.inLesson) : [];
  return parts.length ? <PartedChapter {...props} parts={parts} /> : <OnePart {...props} />;
}

type Part = { name: string; url: string; kind: "VIDEO" | "PDF" };

const partsSeenKey = (chapterId: string) => `chapter-parts:${chapterId}`;

/**
 * A chapter of several parts: they are gone through in order, each video
 * leading on to the next part by itself, and the chapter is complete once every
 * part has been watched or read to its end. Which ones were is kept in this
 * browser, so leaving half way does not start the chapter over.
 */
function PartedChapter({ parts, ...props }: PanelProps & { parts: { name: string; url: string }[] }) {
  const { tt, lang } = useT();
  const { chapter, complete, place, onComplete, onEnd } = props;
  const list: Part[] = [
    { name: pick(lang, chapter.titleEn, chapter.titleTh), url: chapter.mediaUrl!, kind: chapter.kind === "PDF" ? "PDF" : "VIDEO" },
    ...parts.map((p): Part => ({ name: p.name.replace(/\.[a-z0-9]+$/i, ""), url: p.url, kind: /\.pdf$/i.test(p.name) ? "PDF" : "VIDEO" })),
  ];
  const [at, setAt] = useState(0);
  const [seen, setSeen] = useState<number[]>([]);
  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(partsSeenKey(chapter.id)) ?? "[]");
      if (Array.isArray(kept)) setSeen(kept.filter((n): n is number => typeof n === "number"));
    } catch {}
  }, [chapter.id]);
  // a citation or a mark to review points into the chapter's own file
  useEffect(() => {
    if (place) setAt(0);
  }, [place?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = (i: number) => complete || seen.includes(i);
  const finishPart = (i: number) => {
    const next = seen.includes(i) ? seen : [...seen, i];
    setSeen(next);
    try {
      localStorage.setItem(partsSeenKey(chapter.id), JSON.stringify(next));
    } catch {}
    if (list.every((_, n) => next.includes(n))) onComplete();
  };
  const part = list[at]!;
  const shown: PlayerChapter = at === 0 ? chapter : { ...chapter, kind: part.kind, mediaUrl: part.url, transcript: null };

  return (
    <div>
      <OnePart
        key={at}
        {...props}
        chapter={shown}
        complete={done(at)}
        place={at === 0 ? place : null}
        onComplete={() => finishPart(at)}
        onEnd={() => (at < list.length - 1 ? setAt(at + 1) : onEnd())}
      />
      <nav aria-label={tt("Parts of this chapter", "ส่วนต่างๆ ของบทนี้")} className="mt-3">
        <ol className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
          {list.map((p, i) => {
            const on = i === at;
            const Icon = p.kind === "PDF" ? FileText : PlayCircle;
            return (
              <li key={p.url} className="shrink-0">
                <button
                  type="button"
                  aria-current={on ? "step" : undefined}
                  onClick={() => setAt(i)}
                  className={cn(
                    "flex max-w-[260px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors",
                    on ? "border-ink bg-white shadow-sm" : "border-line bg-white/70 hover:border-line-2 hover:bg-white",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold",
                      done(i) ? "bg-[#12a150] text-white" : on ? "bg-ink text-white" : "bg-surface text-ink",
                    )}
                  >
                    {done(i) ? <Check size={14} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block truncate text-sm", on ? "font-bold text-ink" : "font-medium text-ink")}>{p.name}</span>
                    <span className="flex items-center gap-1 text-xs text-muted">
                      <Icon size={12} />
                      {tt(`Part ${i + 1} of ${list.length}`, `ส่วนที่ ${i + 1} จาก ${list.length}`)}
                      {done(i) ? tt(" · done", " · ดูจบแล้ว") : ""}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}

function OnePart(props: PanelProps) {
  const uploaded = Boolean(props.chapter.mediaUrl);
  if (props.chapter.kind === "PDF") return uploaded ? <UploadedPdfPanel {...props} /> : <WrittenPanel {...props} />;
  return uploaded ? <UploadedVideoPanel {...props} /> : <VideoPanel {...props} />;
}

/** A document without a PDF: its text is the document, or its summary until there is more. */
function WrittenPanel({ chapter, complete, place, onComplete, onEnd, onAsk }: PanelProps) {
  const { lang } = useT();
  return (
    <TextDocument
      title={pick(lang, chapter.titleEn, chapter.titleTh)}
      summary={chapter.summaryEn || chapter.summaryTh ? pick(lang, chapter.summaryEn ?? "", chapter.summaryTh) : null}
      body={chapter.bodyEn || chapter.bodyTh ? pick(lang, chapter.bodyEn ?? "", chapter.bodyTh) : null}
      points={lang === "th" && chapter.bulletsTh.length ? chapter.bulletsTh : chapter.bulletsEn}
      minutes={chapter.minutes}
      place={place}
      complete={complete}
      onComplete={() => {
        onComplete();
        onEnd();
      }}
      onAsk={onAsk}
    />
  );
}

/* ------------------------------------------------------ uploaded media */

/** How much of a video counts as watched: the closing credits are optional. */
const WATCHED = 0.9;

function UploadedVideoPanel({ course, chapter, index, complete, place, here, onComplete, onEnd }: PanelProps) {
  const { tt, lang } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const finished = useRef(complete);
  const [now, setNow] = useState(0);
  const transcript = chapter.transcript;
  const cues = transcript?.cues ?? [];
  const hasCaptions = transcript?.status === "READY";
  const [captions, setCaptions] = useCaptionsPref();
  useTrackMode(video, captions, hasCaptions);
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onComplete();
  };

  const jump = (sec: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = sec;
    void v.play().catch(() => {});
  };

  // a citation, a quiz or a mark to review asked for a moment of this video
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    // the browser may have read the file before the page was listening
    if ((video.current?.readyState ?? 0) >= 1) setLoaded(true);
  }, []);
  const asked = place?.sec ?? null;
  useEffect(() => {
    if (loaded && asked !== null) jump(asked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, place?.n]);

  return (
    <div>
      <div className="relative w-full overflow-hidden rounded-xl bg-ink">
        <video
          ref={video}
          src={chapter.mediaUrl ?? undefined}
          controls
          playsInline
          preload="metadata"
          className="aspect-video w-full bg-black"
          onLoadedMetadata={() => setLoaded(true)}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            setNow(v.currentTime);
            here.current = { sec: v.currentTime };
            if (v.duration && v.currentTime / v.duration >= WATCHED) finish();
          }}
          onEnded={() => {
            finish();
            onEnd();
          }}
        >
          {hasCaptions && transcript ? (
            <track kind="subtitles" src={`/api/captions/${transcript.id}`} srcLang="th" label="ไทย" default={captions} />
          ) : null}
          {tt("Your browser cannot play this video.", "เบราว์เซอร์ของคุณเล่นวิดีโอนี้ไม่ได้")}
        </video>
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-white">
          <p className="min-w-0 truncate text-xs text-white/75">
            {pick(lang, course.titleEn, course.titleTh)} · {tt("Chapter", "บทที่")} {index + 1}
          </p>
          <span className="inline-flex shrink-0 items-center gap-3">
            {hasCaptions ? (
              <button
                type="button"
                onClick={() => setCaptions(!captions)}
                aria-pressed={captions}
                title={captions ? tt("Hide subtitles", "ปิดคำบรรยาย") : tt("Show subtitles", "เปิดคำบรรยาย")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition max-lg:-my-1.5 max-lg:min-h-10 max-lg:px-3",
                  captions ? "bg-white/15 text-white hover:bg-white/25" : "text-white/60 hover:bg-white/10 hover:text-white",
                )}
              >
                <IconSwap on={captions} whenOn={<Captions size={14} />} whenOff={<CaptionsOff size={14} />} />
                {tt("Subtitles", "คำบรรยาย")}
              </button>
            ) : null}
            <span className="inline-flex items-center gap-1 text-[11px] text-white/70">
              <Clock size={12} /> {chapter.minutes} {tt("min", "นาที")}
            </span>
          </span>
        </div>
      </div>

      {transcript && cues.length ? <LessonTime chapterId={chapter.id} now={now} jump={jump} /> : null}
      {transcript && transcript.status !== "READY" && transcript.status !== "FAILED" ? (
        <p className="mt-2 flex items-center gap-2 text-xs text-muted">
          <span className="size-3 animate-spin rounded-full border-2 border-brand/25 border-t-brand" />
          {tt(
            `Making subtitles for this video… ${transcript.percent}%`,
            `กำลังสร้างคำบรรยายของวิดีโอนี้… ${transcript.percent}%`,
          )}
        </p>
      ) : null}

      </div>
  );
}

/**
 * The video stands at the top of the page and its transcript further down, so
 * the two meet through this event: where the video is, and how to move it.
 */
const TIME_EVENT = "lesson:time";
type TimeDetail = { chapterId: string; now: number; jump: (sec: number) => void };

function LessonTime({ chapterId, now, jump }: TimeDetail) {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent<TimeDetail>(TIME_EVENT, { detail: { chapterId, now, jump } }));
  });
  return null;
}

/** What is said in the video, line by line; the line playing now is lit, and any line plays from there. */
export function TranscriptList({ chapter, quote }: { chapter: PlayerChapter; /** the line the assistant cited */ quote: PlaceRequest | null }) {
  const { tt } = useT();
  const [open, setOpen] = useState(true);
  const cues = chapter.transcript?.cues ?? [];
  const [time, setTime] = useState<TimeDetail | null>(null);
  const now = time?.now ?? -1;
  useEffect(() => {
    const onTime = (e: Event) => {
      const d = (e as CustomEvent<TimeDetail>).detail;
      if (d.chapterId === chapter.id) setTime(d);
    };
    window.addEventListener(TIME_EVENT, onTime);
    return () => window.removeEventListener(TIME_EVENT, onTime);
  }, [chapter.id]);
  const cited = quote?.sec != null ? cues.findIndex((c) => Math.floor(c.startMs / 1000) === quote.sec) : -1;
  const list = useRef<HTMLOListElement>(null);
  const ms = now * 1000;
  const current = cues.findIndex((c) => ms >= c.startMs && ms < c.endMs);

  // keep the line being spoken in view while the list is open
  useEffect(() => {
    if (!open || current < 0) return;
    const el = list.current?.children[current] as HTMLElement | undefined;
    const box = list.current;
    if (el && box && (el.offsetTop < box.scrollTop || el.offsetTop > box.scrollTop + box.clientHeight - 40)) {
      box.scrollTo({ top: el.offsetTop - 40, behavior: "smooth" });
    }
  }, [current, open]);

  if (!cues.length) return null;
  return (
    <div className="rounded-xl border border-line bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-bold text-ink max-lg:min-h-11"
      >
        <span className="inline-flex items-center gap-2">
          <FileText size={15} className="text-brand" />
          {tt("Transcript", "ข้อความในวิดีโอ")}
          <span className="text-xs font-normal text-muted">
            {tt(`${cues.length} lines`, `${cues.length} ท่อน`)}
          </span>
        </span>
        <ChevronRight size={16} className={cn("text-muted transition-transform", open && "rotate-90")} />
      </button>
      <Expand open={open}>
        <ol ref={list} className="scroll-thin relative max-h-72 overflow-y-auto border-t border-line/70 px-2 py-2">
          {cues.map((c, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => time?.jump(c.startMs / 1000)}
                className={cn(
                  "flex w-full gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors",
                  i === current ? "bg-brand-tint text-ink" : "text-muted hover:bg-surface hover:text-ink",
                )}
              >
                <span className="w-10 shrink-0 font-mono text-xs leading-6 text-brand">{clock(c.startMs / 1000)}</span>
                <span className="leading-6">{i === cited ? <mark key={quote?.n} className="marker-text">{c.text}</mark> : c.text}</span>
              </button>
            </li>
          ))}
        </ol>
      </Expand>
    </div>
  );
}

function UploadedPdfPanel({ chapter, complete, place, here, onComplete, onAsk }: PanelProps) {
  const { lang } = useT();
  const finished = useRef(complete);
  return (
    <PdfReader
      url={chapter.mediaUrl ?? ""}
      title={pick(lang, chapter.titleEn, chapter.titleTh)}
      place={place}
      onAsk={onAsk}
      onPage={(page, pages, byHand) => {
        here.current = { page };
        // being taken to the last page by a citation is not having read it
        if (byHand && page >= pages && !finished.current) {
          finished.current = true;
          onComplete();
        }
      }}
    />
  );
}

/* ---------------------------------------------------------------- overlay */

function PanelHeader({
  course,
  chapter,
  index,
  right,
}: {
  course: PanelCourse;
  chapter: PlayerChapter;
  index: number;
  right: React.ReactNode;
}) {
  const { tt, lang } = useT();
  return (
    <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4 text-white">
      <div className="min-w-0">
        <p className="truncate text-sm font-bold">
          {pick(lang, course.titleEn, course.titleTh)}
        </p>
        <p className="truncate text-xs text-white/70">
          {tt("Chapter", "บทที่")} {index + 1} |{" "}
          {pick(lang, chapter.titleEn, chapter.titleTh)}
        </p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px]">
        {right}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ video */

function VideoPanel({ course, chapter, index, complete, onComplete, onEnd }: PanelProps) {
  const { tt } = useT();
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(complete ? 100 : 0);
  const timer = useRef<number | null>(null);
  const finished = useRef(complete);

  useEffect(() => {
    if (!playing) {
      if (timer.current) window.clearInterval(timer.current);
      timer.current = null;
      return;
    }
    timer.current = window.setInterval(() => {
      setPos((p) => Math.min(100, p + 2));
    }, 140);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
      timer.current = null;
    };
  }, [playing]);

  useEffect(() => {
    if (pos >= 100 && !finished.current) {
      finished.current = true;
      setPlaying(false);
      onComplete();
      onEnd();
    }
  }, [pos, onComplete, onEnd]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-ink">
      <div
        className={cn(
          "pointer-events-none absolute inset-0 bg-gradient-to-br opacity-30",
          coverClass(course.cover),
        )}
      />
      <button
        type="button"
        onClick={() => setPlaying((p) => !p)}
        aria-label={
          playing
            ? tt("Pause chapter", "หยุดชั่วคราว")
            : tt("Play chapter", "เล่นบทเรียน")
        }
        className="absolute inset-0 grid place-items-center"
      >
        <span className="grid size-20 place-items-center rounded-full bg-accent text-white shadow-xl transition-transform hover:scale-105 active:scale-95 lg:size-24">
          {playing ? (
            <Pause size={34} fill="currentColor" />
          ) : (
            <Play size={34} fill="currentColor" className="ml-1.5" />
          )}
        </span>
      </button>

      <PanelHeader
        course={course}
        chapter={chapter}
        index={index}
        right={
          <>
            <Clock size={12} /> {chapter.minutes} {tt("min", "นาที")}
          </>
        }
      />

      <div className="absolute inset-x-0 bottom-0 p-4">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-150"
            style={{ width: `${pos}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-white/70">
          <span>
            {playing
              ? tt("Playing…", "กำลังเล่น…")
              : pos >= 100
                ? tt("Finished", "ดูจบแล้ว")
                : tt("Paused", "หยุดชั่วคราว")}
          </span>
          <span>{Math.round(pos)}%</span>
        </div>
      </div>
    </div>
  );
}
