"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Download,
  FileText,
  FolderOpen,
  Grid3x3,
  ImageDown,
  Loader2,
  Maximize,
  PanelBottom,
  PanelRight,
  PictureInPicture2,
  Plus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatDateLocale } from "@/lib/datetime";
import { listBoards, openBoard, saveBoardPage, type BoardRow, type OpenedBoard } from "@/server/whiteboard";
import { asFileName, handsOver, save, share } from "../take-away";
import { Dock, FIRST_KIT, holdOf, SIZES, type Kit, type Tool } from "./Dock";
import { boardPdf, groundOf, pagePng, type Ground } from "./export";
import { BLANK_H, MAX_BOARD_PAGES, moved, newId, PAPERS, type Item, type Paper } from "./model";
import { restyled, Surface, type Eye } from "./Surface";

/* ----------------------------------------------------- the window itself */

type Mode = "beside" | "float" | "full";
/** `side` and `low` are the shares of the screen it takes beside or under the lesson. */
type Place = { mode: Mode; x: number; y: number; w: number; h: number; side: number; low: number };
/** Which edge of the screen it stands at while the lesson makes room for it. */
export type BoardEdge = "right" | "bottom" | null;
type Screen = { w: number; h: number; tall: boolean; modes: Mode[]; lift: number };

const PLACE = "1moby-board-place";
const KIT = "1moby-board-kit";
const MIN = { w: 420, h: 360 };
const GLIDE = "cubic-bezier(.22,.9,.28,1)";

const kept = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
};
const keep = (key: string, value: unknown) => {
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

type Frame = {
  bar: { onPointerDown: (e: PointerEvent<HTMLElement>) => void };
  floating: boolean;
  tall: boolean;
  mode: Mode;
  modes: Mode[];
  setMode: (m: Mode) => void;
};

/**
 * A whiteboard to write on while the lesson goes on. It opens beside the lesson,
 * or under it on an upright tablet or a phone, and the lesson makes room, so
 * the video is never covered. The edge between them can be pulled. It can also
 * float over the page or fill the screen, and it stays the way it was left.
 */
export function Whiteboard({
  boardKey,
  onClose,
  onSaved,
  onEdge,
}: {
  boardKey: string;
  onClose: () => void;
  onSaved: (key: string) => void;
  onEdge: (edge: BoardEdge) => void;
}) {
  const { tt } = useT();
  const [key, setKey] = useState(boardKey);
  useEffect(() => setKey(boardKey), [boardKey]);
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
    const p = { mode: "beside" as Mode, side: 0.48, low: 0.56, x: s.w - w - 24, y: s.h - h - 24, w, h, ...kept<Partial<Place>>(PLACE) };
    setScreen(s);
    setPlace({ ...p, mode: s.modes.includes(p.mode) ? p.mode : "beside" });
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
  }, []);

  const ready = Boolean(place && screen);
  const mode = place?.mode ?? null;
  const edge: BoardEdge = !ready || leaving || mode !== "beside" ? null : screen!.tall ? "bottom" : "right";
  const rect = ready ? rectOf(place!, screen!) : null;
  const room = edge === "right" ? rect!.width : edge === "bottom" ? rect!.height : 0;

  // the lesson makes room, at the same pace as the board comes in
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
    keep(PLACE, next);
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
      keep(PLACE, last);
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
      aria-label={tt("Whiteboard", "กระดานโน้ต")}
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
      <Board key={key} boardKey={key} frame={frame} onOpen={setKey} onClose={close} onSaved={onSaved} />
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

/* ----------------------------------------------------- one board's pages */

type Pages = Record<number, Item[]>;
type Saving = "saved" | "saving" | "offline" | "full";
/** What this browser holds that the server does not have yet. */
type Pending = { pages: Pages; paper: Paper };

const tool = "grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink disabled:pointer-events-none disabled:opacity-30 pointer-coarse:size-11";
const pill = "flex items-center rounded-full bg-white/95 p-0.5 shadow-[0_0_0_1px_rgba(16,24,40,.08),0_4px_14px_rgba(16,24,40,.14)]";
const round = "grid size-8 place-items-center rounded-full text-ink transition-colors hover:bg-surface disabled:opacity-30 pointer-coarse:size-10";

const KEYS: Record<string, Tool> = { v: "select", p: "pen", b: "brush", h: "mark", e: "eraser", t: "text", s: "shape" };

function Board({
  boardKey,
  frame,
  onOpen,
  onClose,
  onSaved,
}: {
  boardKey: string;
  frame: Frame;
  onOpen: (key: string) => void;
  onClose: () => void;
  onSaved: (key: string) => void;
}) {
  const { tt, lang } = useT();
  const [board, setBoard] = useState<OpenedBoard | null>(null);
  const [ground, setGround] = useState<Ground | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pages, setPages] = useState<Pages>({});
  const [paper, setPaper] = useState<Paper>("dots");
  const [n, setN] = useState(1);
  const [last, setLast] = useState(1);
  const [view, setView] = useState<{ n: number; height: number; picture: HTMLCanvasElement | null } | null>(null);
  const eye = useRef<Eye | null>(null);
  const [fine, setFine] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const [state, setState] = useState<Saving>("saved");
  const [kit, setKit] = useState<Kit>(() => {
    const k = kept<Kit>(KIT);
    return k ? { ...FIRST_KIT, ...k, color: { ...FIRST_KIT.color, ...k.color }, step: { ...FIRST_KIT.step, ...k.step } } : FIRST_KIT;
  });
  useEffect(() => keep(KIT, kit), [kit]);

  /* --------------------------------------------------------------- saving */

  const now = useRef({ pages, paper });
  const dirty = useRef(new Set<number>());
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const shelf = board ? `1moby-board:${board.owner}:${boardKey}` : "";
  const told = useRef(onSaved);
  told.current = onSaved;

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (busy.current || !shelf) return;
    busy.current = true;
    while (dirty.current.size) {
      const page = [...dirty.current][0]!;
      dirty.current.delete(page);
      const res = await saveBoardPage({ key: boardKey, page, items: now.current.pages[page] ?? [], paper: now.current.paper }).catch(() => ({
        ok: false,
        full: false,
      }));
      if (!res.ok) {
        dirty.current.add(page);
        busy.current = false;
        setState(res.full ? "full" : "offline");
        // what is drawn stays in this browser until it gets through
        if (!res.full) timer.current = setTimeout(() => void flush(), 6000);
        return;
      }
    }
    busy.current = false;
    keep(shelf, null);
    setState("saved");
    told.current(boardKey);
  }, [boardKey, shelf]);

  const mark = useCallback(
    (page: number) => {
      dirty.current.add(page);
      const { pages: all, paper: p } = now.current;
      keep(shelf, { pages: Object.fromEntries([...dirty.current].map((d) => [d, all[d] ?? []])), paper: p } satisfies Pending);
      setState("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 900);
    },
    [flush, shelf],
  );

  const leave = useRef(flush);
  leave.current = flush;
  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && void leave.current();
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      void leave.current();
    };
  }, []);

  /* -------------------------------------------------------------- opening */

  useEffect(() => {
    let gone = false;
    let opened: Ground | null = null;
    setFailed(false);
    void (async () => {
      const b = await openBoard(boardKey);
      if (!b) throw new Error("no such board");
      const g = await groundOf(b.file);
      if (gone) return g.close();
      opened = g;
      const pending = kept<Pending>(`1moby-board:${b.owner}:${boardKey}`);
      const all: Pages = { ...Object.fromEntries(b.pages.map((p) => [p.page, p.items])), ...pending?.pages };
      const used = Object.keys(all).map(Number).filter((p) => all[p]!.length);
      now.current = { pages: all, paper: pending?.paper ?? b.paper };
      setPages(all);
      setPaper(now.current.paper);
      setLast(g.pages ?? Math.max(1, ...used));
      setBoard(b);
      setGround(g);
      if (pending) for (const p of Object.keys(pending.pages)) dirty.current.add(Number(p));
    })().catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
      opened?.close();
    };
  }, [boardKey, attempt]);
  useEffect(() => {
    if (shelf && dirty.current.size) void flush();
  }, [shelf, flush]);

  // the page in view, and what it is drawn on
  useEffect(() => {
    if (!ground) return;
    let gone = false;
    void (async () => {
      const height = await ground.height(n);
      if (gone) return;
      setView((v) => ({ n, height, picture: v?.n === n ? v.picture : null }));
      // near enough to see the dots of it: drawn again, finer
      const picture = await ground.picture(n, fine ? 4800 : 2400);
      if (!gone && picture) setView({ n, height, picture });
    })().catch(() => {});
    return () => {
      gone = true;
    };
  }, [ground, n, fine]);

  const drawnOn = Object.keys(pages).map(Number).filter((p) => pages[p]!.length);
  const count = ground?.pages ?? Math.max(last, n, ...drawnOn);

  /* ---------------------------------------------------------------- steps */

  const steps = useRef<Record<number, { past: Item[][]; future: Item[][]; base: Item[] }>>({});
  const book = (page: number) => (steps.current[page] ??= { past: [], future: [], base: now.current.pages[page] ?? [] });
  const put = (page: number, items: Item[]) => {
    const next = { ...now.current.pages, [page]: items };
    now.current = { ...now.current, pages: next };
    setPages(next);
  };
  const items = pages[n] ?? [];
  const commit = (next: Item[]) => {
    const b = book(n);
    b.past = [...b.past.slice(-99), b.base];
    b.future = [];
    b.base = next;
    put(n, next);
    mark(n);
  };
  const show = (next: Item[]) => {
    book(n);
    put(n, next);
  };
  const back = (from: "past" | "future", to: "past" | "future") => {
    const b = book(n);
    const step = b[from].at(-1);
    if (!step) return;
    b[from] = b[from].slice(0, -1);
    b[to] = [...b[to], b.base];
    b.base = step;
    setPicked(new Set());
    put(n, step);
    mark(n);
  };
  const undo = () => back("past", "future");
  const redo = () => back("future", "past");
  const b = steps.current[n];

  const turn = (to: number) => {
    setPicked(new Set());
    setFine(false);
    setN(to);
  };
  const choose = (t: Tool) => {
    if (t !== "select") setPicked(new Set());
    setKit((k) => ({ ...k, tool: t }));
  };
  /** A sticker lands in the middle of what is being looked at, ready to be moved. */
  const stick = (which: string) => {
    const { x, y } = eye.current?.centre() ?? { x: 800, y: 400 };
    const w = 150;
    const off = (items.filter((i) => i.k === "sticker").length % 5) * 24;
    const one = { id: newId(), k: "sticker" as const, n: which, x: Math.round(x - w / 2 + off), y: Math.round(y - w / 2 + off), w };
    commit([...items, one]);
    setKit((k) => ({ ...k, tool: "select" }));
    setPicked(new Set([one.id]));
  };
  const style = (p: { c?: string; step?: number }) => {
    setKit((k) => ({
      ...k,
      color: p.c ? { ...k.color, [k.tool]: p.c } : k.color,
      step: p.step !== undefined ? { ...k.step, [k.tool]: p.step } : k.step,
    }));
    if (picked.size) commit(restyled(items, picked, p, SIZES));
  };

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as Element).closest("input, textarea")) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    let used = true;
    if (ctrl && k === "z") (e.shiftKey ? redo : undo)();
    else if (ctrl && k === "y") redo();
    else if (ctrl && k === "a") {
      setKit((v) => ({ ...v, tool: "select" }));
      setPicked(new Set(items.map((i) => i.id)));
    } else if (ctrl && k === "d" && picked.size) {
      const copies = items.filter((i) => picked.has(i.id)).map((i) => ({ ...moved(i, 30, 30), id: newId() }));
      commit([...items, ...copies]);
      setPicked(new Set(copies.map((i) => i.id)));
    } else if ((k === "delete" || k === "backspace") && picked.size) {
      commit(items.filter((i) => !picked.has(i.id)));
      setPicked(new Set());
    } else if (k === "escape" && picked.size) setPicked(new Set());
    else if (ctrl && (k === "=" || k === "+")) eye.current?.glide(1.25);
    else if (ctrl && k === "-") eye.current?.glide(0.8);
    else if (ctrl && k === "0") eye.current?.glide(0);
    else if (k === "pagedown" && n < count) turn(n + 1);
    else if (k === "pageup" && n > 1) turn(n - 1);
    else if (!ctrl && !e.altKey && KEYS[k]) choose(KEYS[k]);
    else used = false;
    if (used) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  /* ------------------------------------------------------------ the words */

  const name = board ? (lang === "th" && board.titleTh) || board.titleEn : "";
  const status =
    state === "saving" ? (
      <>
        <Loader2 size={12} className="animate-spin" /> {tt("Saving…", "กำลังบันทึก…")}
      </>
    ) : state === "offline" ? (
      <span className="inline-flex items-center gap-1 text-accent">
        <CloudOff size={12} /> {tt("Kept on this device, will send again", "เก็บไว้ในเครื่องนี้ก่อน จะส่งใหม่ให้เอง")}
      </span>
    ) : state === "full" ? (
      <span className="text-accent">{tt("This page is full. Go on with a new one.", "หน้านี้เต็มแล้ว ใช้หน้าใหม่ได้เลย")}</span>
    ) : (
      <>
        <Check size={12} className="text-success" /> {tt("Saved. Only you can see it.", "บันทึกแล้ว เห็นคนเดียว")}
      </>
    );


  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKey}>
      <header
        {...frame.bar}
        className={cn("relative z-20 flex shrink-0 select-none items-center gap-0.5 border-b border-line py-1 pl-4 pr-1.5", frame.floating && "cursor-grab touch-none active:cursor-grabbing")}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold leading-tight">{name || tt("Whiteboard", "กระดานโน้ต")}</p>
          <p className="flex items-center gap-1 truncate text-xs text-muted" aria-live="polite">
            {board ? status : tt("Opening…", "กำลังเปิด…")}
          </p>
        </div>
        <Boards current={boardKey} onOpen={onOpen} />
        {board && ground ? <Take name={name} ground={ground} n={n} count={count} paper={paper} itemsOf={(p) => now.current.pages[p] ?? []} /> : null}
        <div className="mx-1 flex rounded-lg bg-surface p-0.5" role="group" aria-label={tt("Where the board stands", "ตำแหน่งกระดาน")}>
          {frame.modes.map((m) => {
            const [Icon, label] = {
              beside: [frame.tall ? PanelBottom : PanelRight, frame.tall ? tt("Under the lesson", "ใต้บทเรียน") : tt("Beside the lesson", "ข้างบทเรียน")] as const,
              float: [PictureInPicture2, tt("Floating", "ลอย")] as const,
              full: [Maximize, tt("Full screen", "เต็มจอ")] as const,
            }[m];
            return (
              <button
                key={m}
                type="button"
                aria-pressed={frame.mode === m}
                aria-label={label}
                title={label}
                onClick={() => frame.setMode(m)}
                className={cn(
                  "grid h-7 w-8 place-items-center rounded-md text-muted transition-[background-color,color,box-shadow] duration-200 hover:text-ink pointer-coarse:h-9 pointer-coarse:w-10",
                  frame.mode === m && "bg-white text-ink shadow-sm",
                )}
              >
                <Icon size={16} />
              </button>
            );
          })}
        </div>
        <button type="button" className={tool} onClick={onClose} aria-label={tt("Close the whiteboard", "ปิดกระดาน")}>
          <X size={19} />
        </button>
      </header>

      {failed ? (
        <div className="grid flex-1 place-items-center bg-[#e6eaf1] p-6 text-center">
          <div>
            <p className="text-sm font-medium">{tt("The board could not be opened.", "เปิดกระดานไม่สำเร็จ")}</p>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => setAttempt((a) => a + 1)}>
              {tt("Try again", "ลองอีกครั้ง")}
            </Button>
          </div>
        </div>
      ) : view && board && ground ? (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <Surface
            key={n}
            items={items}
            height={view.n === n ? view.height : BLANK_H}
            picture={view.n === n ? view.picture : null}
            paper={board.file ? "plain" : paper}
            hold={holdOf(kit)}
            eye={eye}
            onRest={(pixels) => setFine(pixels > 2700)}
            onUndo={undo}
            onRedo={redo}
            onTurn={(by) => n + by >= 1 && n + by <= count && turn(n + by)}
            picked={picked}
            setPicked={setPicked}
            show={show}
            commit={commit}
          />
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-end justify-between gap-2 [&>*]:pointer-events-auto">
            <div className={pill}>
              <button type="button" className={round} disabled={n <= 1} onClick={() => turn(n - 1)} aria-label={tt("Previous page", "หน้าก่อนหน้า")}>
                <ChevronLeft size={17} />
              </button>
              <span className="min-w-11 text-center text-xs font-medium tabular-nums">
                {n} / {count}
              </span>
              {n < count || board.file ? (
                <button type="button" className={round} disabled={n >= count} onClick={() => turn(n + 1)} aria-label={tt("Next page", "หน้าถัดไป")}>
                  <ChevronRight size={17} />
                </button>
              ) : (
                <button
                  type="button"
                  className={round}
                  disabled={n >= MAX_BOARD_PAGES}
                  onClick={() => {
                    setLast(n + 1);
                    turn(n + 1);
                  }}
                  aria-label={tt("Add a page", "เพิ่มหน้า")}
                  title={tt("Add a page", "เพิ่มหน้า")}
                >
                  <Plus size={17} />
                </button>
              )}
              {board.file ? null : (
                <button
                  type="button"
                  className={round}
                  onClick={() => {
                    const next = PAPERS[(PAPERS.indexOf(paper) + 1) % PAPERS.length]!;
                    setPaper(next);
                    now.current = { ...now.current, paper: next };
                    if (drawnOn.length) mark(drawnOn[0]!);
                  }}
                  aria-label={tt("Change the paper", "เปลี่ยนลายกระดาษ")}
                  title={tt("Dots, squares, lines or plain", "จุด ตาราง เส้นบรรทัด หรือเปล่า")}
                >
                  <Grid3x3 size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid flex-1 place-items-center bg-[#e6eaf1] p-5">
          <div className="skeleton aspect-[16/10] w-full max-w-3xl rounded-sm" />
        </div>
      )}

      <Dock
        kit={kit}
        onTool={choose}
        onSticker={stick}
        onShape={(shape) => setKit((k) => ({ ...k, shape, tool: "shape" }))}
        onColor={(c) => style({ c })}
        onStep={(step) => style({ step })}
        styling={kit.tool === "select" && picked.size > 0}
        undo={b?.past.length ? undo : null}
        redo={b?.future.length ? redo : null}
      />
    </div>
  );
}

/* ----------------------------------------------------- the two menus */

function Menu({ icon, label, children, wide }: { icon: ReactNode; label: string; children: (close: () => void) => ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const me = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !me.current?.contains(e.target as Node) && setOpen(false);
    addEventListener("pointerdown", away, true);
    return () => removeEventListener("pointerdown", away, true);
  }, [open]);
  return (
    <div ref={me} className="relative max-sm:static" onKeyDown={(e) => e.key === "Escape" && open && (e.stopPropagation(), setOpen(false))}>
      <button type="button" className={cn(tool, open && "bg-surface text-ink")} aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)}>
        {icon}
      </button>
      {open ? (
        <div
          className={cn(
            "animate-board-in absolute right-0 top-[calc(100%+6px)] z-40 max-sm:right-2 cursor-default rounded-xl border border-line bg-white p-1.5 shadow-[0_10px_30px_rgba(16,24,40,.18)]",
            wide ? "w-[min(340px,calc(100vw-24px))]" : "w-64",
          )}
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

/** Everything written before, so it can be found again from any lesson. */
function Boards({ current, onOpen }: { current: string; onOpen: (key: string) => void }) {
  const { tt } = useT();
  return (
    <Menu wide icon={<FolderOpen size={18} />} label={tt("My whiteboards", "กระดานทั้งหมดของฉัน")}>
      {(close) => <BoardList current={current} onOpen={(k) => (close(), onOpen(k))} />}
    </Menu>
  );
}

function BoardList({ current, onOpen }: { current: string; onOpen: (key: string) => void }) {
  const { tt, lang } = useT();
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    listBoards().then(setRows, () => setFailed(true));
  }, []);
  return (
    <>
      <p className="px-2.5 pb-1.5 pt-1 text-sm font-bold">{tt("My whiteboards", "กระดานทั้งหมดของฉัน")}</p>
      {failed ? (
        <p className="px-2.5 pb-2 text-sm text-muted">{tt("The list could not be loaded.", "โหลดรายการไม่สำเร็จ")}</p>
      ) : !rows ? (
        <div className="space-y-1.5 px-2.5 pb-2">
          <div className="skeleton h-10 rounded-lg" />
          <div className="skeleton h-10 rounded-lg" />
        </div>
      ) : rows.length ? (
        <ul className="max-h-[min(340px,50dvh)] overflow-y-auto overscroll-contain">
          {rows.map((r) => (
            <li key={r.key}>
              <button
                type="button"
                aria-current={r.key === current || undefined}
                onClick={() => onOpen(r.key)}
                className={cn("block w-full rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-surface", r.key === current && "bg-brand-tint/60")}
              >
                <span className="block truncate text-sm font-medium">{(lang === "th" && r.titleTh) || r.titleEn}</span>
                <span className="block truncate text-xs text-muted">
                  {[
                    (lang === "th" && r.courseTh) || r.courseEn,
                    r.pages > 1 ? tt(`${r.pages} pages`, `${r.pages} หน้า`) : null,
                    formatDateLocale(r.updatedAt, lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short" }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-2.5 pb-2 text-sm text-muted">{tt("Nothing yet. Draw something and it is kept here.", "ยังไม่มี เริ่มเขียนแล้วจะเก็บไว้ให้ที่นี่")}</p>
      )}
    </>
  );
}

/** Out of the system: a picture of this page, or all of it as a PDF. */
function Take({
  name,
  ground,
  n,
  count,
  paper,
  itemsOf,
}: {
  name: string;
  ground: Ground;
  n: number;
  count: number;
  paper: Paper;
  itemsOf: (n: number) => Item[];
}) {
  const { tt } = useT();
  const [work, setWork] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** made, but not handed over yet */
  const made = useRef<{ kind: string; n: number; file: File } | null>(null);

  const out = async (kind: "png" | "pdf", close: () => void) => {
    if (work) return;
    setNote(null);
    const title = asFileName(name.replace(/\.(pdf|png|jpe?g)$/i, ""));
    try {
      setWork(kind);
      const ready = made.current;
      const file =
        (ready?.kind === kind && ready.n === n ? ready.file : null) ??
        (kind === "png"
          ? new File([await pagePng(ground, n, itemsOf(n), paper)], `${title} ${n}.png`, { type: "image/png" })
          : new File([await boardPdf(ground, count, itemsOf, paper, (p) => setNote(tt(`Page ${p} of ${count}`, `หน้า ${p} จาก ${count}`)))], `${title}.pdf`, {
              type: "application/pdf",
            }));
      made.current = null;
      if (handsOver()) {
        const how = await share(file);
        if (how === "again") {
          made.current = { kind, n, file };
          setNote(tt("It is ready. Press once more.", "ไฟล์พร้อมแล้ว กดอีกครั้ง"));
          return;
        }
        if (how === "refused") save(file, file.name);
      } else save(file, file.name);
      setNote(null);
      close();
    } catch {
      setNote(tt("It could not be made. Please try again.", "สร้างไฟล์ไม่สำเร็จ กรุณาลองอีกครั้ง"));
    } finally {
      setWork(null);
    }
  };
  const row = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors hover:bg-surface disabled:opacity-50";
  return (
    <Menu icon={work ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />} label={tt("Export", "ส่งออก")}>
      {(close) => (
        <>
          <button type="button" className={row} disabled={!!work} onClick={() => void out("pdf", close)}>
            <FileText size={17} className="text-muted" /> {count > 1 ? tt(`All ${count} pages as a PDF`, `ทั้ง ${count} หน้า เป็น PDF`) : tt("As a PDF", "เป็น PDF")}
          </button>
          <button type="button" className={row} disabled={!!work} onClick={() => void out("png", close)}>
            <ImageDown size={17} className="text-muted" /> {tt("This page as a picture", "หน้านี้ เป็นรูปภาพ")}
          </button>
          {note ? <p className="px-2.5 pb-1 pt-1.5 text-xs text-muted" aria-live="polite">{note}</p> : null}
        </>
      )}
    </Menu>
  );
}
