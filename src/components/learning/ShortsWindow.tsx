"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Maximize2, Play, Volume2, VolumeX } from "lucide-react";
import { IconSwap } from "@/components/ui";
import { pick } from "@/components/learning/model";
import type { ShortCard } from "@/components/learning/media-types";
import { recordShortProgress } from "@/server/learning-media";
import { useT } from "@/lib/i18n";
import { reducedMotion, rubberBand } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** How much of a short counts as watched. */
const WATCHED = 0.9;

/**
 * Shorts in a small window at the top of Learning: it plays by itself, without
 * sound, and scrolls clip by clip like the full feed, which a tap opens on the
 * clip on screen. Only the clip being watched has a video loaded, and it stops
 * when the window is scrolled out of view, so it costs nothing while ignored.
 */
export function ShortsWindow({ shorts, className }: { shorts: ShortCard[]; className?: string }) {
  const { tt, lang } = useT();
  const frame = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const goTo = useCallback(
    (index: number) => {
      const el = scroller.current;
      if (!el) return;
      if (index < 0 || index >= shorts.length) return rubberBand(el, index < 0 ? -1 : 1);
      el.scrollTo({ top: index * el.clientHeight, behavior: reducedMotion() ? "instant" : "smooth" });
    },
    [shorts.length],
  );

  const current = shorts[Math.min(active, shorts.length - 1)];
  if (!current) return null;
  const title = pick(lang, current.titleEn, current.titleTh);

  return (
    <section aria-label="Shorts" className={cn("flex gap-4", className)}>
      <div
        ref={frame}
        className="relative aspect-[9/16] w-[132px] shrink-0 overflow-hidden rounded-2xl bg-[#0b0b10] shadow-[0_10px_30px_-12px_rgba(11,11,16,.45)] sm:w-[156px]"
      >
        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.clientHeight) setActive(Math.round(el.scrollTop / el.clientHeight));
          }}
          className="h-full snap-y snap-mandatory overflow-y-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {shorts.map((s, i) => (
            <Clip
              key={s.id}
              short={s}
              title={pick(lang, s.titleEn, s.titleTh)}
              active={i === active}
              near={Math.abs(i - active) <= 1}
              playing={inView && i === active}
              muted={muted}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? tt("Turn sound on", "เปิดเสียง") : tt("Mute", "ปิดเสียง")}
          title={muted ? tt("Turn sound on", "เปิดเสียง") : tt("Mute", "ปิดเสียง")}
          className="absolute right-1.5 top-1.5 grid size-8 place-items-center rounded-full bg-black/45 text-white transition hover:bg-black/65 active:scale-90 max-lg:size-10"
        >
          <IconSwap on={muted} whenOn={<VolumeX size={15} />} whenOff={<Volume2 size={15} />} />
        </button>
      </div>

      {/* what is playing, and the way through for a mouse or a keyboard */}
      <div className="flex min-w-0 flex-1 flex-col justify-between py-1 lg:w-[150px] lg:flex-none">
        <div>
          <p className="text-lg font-bold leading-none text-ink">Shorts</p>
          <p className="mt-1.5 text-xs tabular-nums text-muted">
            {tt(`Clip ${active + 1} of ${shorts.length}`, `คลิปที่ ${active + 1} จาก ${shorts.length}`)}
          </p>
          <p key={current.id} className="animate-fade-up mt-3 line-clamp-4 text-sm font-semibold leading-snug text-ink">
            {title}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Step label={tt("Previous short", "คลิปก่อนหน้า")} disabled={active <= 0} onClick={() => goTo(active - 1)}>
            <ChevronUp size={18} />
          </Step>
          <Step
            label={tt("Next short", "คลิปถัดไป")}
            disabled={active >= shorts.length - 1}
            onClick={() => goTo(active + 1)}
          >
            <ChevronDown size={18} />
          </Step>
          <Link
            href={`/lms/shorts?s=${current.id}`}
            aria-label={tt("Open full screen", "ดูเต็มจอ")}
            title={tt("Open full screen", "ดูเต็มจอ")}
            className="grid size-9 place-items-center rounded-full border border-line text-ink transition hover:bg-surface active:scale-90 max-lg:size-11"
          >
            <Maximize2 size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}

function Step({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-full border border-line text-ink transition hover:bg-surface active:scale-90 disabled:opacity-35 disabled:hover:bg-transparent max-lg:size-11"
    >
      {children}
    </button>
  );
}

function Clip({
  short,
  title,
  active,
  near,
  playing,
  muted,
}: {
  short: ShortCard;
  title: string;
  active: boolean;
  near: boolean;
  playing: boolean;
  muted: boolean;
}) {
  const { tt } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const seen = useRef(false);
  const reported = useRef(short.completed);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.muted = muted;
    if (!playing) {
      v.pause();
      return;
    }
    // someone who asked for less motion presses play in the full feed instead
    if (reducedMotion()) {
      setStopped(true);
      return;
    }
    v.play()
      .then(() => {
        setStopped(false);
        if (seen.current) return;
        seen.current = true;
        void recordShortProgress({ shortId: short.id, completed: false }).catch(() => {});
      })
      // moving on before it started also lands here; only a refusal shows a play mark
      .catch((err: DOMException) => setStopped(err.name === "NotAllowedError"));
  }, [playing, muted, active, short.id]);

  const onTime = () => {
    const v = video.current;
    if (!v?.duration) return;
    const ratio = v.currentTime / v.duration;
    if (bar.current) bar.current.style.transform = `scaleX(${ratio})`;
    if (ratio >= WATCHED && !reported.current) {
      reported.current = true;
      recordShortProgress({ shortId: short.id, completed: true }).catch(() => {
        reported.current = false;
      });
    }
  };

  return (
    <Link
      href={`/lms/shorts?s=${short.id}`}
      aria-label={tt(`Open "${title}" full screen`, `ดู "${title}" เต็มจอ`)}
      tabIndex={active ? 0 : -1}
      className="relative block h-full snap-start snap-always overflow-hidden"
    >
      {near && short.posterUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={short.posterUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : null}
      {active ? (
        <video
          ref={video}
          src={short.videoUrl}
          poster={short.posterUrl ?? undefined}
          muted
          loop
          playsInline
          preload="metadata"
          onTimeUpdate={onTime}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
      {stopped ? (
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-11 place-items-center rounded-full bg-black/50 text-white">
            <Play size={18} fill="currentColor" className="ml-0.5" />
          </span>
        </span>
      ) : null}
      <span className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25">
        <span ref={bar} className="block h-full origin-left scale-x-0 bg-white" />
      </span>
    </Link>
  );
}
