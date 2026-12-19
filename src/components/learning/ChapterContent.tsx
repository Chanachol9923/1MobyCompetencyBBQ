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
import type { PlayerChapter, PlayerItem } from "@/server/learning";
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
  /** the piece of the chapter that is open */
  item: PlayerItem;
  /** "Chapter 2", or "2.1" when the chapter holds more than one */
  number: string;
  complete: boolean;
  /** a moment, page or line of it that was asked for */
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
 * Renders one piece of a chapter's content by what it is. Mount with
 * `key={item.id}` so playback and page start afresh for each.
 *
 * Reaching the end of a video, the last page of a PDF or pressing "I have read
 * this" on a written document all call `onComplete`, which is the server action that
 * writes the `ItemProgress` row. The panel itself never records anything.
 */
export function ChapterContent(props: PanelProps) {
  const uploaded = Boolean(props.item.mediaUrl);
  if (props.item.kind === "PDF") return uploaded ? <UploadedPdfPanel {...props} /> : <WrittenPanel {...props} />;
  return uploaded ? <UploadedVideoPanel {...props} /> : <VideoPanel {...props} />;
}

/** What a piece of content is called: the chapter's own name while it is the only one in it. */
export const itemTitle = (lang: "en" | "th", chapter: PlayerChapter, item: PlayerItem) =>
  chapter.items.length > 1 ? pick(lang, item.titleEn, item.titleTh) : pick(lang, chapter.titleEn, chapter.titleTh);

/** Everything the open chapter holds, side by side under the player; any of them can be opened. */
export function ChapterItems({
  chapter,
  number,
  open,
  isDone,
  onOpen,
}: {
  chapter: PlayerChapter;
  /** the chapter's number */
  number: number;
  open: string;
  isDone: (itemId: string) => boolean;
  onOpen: (itemId: string) => void;
}) {
  const { tt, lang } = useT();
  const row = useRef<HTMLOListElement>(null);
  const seen = chapter.items.filter((i) => isDone(i.id)).length;
  // the open one is always in sight, without moving the page
  useEffect(() => {
    const box = row.current;
    const el = box?.querySelector<HTMLElement>('[aria-current="step"]')?.parentElement;
    if (box && el) box.scrollTo({ left: el.offsetLeft - box.offsetLeft - 24, behavior: "smooth" });
  }, [open]);
  return (
    <nav aria-label={tt("Content of this chapter", "เนื้อหาในบทนี้")}>
      <p className="mb-2 flex items-baseline gap-x-3 text-sm">
        <span className="min-w-0 truncate font-bold text-ink">
          {tt(`Chapter ${number}`, `บทที่ ${number}`)} · {pick(lang, chapter.titleEn, chapter.titleTh)}
        </span>
        <span className="shrink-0 tabular-nums text-muted">
          {tt(`${seen} of ${chapter.items.length} done`, `จบแล้ว ${seen} จาก ${chapter.items.length}`)}
        </span>
      </p>
      <ol ref={row} className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
        {chapter.items.map((it, i) => {
          const on = it.id === open;
          const done = isDone(it.id);
          const Icon = KIND_ICON[it.kind];
          return (
            <li key={it.id} className="shrink-0">
              <button
                type="button"
                aria-current={on ? "step" : undefined}
                onClick={() => onOpen(it.id)}
                className={cn(
                  "flex min-h-[52px] w-[230px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors",
                  on ? "border-ink bg-white shadow-sm" : "border-line bg-white/70 hover:border-line-2 hover:bg-white",
                )}
              >
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums",
                    done ? "bg-[#12a150] text-white" : on ? "bg-ink text-white" : "bg-surface text-ink",
                  )}
                >
                  {done ? <Check size={15} strokeWidth={3} /> : `${number}.${i + 1}`}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-sm text-ink", on ? "font-bold" : "font-medium")}>{pick(lang, it.titleEn, it.titleTh)}</span>
                  <span className="flex items-center gap-1 text-xs text-muted">
                    <Icon size={12} /> {tt(`${it.minutes} min`, `${it.minutes} นาที`)}
                    {done ? tt(" · done", " · จบแล้ว") : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** A document without a PDF: its text is the document, or its summary until there is more. */
function WrittenPanel({ chapter, item, complete, place, onComplete, onEnd, onAsk }: PanelProps) {
  const { tt, lang } = useT();
  const alone = chapter.items.length === 1;
  const blank = !alone && !item.bodyEn && !item.bodyTh ? tt("This document has no text yet.", "เอกสารนี้ยังไม่มีเนื้อหา") : null;
  return (
    <TextDocument
      title={itemTitle(lang, chapter, item)}
      // with other content beside it, the summary is the whole chapter's and stands under the lesson
      summary={alone && (chapter.summaryEn || chapter.summaryTh) ? pick(lang, chapter.summaryEn ?? "", chapter.summaryTh) : blank}
      body={item.bodyEn || item.bodyTh ? pick(lang, item.bodyEn ?? "", item.bodyTh) : null}
      points={!alone ? [] : lang === "th" && chapter.bulletsTh.length ? chapter.bulletsTh : chapter.bulletsEn}
      minutes={item.minutes}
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

function UploadedVideoPanel({ course, item, number, complete, place, here, onComplete, onEnd }: PanelProps) {
  const { tt, lang } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const finished = useRef(complete);
  const [now, setNow] = useState(0);
  const transcript = item.transcript;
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
          src={item.mediaUrl ?? undefined}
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
            {pick(lang, course.titleEn, course.titleTh)} · {number}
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
              <Clock size={12} /> {item.minutes} {tt("min", "นาที")}
            </span>
          </span>
        </div>
      </div>

      {transcript && cues.length ? <LessonTime itemId={item.id} now={now} jump={jump} /> : null}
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
type TimeDetail = { itemId: string; now: number; jump: (sec: number) => void };

function LessonTime({ itemId, now, jump }: TimeDetail) {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent<TimeDetail>(TIME_EVENT, { detail: { itemId, now, jump } }));
  });
  return null;
}

/** What is said in the video, line by line; the line playing now is lit, and any line plays from there. */
export function TranscriptList({ item, quote }: { item: PlayerItem; /** the line the assistant cited */ quote: PlaceRequest | null }) {
  const { tt } = useT();
  const [open, setOpen] = useState(true);
  const cues = item.transcript?.cues ?? [];
  const [time, setTime] = useState<TimeDetail | null>(null);
  const now = time?.now ?? -1;
  useEffect(() => {
    const onTime = (e: Event) => {
      const d = (e as CustomEvent<TimeDetail>).detail;
      if (d.itemId === item.id) setTime(d);
    };
    window.addEventListener(TIME_EVENT, onTime);
    return () => window.removeEventListener(TIME_EVENT, onTime);
  }, [item.id]);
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

function UploadedPdfPanel({ chapter, item, complete, place, here, onComplete, onAsk }: PanelProps) {
  const { lang } = useT();
  const finished = useRef(complete);
  return (
    <PdfReader
      url={item.mediaUrl ?? ""}
      title={itemTitle(lang, chapter, item)}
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
  title,
  number,
  right,
}: {
  course: PanelCourse;
  title: string;
  number: string;
  right: React.ReactNode;
}) {
  const { lang } = useT();
  return (
    <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4 text-white">
      <div className="min-w-0">
        <p className="truncate text-sm font-bold">
          {pick(lang, course.titleEn, course.titleTh)}
        </p>
        <p className="truncate text-xs text-white/70">
          {number} | {title}
        </p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px]">
        {right}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ video */

function VideoPanel({ course, chapter, item, number, complete, onComplete, onEnd }: PanelProps) {
  const { tt, lang } = useT();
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
            ? tt("Pause", "หยุดชั่วคราว")
            : tt("Play", "เล่นบทเรียน")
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
        title={itemTitle(lang, chapter, item)}
        number={number}
        right={
          <>
            <Clock size={12} /> {item.minutes} {tt("min", "นาที")}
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
