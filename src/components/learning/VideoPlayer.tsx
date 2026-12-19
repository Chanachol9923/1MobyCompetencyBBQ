"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
} from "react";
import {
  Captions,
  CaptionsOff,
  Check,
  Loader2,
  Lock,
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { IconSwap } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Watched } from "@/server/video-watch";
import { useCaptionsPref } from "./captions-pref";
import { clock } from "./lesson-place";

/**
 * The player of a lesson's video. Until it has been finished it cannot be
 * hurried (owner, 2026-12-20): the learner moves freely up to the furthest
 * moment they have played and never past it, and it plays at its own speed,
 * never faster. Once finished it is an ordinary player, speeds and all.
 *
 * Two places keep the rule, whatever did it, be it our own bar, a phone's own
 * full screen, a media key or a browser extension: `onSeeking` for a jump, and
 * `tooFar` for anything that runs ahead of the clock. `src/server/video-watch.ts`
 * keeps the furthest moment, and only a video played to its end counts there.
 */

const STEP = 5;
/** How often the place is saved while it plays. */
const SAVE_MS = 10_000;
/** The bar goes away when nothing is touched for this long. */
const IDLE_MS = 2600;
/** A video stops a moment short of the length its file claims. */
const END = 1;
/** Offered once the video has been finished; before that there is only its own. */
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const VOLUME_KEY = "1moby-volume";

/** Where each video was left in this visit: newer than what the page was loaded with. */
const visited = new Map<string, Watched>();

async function save(itemId: string, w: Watched): Promise<boolean> {
  try {
    const res = await fetch("/api/learn/watch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ itemId, ...w }),
      // the last one is sent while the page is being left
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

const byTouch = (e: { nativeEvent: Event }) => (e.nativeEvent as unknown as globalThis.PointerEvent).pointerType === "touch";

export type VideoPlayerHandle = {
  /** to a moment, and play; one not reached yet is refused with a word about it */
  go: (sec: number) => void;
  /** from wherever it was left */
  play: () => void;
};

type Props = {
  ref?: Ref<VideoPlayerHandle>;
  itemId: string;
  src: string;
  /** where they were, as the page was loaded */
  watch: Watched | null;
  /** finished once: every moment and every speed is open */
  complete: boolean;
  /** the address of its subtitles, once there are any */
  captionsSrc: string | null;
  /** it can be played */
  onReady?: () => void;
  onTime?: (now: number, reached: number) => void;
  /** how much of it was watched, 0 to 100, whenever that grows */
  onReach?: (percent: number) => void;
  /** all of it was played, and the server was told */
  onFinish: () => void;
  onEnd: () => void;
};

export function VideoPlayer({ ref, itemId, src, watch, complete, captionsSrc, onReady, onTime, onReach, onFinish, onEnd }: Props) {
  const { tt } = useT();
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  const start = visited.get(itemId) ?? watch;
  const reached = useRef(start?.reachedSec ?? 0);
  const free = useRef(complete);
  useEffect(() => {
    free.current = complete;
  }, [complete]);
  const [menu, setMenu] = useState(false);
  const [speed, setSpeed] = useState(1);
  /** when the picture was last seen to move, to tell playing from skipping */
  const seen = useRef(0);
  const told = useRef(-1);
  const finishing = useRef(false);

  const [length, setLength] = useState(start?.durationSec ?? 0);
  const [now, setNow] = useState(0);
  const [front, setFront] = useState(start?.reachedSec ?? 0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [broken, setBroken] = useState(false);
  const [full, setFull] = useState(false);
  const [awake, setAwake] = useState(true);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [note, setNote] = useState<{ text: string; locked: boolean; n: number } | null>(null);
  const [nudge, setNudge] = useState<{ by: number; n: number } | null>(null);
  const [line, setLine] = useState("");
  const [captions, setCaptions] = useCaptionsPref();
  /** where the pointer is over the bar, in seconds */
  const [hover, setHover] = useState<number | null>(null);

  /** the last moment that may be gone to */
  const limit = useCallback(() => {
    const d = video.current?.duration || 0;
    return free.current || reached.current >= d - END ? d : Math.min(reached.current, d);
  }, []);
  /** Further on than it can have played since it was last seen: somebody is hurrying it. */
  const tooFar = (v: HTMLVideoElement) => {
    if (free.current) return false;
    const since = seen.current ? (performance.now() - seen.current) / 1000 : 0;
    return v.currentTime > limit() + since * 1.1 + 0.5;
  };
  const holdBack = (v: HTMLVideoElement) => {
    v.currentTime = limit();
    sayLocked();
  };

  const say = useCallback((text: string, locked = false) => setNote({ text, locked, n: Date.now() }), []);
  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), 2800);
    return () => window.clearTimeout(t);
  }, [note]);
  const sayLocked = useCallback(
    () =>
      say(
        reached.current < 1
          ? tt("This video cannot be skipped. Watch it from the start.", "วิดีโอนี้ข้ามไม่ได้ เริ่มดูตั้งแต่ต้นนะ")
          : tt(
              `You have watched up to ${clock(reached.current)}. Keep watching to go further.`,
              `คุณดูถึง ${clock(reached.current)} ดูต่อจากตรงนี้ก่อน แล้วค่อยไปช่วงหลัง`,
            ),
        true,
      ),
    [say, tt],
  );

  /* ------------------------------------------------------- drawing the bar */

  // the bar is moved by hand on every frame, so that it glides instead of
  // stepping four times a second, and the page is not drawn again for it
  const paint = useCallback(() => {
    const v = video.current;
    const el = bar.current;
    if (!v || !el || !v.duration) return;
    el.style.setProperty("--at", String(Math.min(1, v.currentTime / v.duration)));
    el.style.setProperty("--reach", String(Math.min(1, limit() / v.duration)));
  }, [limit]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      paint();
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [playing, paint]);
  useEffect(paint, [complete, length, now, paint]);

  /* --------------------------------------------------- keeping their place */

  /** Where they are, remembered here at once; false when there is nothing to tell. */
  const placeOf = useCallback(
    (v: HTMLVideoElement | null): Watched | null => {
      if (!v?.duration) return null;
      const w = { reachedSec: Math.min(reached.current, v.duration), lastSec: v.currentTime, durationSec: v.duration };
      visited.set(itemId, w);
      return w;
    },
    [itemId],
  );
  const keep = useCallback(
    async (v = video.current) => {
      const w = placeOf(v);
      return w ? save(itemId, w) : false;
    },
    [itemId, placeOf],
  );

  const settle = useRef(0);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => void keep(), SAVE_MS);
    return () => window.clearInterval(t);
  }, [playing, keep]);
  useEffect(() => {
    const v = video.current;
    const leaving = () => {
      if (document.visibilityState === "hidden") void keep(v);
    };
    document.addEventListener("visibilitychange", leaving);
    return () => {
      document.removeEventListener("visibilitychange", leaving);
      window.clearTimeout(settle.current);
      // another lesson is being opened
      void keep(v);
    };
  }, [keep]);

  const finish = useCallback(async () => {
    if (finishing.current) return;
    if (free.current) return void keep();
    finishing.current = true;
    // the server has to know it was played before it is asked to call it finished
    for (let go = 0; go < 3 && !(await keep()); go++) await new Promise((r) => window.setTimeout(r, 1500));
    finishing.current = false;
    onFinish();
  }, [keep, onFinish]);

  const reach = (sec: number, of: number) => {
    if (sec > reached.current) reached.current = sec;
    setFront(reached.current);
    const percent = of ? Math.min(100, Math.floor((reached.current / of) * 100)) : 0;
    if (percent === told.current) return;
    told.current = percent;
    onReach?.(percent);
  };

  /** The file is known: back to where they were. */
  const opened = (v: HTMLVideoElement) => {
    setBroken(false);
    setLength(v.duration);
    // kept as played to its end
    if (start && start.durationSec > 0 && start.reachedSec >= start.durationSec - END) reached.current = v.duration;
    // unless that was the very end
    const last = Math.min(start?.lastSec ?? 0, free.current ? v.duration : reached.current);
    const back = last > 3 && last < v.duration - 3;
    if (back) {
      v.currentTime = last;
      setNow(last);
      say(tt(`Continuing from ${clock(last)}`, `ดูต่อจาก ${clock(last)}`));
    }
    reach(0, v.duration);
    paint();
    if (!free.current) {
      // played through before, but the last word never reached the server
      if (reached.current >= v.duration - END) void finish();
      // the first save also starts the server's clock
      else void save(itemId, { reachedSec: reached.current, lastSec: back ? last : 0, durationSec: v.duration });
    }
    onReady?.();
  };
  useEffect(() => {
    // the browser may have read the file before the page was listening
    const v = video.current;
    if (v?.error) setBroken(true);
    else if (v && v.readyState >= 1) opened(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* -------------------------------------------------------------- controls */

  const play = useCallback(() => void video.current?.play().catch(() => {}), []);
  const toggle = () => {
    if (video.current?.paused) play();
    else video.current?.pause();
  };

  /** To a moment, or as near to it as has been reached. False when it was held back. */
  const seek = useCallback(
    (sec: number) => {
      const v = video.current;
      if (!v?.duration) return true;
      const max = limit();
      const to = Math.max(0, Math.min(sec, max));
      v.currentTime = to;
      setNow(to);
      if (to < v.duration - 0.1) setEnded(false);
      return sec <= max + 0.5;
    },
    [limit],
  );
  const step = (by: number) => {
    const at = video.current?.currentTime ?? 0;
    const ok = seek(at + by);
    // at the very front there is nowhere to go, and that is worth a word
    if (!ok && limit() - at < 1 && limit() < (video.current?.duration ?? 0)) return sayLocked();
    setNudge((n) => ({ by, n: (n?.n ?? 0) + 1 }));
  };

  useImperativeHandle(
    ref,
    () => ({
      go: (sec) => {
        if (sec > limit() + 0.5) return sayLocked();
        seek(sec);
        play();
      },
      play,
    }),
    [limit, seek, play, sayLocked],
  );

  const setRate = (r: number) => {
    setSpeed(r);
    setMenu(false);
    if (video.current) video.current.playbackRate = r;
  };
  const loud = (v: number, off: boolean) => {
    setVolume(v);
    setMuted(off);
    if (video.current) {
      video.current.volume = v;
      video.current.muted = off;
    }
    try {
      localStorage.setItem(VOLUME_KEY, JSON.stringify({ v, off }));
    } catch {
      // private mode: it lasts until the page is left
    }
  };
  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(VOLUME_KEY) ?? "null") as { v: number; off: boolean } | null;
      if (!kept || typeof kept.v !== "number" || !video.current) return;
      const v = Math.max(0, Math.min(1, kept.v));
      setVolume(v);
      setMuted(kept.off === true);
      video.current.volume = v;
      video.current.muted = kept.off === true;
    } catch {
      // nothing kept, or nothing readable
    }
  }, []);

  const fullScreen = () => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (box.current?.requestFullscreen) return void box.current.requestFullscreen().catch(() => {});
    // an iPhone has only its own full screen; what may not be skipped is held back there too
    (video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.();
  };
  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement !== null && document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  /* ------------------------------------------------------------- subtitles */

  // drawn by the page and not by the browser, so that they step above the bar
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let on: TextTrack | null = null;
    const cue = () => setLine((on?.activeCues?.[0] as VTTCue | undefined)?.text ?? "");
    const take = () => {
      const t = v.textTracks[0];
      if (!t || t === on) return;
      on = t;
      on.mode = "hidden";
      on.addEventListener("cuechange", cue);
      cue();
    };
    // an iPhone's own full screen shows the browser's subtitles, not ours
    const own = () => {
      if (on) on.mode = captions ? "showing" : "hidden";
    };
    const ours = () => {
      if (on) on.mode = "hidden";
    };
    take();
    v.textTracks.addEventListener("addtrack", take);
    v.addEventListener("webkitbeginfullscreen", own);
    v.addEventListener("webkitendfullscreen", ours);
    return () => {
      on?.removeEventListener("cuechange", cue);
      v.textTracks.removeEventListener("addtrack", take);
      v.removeEventListener("webkitbeginfullscreen", own);
      v.removeEventListener("webkitendfullscreen", ours);
    };
  }, [captionsSrc, captions]);

  /* ------------------------------------------------- the bar comes and goes */

  const idle = useRef(0);
  const wake = () => {
    setAwake(true);
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => setAwake(false), IDLE_MS);
  };
  useEffect(() => () => window.clearTimeout(idle.current), []);
  const shown = awake || !playing || menu || hover !== null;

  // a spinner only for a wait long enough to wonder about
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return setSlow(false);
    const t = window.setTimeout(() => setSlow(true), 300);
    return () => window.clearTimeout(t);
  }, [waiting]);
  const spinning = slow && playing;

  const onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const on = e.target as HTMLElement;
    // a letter goes by its place on the keyboard, so that a Thai one works too
    const k = e.code.startsWith("Key") ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
    // a button answers its own press, and the volume its own arrows
    if ((k === " " || k === "enter") && on.closest("button")) return;
    if (k.startsWith("arrow") && on.tagName === "INPUT") return;
    if (k === " " || k === "k") toggle();
    else if (k === "arrowleft" || k === "j") step(-STEP);
    else if (k === "arrowright" || k === "l") step(STEP);
    else if (k === "home") seek(0);
    else if (k === "end") seek(limit());
    else if (k === "m") loud(volume, !muted);
    else if (k === "f") fullScreen();
    else if (k === "c" && captionsSrc) setCaptions(!captions);
    else if (k === "escape" && menu) setMenu(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
    wake();
  };

  /* --------------------------------------------------- the bar under a hand */

  const dragging = useRef(false);
  /** said once for every time the bar is taken hold of */
  const held = useRef(false);
  const secAt = (e: PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (video.current?.duration || length);
  };
  const drag = (e: PointerEvent) => {
    const to = secAt(e);
    setHover(to);
    if (!seek(to) && !held.current) {
      held.current = true;
      sayLocked();
    }
  };
  const letGo = () => {
    dragging.current = false;
    setHover(null);
    wake();
  };
  /** all of it was played: nothing left to hold back */
  const whole = complete || (length > 0 && front >= length - END);
  const overLocked = hover !== null && !whole && hover > front + 0.5;
  const behind = !whole && front - now > 3;

  const tool =
    "grid size-9 shrink-0 place-items-center rounded-lg text-white transition-[background-color,transform] duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-white pointer-coarse:size-11 [@media(hover:hover)]:hover:bg-white/15";
  const frontWord = tt(`Go to where you got to, ${clock(front)}`, `ไปจุดที่ดูถึง ${clock(front)}`);
  const goFront = () => {
    seek(limit());
    play();
  };
  const playWord = playing ? tt("Pause", "หยุดชั่วคราว") : ended ? tt("Watch again", "ดูอีกครั้ง") : tt("Play", "เล่น");

  return (
    <div
      ref={box}
      role="group"
      aria-label={tt("Video player", "เครื่องเล่นวิดีโอ")}
      tabIndex={-1}
      onKeyDown={onKey}
      onPointerMove={(e) => e.pointerType === "mouse" && wake()}
      onPointerLeave={(e) => e.pointerType === "mouse" && setAwake(false)}
      onFocus={wake}
      className={cn(
        "@container relative w-full select-none overflow-hidden bg-black text-white outline-none",
        full ? "h-full" : "aspect-video",
        !shown && "cursor-none",
      )}
    >
      <video
        ref={video}
        src={src}
        playsInline
        disableRemotePlayback
        preload="metadata"
        className="absolute inset-0 size-full object-contain"
        onLoadedMetadata={(e) => opened(e.currentTarget)}
        onSeeking={(e) => {
          const v = e.currentTarget;
          // whatever did it, nobody gets past what they have played
          if (v.currentTime > limit() + 0.3) holdBack(v);
        }}
        onSeeked={(e) => {
          seen.current = performance.now();
          setNow(e.currentTarget.currentTime);
          paint();
          // moved while it stands still: nothing else would keep it
          window.clearTimeout(settle.current);
          if (e.currentTarget.paused) settle.current = window.setTimeout(() => void keep(), 600);
        }}
        onRateChange={(e) => {
          // never faster than it was made, until it has been finished
          if (!free.current && e.currentTarget.playbackRate > 1) e.currentTarget.playbackRate = 1;
          else setSpeed(e.currentTarget.playbackRate);
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (v.seeking) return;
          if (tooFar(v)) return holdBack(v);
          // only playing moves the furthest moment on
          if (!v.paused) {
            seen.current = performance.now();
            reach(v.currentTime, v.duration);
          }
          setNow(v.currentTime);
          onTime?.(v.currentTime, limit());
        }}
        onPlay={() => {
          seen.current = performance.now();
          setPlaying(true);
          setEnded(false);
          wake();
        }}
        onPause={() => {
          setPlaying(false);
          void keep();
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => {
          seen.current = performance.now();
          setWaiting(false);
        }}
        onCanPlay={() => setWaiting(false)}
        onError={() => setBroken(true)}
        onEnded={(e) => {
          const v = e.currentTarget;
          if (tooFar(v)) return holdBack(v);
          reach(v.duration, v.duration);
          setPlaying(false);
          setEnded(true);
          void finish();
          onEnd();
        }}
      >
        {captionsSrc ? <track kind="subtitles" src={captionsSrc} srcLang="th" label="ไทย" /> : null}
        {tt("Your browser cannot play this video.", "เบราว์เซอร์ของคุณเล่นวิดีโอนี้ไม่ได้")}
      </video>

      {/* the picture itself: a click plays or pauses, a tap brings the bar */}
      <div
        aria-hidden
        className="absolute inset-0"
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (menu) return setMenu(false);
          box.current?.focus({ preventScroll: true });
          if (!byTouch(e)) toggle();
          else if (shown && playing) setAwake(false);
          else wake();
        }}
        onDoubleClick={(e) => !byTouch(e) && fullScreen()}
      />

      {/* subtitles step up when the bar is there */}
      {captions && line ? (
        <p
          className={cn(
            "pointer-events-none absolute inset-x-4 bottom-[5%] text-center transition-transform duration-200 ease-out",
            // on a phone the buttons in the middle need that room
            shown && "-translate-y-14 @max-lg:hidden",
          )}
        >
          <span className="whitespace-pre-line rounded-md bg-black/65 box-decoration-clone px-2 py-1 text-[clamp(13px,2.6cqw,32px)] leading-[1.75]">{line}</span>
        </p>
      ) : null}

      {/* a step back or forward is answered on the side it went */}
      {nudge ? (
        <span
          key={nudge.n}
          aria-hidden
          className={cn(
            "player-nudge pointer-events-none absolute top-1/2 -mt-5 grid h-10 min-w-16 place-items-center rounded-full bg-black/60 px-4 text-sm font-bold tabular-nums pointer-coarse:hidden",
            nudge.by < 0 ? "left-[18%]" : "right-[18%]",
          )}
        >
          {nudge.by < 0 ? "−" : "+"}
          {Math.abs(nudge.by)}
        </span>
      ) : null}

      {/* the middle: play, and on a phone the two steps beside it */}
      <div
        inert={!shown || broken || spinning}
        className={cn(
          "pointer-events-none absolute inset-0 flex items-center justify-center gap-8 transition-opacity duration-200 max-sm:pb-4",
          shown && !broken && !spinning ? "opacity-100" : "opacity-0",
        )}
      >
        <MidStep by={-STEP} label={tt("Back 5 seconds", "ย้อนกลับ 5 วินาที")} onClick={() => (wake(), step(-STEP))} />
        <button
          type="button"
          aria-label={playWord}
          onClick={toggle}
          className={cn(
            "pointer-events-auto grid size-14 place-items-center rounded-full bg-[#006bff] text-white shadow-lg transition-[opacity,transform,background-color] duration-200 ease-out active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white @2xl:size-20 [@media(hover:hover)]:hover:scale-105",
            // with a mouse the picture is the button while it plays
            playing && "pointer-fine:pointer-events-none pointer-fine:invisible pointer-fine:scale-75 pointer-fine:opacity-0 pointer-coarse:bg-black/60",
          )}
        >
          {ended ? (
            <RotateCcw size={28} />
          ) : (
            <IconSwap
              on={playing}
              whenOn={<Pause size={30} fill="currentColor" strokeWidth={0} />}
              whenOff={<Play size={30} fill="currentColor" strokeWidth={0} className="ml-1" />}
            />
          )}
        </button>
        {/* no way forward until all of it was seen; its place is kept so that play stays in the middle */}
        <MidStep by={STEP} hidden={!whole} label={tt("Forward 5 seconds", "ไปข้างหน้า 5 วินาที")} onClick={() => (wake(), step(STEP))} />
      </div>
      {spinning ? (
        <span role="status" aria-label={tt("Loading", "กำลังโหลด")} className="pointer-events-none absolute inset-0 grid place-items-center">
          <Loader2 size={44} className="animate-spin text-white/90" />
        </span>
      ) : null}

      {/* one quiet word about where they are, or why it did not go further */}
      <div aria-live="polite" className="pointer-events-none absolute inset-x-3 top-3 flex justify-center">
        {note ? (
          <span
            key={note.n}
            className="player-note inline-flex items-center gap-2 rounded-2xl bg-black/75 px-4 py-2 text-[13px] font-medium leading-snug"
          >
            {note.locked ? <Lock size={14} className="shrink-0 text-[#faa21b]" /> : null}
            {note.text}
          </span>
        ) : null}
      </div>

      {broken ? (
        <div className="absolute inset-0 grid place-content-center justify-items-center gap-2 bg-[#1c1e29] px-6 text-center">
          <p className="text-sm font-bold">{tt("The video did not load", "โหลดวิดีโอไม่ได้")}</p>
          <p className="max-w-sm text-xs leading-relaxed text-white/70">
            {tt(
              "Check your connection and try again. If it still fails, use “Report a problem” in the menu.",
              "เช็กอินเทอร์เน็ตแล้วลองอีกครั้ง ถ้ายังไม่ได้ กด “แจ้งปัญหา” ในเมนู",
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              setBroken(false);
              // it comes back where it was
              video.current?.load();
            }}
            className="mt-1 inline-flex min-h-10 items-center gap-2 rounded-lg bg-white/15 px-4 text-sm font-medium transition-colors hover:bg-white/25"
          >
            <RefreshCw size={15} /> {tt("Try again", "ลองอีกครั้ง")}
          </button>
        </div>
      ) : null}

      {/* ------------------------------------------------------------ the bar */}
      <div
        inert={!shown || broken}
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 via-black/45 to-transparent px-3 pb-1 pt-10 transition-opacity duration-200 ease-out *:pointer-events-auto @2xl:px-4 @2xl:pb-2",
          shown && !broken ? "opacity-100" : "opacity-0",
        )}
      >
        {behind ? (
          <button
            type="button"
            onClick={goFront}
            className="player-note mb-1 ml-auto hidden min-h-8 items-center gap-1.5 rounded-full bg-black/60 px-3 text-xs font-medium ring-1 ring-white/25 transition-colors hover:bg-black/80 @2xl:flex pointer-coarse:min-h-10"
          >
            <SkipForward size={13} /> {frontWord}
          </button>
        ) : null}

        <div
          ref={bar}
          role="slider"
          tabIndex={0}
          aria-label={tt("Place in the video", "ตำแหน่งในวิดีโอ")}
          aria-valuemin={0}
          aria-valuemax={Math.round(length)}
          aria-valuenow={Math.round(now)}
          aria-valuetext={
            whole
              ? tt(`${clock(now)} of ${clock(length)}`, `${clock(now)} จาก ${clock(length)}`)
              : tt(`${clock(now)} of ${clock(length)}, watched up to ${clock(front)}`, `${clock(now)} จาก ${clock(length)} ดูถึง ${clock(front)}`)
          }
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            dragging.current = true;
            held.current = false;
            drag(e);
          }}
          onPointerMove={(e) => {
            if (dragging.current) drag(e);
            else if (e.pointerType === "mouse") setHover(secAt(e));
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onPointerLeave={() => !dragging.current && setHover(null)}
          className={cn(
            "player-bar relative h-6 touch-none rounded outline-none pointer-coarse:h-9",
            overLocked ? "cursor-not-allowed" : "cursor-pointer",
          )}
        >
          <span className="player-rail">
            <i className="player-reach" />
            <i className="player-at" />
          </span>
          {!whole && length ? <span aria-hidden className="player-edge" /> : null}
          <span aria-hidden className="player-knob" />
          {hover !== null && length ? (
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-full mb-0.5 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-md bg-black/85 px-2 py-1 text-xs font-medium tabular-nums"
              style={{ left: `clamp(1.75rem, ${(hover / length) * 100}%, calc(100% - 1.75rem))` }}
            >
              {overLocked ? <Lock size={11} className="text-[#faa21b]" /> : null}
              {clock(hover)}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-0.5 @2xl:gap-1">
          <button type="button" onClick={toggle} title={`${playWord} (Space)`} aria-label={playWord} className={tool}>
            <IconSwap
              on={playing}
              whenOn={<Pause size={20} fill="currentColor" strokeWidth={0} />}
              whenOff={<Play size={20} fill="currentColor" strokeWidth={0} />}
            />
          </button>
          <BarStep by={-STEP} className={tool} label={tt("Back 5 seconds (←)", "ย้อนกลับ 5 วินาที (←)")} onClick={() => step(-STEP)} />
          {whole ? <BarStep by={STEP} className={tool} label={tt("Forward 5 seconds (→)", "ไปข้างหน้า 5 วินาที (→)")} onClick={() => step(STEP)} /> : null}
          <button
            type="button"
            onClick={() => loud(volume || 1, !(muted || volume === 0))}
            aria-label={muted ? tt("Sound on", "เปิดเสียง") : tt("Mute", "ปิดเสียง")}
            title={muted ? tt("Sound on (M)", "เปิดเสียง (M)") : tt("Mute (M)", "ปิดเสียง (M)")}
            // a phone has its own buttons for this
            className={cn(tool, !muted && "pointer-coarse:hidden")}
          >
            <IconSwap on={muted || volume === 0} whenOn={<VolumeX size={19} />} whenOff={<Volume2 size={19} />} />
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => loud(Number(e.target.value), Number(e.target.value) === 0)}
            aria-label={tt("Volume", "ระดับเสียง")}
            className="player-volume hidden w-16 shrink-0 @xl:block pointer-coarse:hidden"
            style={{ "--v": muted ? 0 : volume } as CSSProperties}
          />
          <span className="ml-1.5 whitespace-nowrap text-xs font-medium tabular-nums @2xl:text-[13px]">
            {clock(now)} <span className="text-white/65">/ {clock(length)}</span>
          </span>
          {/* the same, short, where there is no room for the words */}
          {behind ? (
            <button type="button" onClick={goFront} aria-label={frontWord} title={frontWord} className={cn(tool, "w-auto gap-1 px-2 text-xs font-medium tabular-nums pointer-coarse:w-auto", "flex @2xl:hidden")}>
              <SkipForward size={15} /> {clock(front)}
            </button>
          ) : null}

          <span className="ml-auto flex items-center gap-0.5 @2xl:gap-1">
            {captionsSrc ? (
              <button
                type="button"
                onClick={() => setCaptions(!captions)}
                aria-pressed={captions}
                aria-label={tt("Subtitles", "คำบรรยาย")}
                title={captions ? tt("Hide subtitles (C)", "ปิดคำบรรยาย (C)") : tt("Show subtitles (C)", "เปิดคำบรรยาย (C)")}
                className={cn(tool, !captions && "text-white/60")}
              >
                <IconSwap on={captions} whenOn={<Captions size={20} />} whenOff={<CaptionsOff size={20} />} />
              </button>
            ) : null}
            {complete ? (
              <SpeedMenu
                open={menu}
                setOpen={setMenu}
                speed={speed}
                speeds={SPEEDS}
                onPick={setRate}
                className={tool}
                label={tt("Speed", "ความเร็ว")}
                normal={tt("Normal", "ปกติ")}
              />
            ) : null}
            <button
              type="button"
              onClick={fullScreen}
              aria-label={full ? tt("Leave full screen", "ออกจากเต็มจอ") : tt("Full screen", "เต็มจอ")}
              title={full ? tt("Leave full screen (F)", "ออกจากเต็มจอ (F)") : tt("Full screen (F)", "เต็มจอ (F)")}
              className={tool}
            >
              <IconSwap on={full} whenOn={<Minimize size={19} />} whenOff={<Maximize size={19} />} />
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}

/** The round arrow with its seconds inside. */
function StepIcon({ by, size }: { by: number; size: number }) {
  const Icon = by < 0 ? RotateCcw : RotateCw;
  return (
    <span aria-hidden className="relative grid place-items-center">
      <Icon size={size} strokeWidth={1.75} />
      <span className="absolute font-bold leading-none" style={{ fontSize: size * 0.4, paddingTop: size * 0.05 }}>
        {Math.abs(by)}
      </span>
    </span>
  );
}

function BarStep({ by, label, className, onClick }: { by: number; label: string; className: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className={cn(className, "pointer-coarse:hidden")}>
      <StepIcon by={by} size={23} />
    </button>
  );
}

/** Big enough for a thumb, on either side of play. */
function MidStep({ by, label, hidden, onClick }: { by: number; label: string; hidden?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "pointer-events-auto hidden size-12 place-items-center rounded-full bg-black/60 transition-transform active:scale-95 pointer-coarse:grid",
        hidden && "invisible",
      )}
    >
      <StepIcon by={by} size={27} />
    </button>
  );
}

function SpeedMenu({
  open,
  setOpen,
  speed,
  speeds,
  onPick,
  className,
  label,
  normal,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  speed: number;
  speeds: number[];
  onPick: (speed: number) => void;
  className: string;
  label: string;
  normal: string;
}) {
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: globalThis.PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, setOpen]);
  return (
    <span ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label} ${speed}x`}
        title={label}
        onClick={() => setOpen(!open)}
        className={cn(className, "w-auto min-w-9 px-1.5 text-[13px] font-bold tabular-nums pointer-coarse:w-auto pointer-coarse:min-w-11")}
      >
        {speed}x
      </button>
      <span
        role="menu"
        aria-label={label}
        inert={!open}
        className={cn(
          "absolute bottom-full right-0 mb-1 flex w-32 origin-bottom-right flex-col rounded-xl bg-[#1c1e29] p-1 shadow-xl ring-1 ring-white/10 transition-[opacity,transform] duration-150 ease-out",
          // a phone's video is lower than the list: there it lies down
          "@max-md:w-auto @max-md:flex-row",
          open ? "opacity-100" : "pointer-events-none scale-95 opacity-0",
        )}
      >
        {speeds.map((s) => (
          <button
            key={s}
            type="button"
            role="menuitemradio"
            aria-checked={s === speed}
            onClick={() => onPick(s)}
            className={cn(
              "flex min-h-8 items-center justify-between gap-1.5 whitespace-nowrap rounded-lg px-3 text-left text-[13px] tabular-nums transition-colors hover:bg-white/10 focus-visible:bg-white/15 focus-visible:outline-none pointer-coarse:min-h-11",
              s === speed && "font-bold",
            )}
          >
            {s === 1 ? normal : `${s}x`}
            {s === speed ? <Check size={14} /> : null}
          </button>
        ))}
      </span>
    </span>
  );
}
