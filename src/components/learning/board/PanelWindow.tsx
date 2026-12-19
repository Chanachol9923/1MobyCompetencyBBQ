"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Maximize, Maximize2, PanelBottom, PanelRight, PictureInPicture2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/*
 * The large window a tool of the lesson opens into: the whiteboard and Moby
 * (owner, 2026-12-18: "Moby, Large and Float like the note"). It stands beside
 * the lesson, or under it on an upright tablet or a phone, and the lesson makes
 * room, so the video is never covered; the edge between them can be pulled. It
 * can also float over the page or fill the screen, and it stays the way it was
 * left. Only one is open at a time.
 */

export type Mode = "beside" | "float" | "full";
/** `side` and `low` are the shares of the screen it takes beside or under the lesson. */
type Place = { mode: Mode; x: number; y: number; w: number; h: number; side: number; low: number };
/** Which edge of the screen it stands at while the lesson makes room for it. */
export type BoardEdge = "right" | "bottom" | null;
type Screen = { w: number; h: number; tall: boolean; modes: Mode[]; lift: number };

/** What the window hands to what is inside it: the bar to drag it by and the ways it can stand. */
export type Frame = {
  bar: { onPointerDown: (e: PointerEvent<HTMLElement>) => void };
  floating: boolean;
  tall: boolean;
  mode: Mode;
  modes: Mode[];
  setMode: (m: Mode) => void;
};

const MIN = { w: 420, h: 360 };
const GLIDE = "cubic-bezier(.22,.9,.28,1)";

export const kept = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
};
export const keep = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode, or no room left
  }
};

const look = (): Screen => {
  const [w, h] = [innerWidth, innerHeight];
  const v = window.visualViewport;
  return {
    w,
    h,
    tall: w < 900 || w < h,
    modes: w < 1024 || matchMedia("(pointer: coarse)").matches ? ["beside", "full"] : ["beside", "float", "full"],
    // the keyboard of a tablet comes up from below
    lift: v && v.scale < 1.05 ? Math.max(0, Math.round(h - v.height - v.offsetTop)) : 0,
  };
};
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b));

/** Where it stands exactly, whole on the screen whatever was asked for. */
function rectOf(p: Place, s: Screen) {
  if (p.mode === "full") return { left: 0, top: 0, width: s.w, height: s.h - s.lift };
  if (p.mode === "beside") {
    if (s.tall) {
      const height = Math.round(clamp(p.low * s.h, 300, s.h - 200));
      return { left: 0, top: Math.max(0, s.h - s.lift - height), width: s.w, height: Math.min(height, s.h - s.lift) };
    }
    const width = Math.round(clamp(p.side * s.w, 400, s.w - 400));
    return { left: s.w - width, top: 0, width, height: s.h - s.lift };
  }
  const width = clamp(p.w, MIN.w, s.w - 24);
  const height = clamp(p.h, MIN.h, s.h - 24);
  return { left: clamp(p.x, 12, s.w - width - 12), top: clamp(p.y, 12, s.h - height - 12), width, height };
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function PanelWindow({
  store,
  label,
  start,
  onClose,
  onEdge,
  children,
}: {
  /** where the way it was left is kept in the browser */
  store: string;
  label: string;
  /** how it opens, whatever way it was left: half the page beside the lesson, or floating */
  start?: "half" | "float";
  onClose: () => void;
  onEdge: (edge: BoardEdge) => void;
  /** what stands inside, given the window and a way to close it gently */
  children: (frame: Frame, close: () => void) => ReactNode;
}) {
  const [screen, setScreen] = useState<Screen | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [leaving, setLeaving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  /** where it was before the last change of place, to travel from */
  const was = useRef<DOMRect | null>(null);

  useEffect(() => {
    const s = look();
    const w = Math.min(820, Math.round(s.w * 0.56));
    const h = Math.min(640, s.h - 120);
    const p = { mode: "beside" as Mode, side: 0.48, low: 0.56, x: s.w - w - 24, y: s.h - h - 24, w, h, ...kept<Partial<Place>>(store) };
    setScreen(s);
    setPlace(
      start === "half"
        ? { ...p, mode: "beside", side: 0.5, low: 0.5 }
        : { ...p, mode: start === "float" && s.modes.includes("float") ? "float" : s.modes.includes(p.mode) ? p.mode : "beside" },
    );
    const fitted = () => {
      const next = look();
      setScreen(next);
      setPlace((v) => v && (next.modes.includes(v.mode) ? v : { ...v, mode: "beside" }));
    };
    addEventListener("resize", fitted);
    window.visualViewport?.addEventListener("resize", fitted);
    return () => {
      removeEventListener("resize", fitted);
      window.visualViewport?.removeEventListener("resize", fitted);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ready = Boolean(place && screen);
  const mode = place?.mode ?? null;
  const edge: BoardEdge = !ready || leaving || mode !== "beside" ? null : screen!.tall ? "bottom" : "right";
  const rect = ready ? rectOf(place!, screen!) : null;
  const room = edge === "right" ? rect!.width : edge === "bottom" ? rect!.height : 0;

  // the lesson makes room, at the same pace as the window comes in
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (edge) {
      root.dataset.board = edge;
      root.style.setProperty("--board", `${room}px`);
    } else delete root.dataset.board;
  }, [edge, room]);
  const told = useRef(onEdge);
  told.current = onEdge;
  useLayoutEffect(() => told.current(edge), [edge]);
  useEffect(() => {
    const opener = document.activeElement;
    return () => {
      delete document.documentElement.dataset.board;
      told.current(null);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  /* -------------------------------------------------------------- moving */

  const off = (): Keyframe =>
    mode === "beside"
      ? { transform: screen?.tall ? "translateY(102%)" : "translateX(102%)" }
      : { opacity: 0, transform: mode === "full" ? "translateY(28px) scale(.97)" : "translateY(20px) scale(.94)" };

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !ready) return;
    el.focus({ preventScroll: true });
    if (!calm()) el.animate([off(), { opacity: 1, transform: "none" }], { duration: 460, easing: GLIDE });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // from one way of standing to another: it travels there
  useLayoutEffect(() => {
    const el = box.current;
    const from = was.current;
    was.current = null;
    if (!el || !from || calm()) return;
    const to = el.getBoundingClientRect();
    el.animate(
      [
        { transformOrigin: "0 0", transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
        { transformOrigin: "0 0", transform: "none" },
      ],
      { duration: 400, easing: GLIDE },
    );
  }, [mode]);

  const close = () => {
    if (leaving) return;
    setLeaving(true);
    const el = box.current;
    if (!el || calm()) return onClose();
    const going = el.animate([{ opacity: 1, transform: "none" }, off()], { duration: 300, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
    going.onfinish = going.oncancel = onClose;
  };

  const setMode = (m: Mode) => {
    if (!place || m === place.mode) return;
    was.current = box.current?.getBoundingClientRect() ?? null;
    const next = { ...place, mode: m };
    setPlace(next);
    keep(store, next);
  };

  /** Follow the pointer until it is let go. */
  const follow = (e: PointerEvent<HTMLElement>, to: (from: Place, dx: number, dy: number) => Place) => {
    if (!place || !screen || e.button !== 0) return;
    // what is on the screen, not what was once asked for
    const r = rectOf(place, screen);
    const from = place.mode === "float" ? { ...place, x: r.left, y: r.top, w: r.width, h: r.height } : place;
    const { clientX, clientY, pointerId } = e;
    let last = from;
    const root = document.documentElement;
    root.dataset.boardPull = "";
    const move = (m: globalThis.PointerEvent) => {
      if (m.pointerId === pointerId) setPlace((last = to(from, m.clientX - clientX, m.clientY - clientY)));
    };
    const end = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
      delete root.dataset.boardPull;
      keep(store, last);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    e.preventDefault();
  };

  if (!place || !screen || !rect) return null;
  const floating = place.mode === "float";
  const frame: Frame = {
    bar: {
      onPointerDown: (e) => {
        if (!floating || (e.target as Element).closest("button")) return;
        follow(e, (p, dx, dy) => ({ ...p, x: p.x + dx, y: p.y + dy }));
      },
    },
    floating,
    tall: screen.tall,
    mode: place.mode,
    modes: screen.modes,
    setMode,
  };

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      className={cn(
        "fixed z-[46] flex flex-col bg-white text-ink outline-none",
        floating && "overflow-hidden rounded-2xl shadow-[0_0_0_1px_rgba(16,24,40,.10),0_10px_24px_rgba(16,24,40,.16),0_30px_70px_rgba(16,24,40,.22)]",
        place.mode === "beside" && (screen.tall ? "rounded-t-2xl shadow-[0_-8px_30px_rgba(16,24,40,.18)]" : "shadow-[-8px_0_30px_rgba(16,24,40,.12)]"),
      )}
      style={rect}
    >
      {place.mode === "beside" ? (
        <span
          aria-hidden
          onPointerDown={(e) =>
            follow(e, (p, dx, dy) =>
              screen.tall
                ? { ...p, low: clamp((rect.height - dy) / screen.h, 0.25, 0.85) }
                : { ...p, side: clamp((rect.width - dx) / screen.w, 0.25, 0.75) },
            )
          }
          className={cn(
            "group absolute z-40 grid touch-none place-items-center",
            screen.tall ? "inset-x-0 -top-2.5 h-5 cursor-row-resize" : "inset-y-0 -left-2.5 w-5 cursor-col-resize",
          )}
        >
          <span
            className={cn(
              "rounded-full bg-ink/25 transition-[background-color,scale] duration-200 group-hover:scale-110 group-hover:bg-brand",
              screen.tall ? "mt-1.5 h-[5px] w-11 translate-y-1" : "h-12 w-[5px]",
            )}
          />
        </span>
      ) : null}
      {children(frame, close)}
      {floating
        ? (["nw", "ne", "sw", "se"] as const).map((c) => (
            <span
              key={c}
              aria-hidden
              onPointerDown={(e) =>
                follow(e, (p, dx, dy) => {
                  const w = Math.max(MIN.w, p.w + (c[1] === "e" ? dx : -dx));
                  const h = Math.max(MIN.h, p.h + (c[0] === "s" ? dy : -dy));
                  return { ...p, w, h, x: c[1] === "w" ? p.x + p.w - w : p.x, y: c[0] === "n" ? p.y + p.h - h : p.y };
                })
              }
              className={cn(
                "absolute z-30 size-4 touch-none",
                c[0] === "n" ? "top-0" : "bottom-0",
                c[1] === "w" ? "left-0" : "right-0",
                c === "nw" || c === "se" ? "cursor-nwse-resize" : "cursor-nesw-resize",
              )}
            />
          ))
        : null}
    </div>,
    document.body,
  );
}

/** Beside the lesson, floating or full screen: the switch in the large window's head. Floating says its name and wears the brand (owner, 2026-12-18). */
export function ModeSwitch({ frame, label }: { frame: Frame; label: string }) {
  const { tt } = useT();
  return (
    <div className="mx-1 flex rounded-lg bg-surface p-0.5 ring-1 ring-brand/25" role="group" aria-label={label}>
      {frame.modes.map((m) => {
        const [Icon, name] = {
          beside: [frame.tall ? PanelBottom : PanelRight, frame.tall ? tt("Under the lesson", "ใต้บทเรียน") : tt("Beside the lesson", "ข้างบทเรียน")] as const,
          float: [PictureInPicture2, tt("Floating", "ลอย")] as const,
          full: [Maximize, tt("Full screen", "เต็มจอ")] as const,
        }[m];
        return (
          <button
            key={m}
            type="button"
            aria-pressed={frame.mode === m}
            aria-label={name}
            title={name}
            onClick={() => frame.setMode(m)}
            className={cn(
              "flex h-7 min-w-8 items-center justify-center gap-1.5 rounded-md text-muted transition-[background-color,color,box-shadow] duration-200 hover:text-ink pointer-coarse:h-9 pointer-coarse:min-w-10",
              m === "float" && "px-2.5 font-bold text-brand hover:text-brand-dark",
              frame.mode === m && (m === "float" ? "bg-brand text-white shadow-sm hover:text-white" : "bg-white text-ink shadow-sm"),
            )}
          >
            <Icon size={16} />
            {m === "float" ? <span className="text-xs">{name}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** On the small one in the column: a blue Float and an outlined Large, side by side (owner, 2026-12-18). */
export function GrowButtons({ onGrow }: { onGrow: (as?: "float") => void }) {
  const { tt } = useT();
  return (
    <>
      <button
        type="button"
        onClick={() => onGrow("float")}
        aria-label={tt("Floating", "ลอย")}
        className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-brand px-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-brand-dark pointer-coarse:h-10"
        title={tt("Float it over the page", "ให้ลอยบนหน้านี้")}
      >
        <PictureInPicture2 size={15} /> {tt("Float", "ลอย")}
      </button>
      <button
        type="button"
        onClick={() => onGrow()}
        aria-label={tt("Make it large", "ขยายใหญ่")}
        className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-brand px-2 text-xs font-bold text-brand transition-colors hover:bg-brand-tint pointer-coarse:h-10"
        title={tt("Make it large", "ขยายใหญ่")}
      >
        <Maximize2 size={15} /> {tt("Large", "ขยายใหญ่")}
      </button>
    </>
  );
}
