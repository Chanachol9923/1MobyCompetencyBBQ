"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  ChevronUp,
  CloudOff,
  Download,
  FileText,
  FolderOpen,
  Grid3x3,
  ImageDown,
  ListTree,
  Lock,
  NotebookPen,
  Presentation,
  Loader2,
  Maximize,
  Maximize2,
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
import { listBoards, openBoard, readBoard, saveBoardPage, type Ahead, type BoardRow, type OpenedBoard, type Section } from "@/server/whiteboard";
import { asFileName, handsOver, save, share } from "../take-away";
import { Guide } from "./Guide";
import { Dock, FIRST_KIT, holdOf, SIZES, type Kit, type Tool } from "./Dock";
import { boardPdf, groundOf, pagePng, type Ground } from "./export";
import { BLANK_H, MAX_BOARD_PAGES, moved, newId, PAPERS, type Item, type Paper } from "./model";
import { restyled, Surface, type Eye, type SheetData } from "./Surface";
import type { Placed } from "./useCamera";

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

/**
 * What the small board and the large one share, so going from one to the other
 * is the same notes at the same page, with everything still there to undo.
 */
export type BoardMemory = { left: Map<string, { at: string; lesson: string | null }>; trail: Trail; pair: Pair; key: string | null; /** a page asked for, until a board has gone there */ want: { key: string; page: number } | null };

/** The board that is open, and the two sides of the course it can turn to. */
function useBoardKey(boardKey: string, memory: BoardMemory, asked: number) {
  const [key, setKey] = useState(boardKey);
  /** goes to a place in what is open already, if it is there */
  const find = useRef<((key: string) => boolean) | null>(null);
  const open = useCallback((k: string) => {
    if (!find.current?.(k)) setKey(k);
  }, []);
  useEffect(() => open(boardKey), [boardKey, open, asked]);
  useEffect(() => void (memory.key = key), [memory, key]);
  const [pair, setPair] = useState<Pair>(memory.pair);
  const onPair = useCallback((p: Pair) => setPair((memory.pair = p)), [memory]);
  return { key, open, find, pair, onPair };
}

/** The same board, small: in the column beside the lesson, which stays as it is. */
export function SmallBoard({
  boardKey,
  lesson,
  finished,
  memory,
  asked,
  onSaved,
  onExpand,
}: {
  boardKey: string;
  /** grows with every asking, so the same place can be asked for again */
  asked: number;
  lesson: string | null;
  finished: number;
  memory: BoardMemory;
  onSaved: (key: string) => void;
  /** made large; "float" when the Floating button beside "Make it large" was pressed */
  onExpand: (key: string, as?: "float") => void;
}) {
  const { key, open, find, pair, onPair } = useBoardKey(boardKey, memory, asked);
  const same = { boardKey: key, lesson, pair, onPair, frame: null, onOpen: open, onClose: (as?: "float") => onExpand(key, as), onSaved };
  return key.startsWith("doc:") ? <DocBoard key={key} {...same} /> : <Board key={key} {...same} finished={finished} memory={memory} find={find} />;
}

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
  lesson,
  finished,
  memory,
  asked,
  onClose,
  onSaved,
  onEdge,
  start,
}: {
  boardKey: string;
  asked: number;
  /** how it opens, whatever way it was left: half the page beside the lesson (Open Slide) or floating (owner, 2026-12-18) */
  start?: "half" | "float";
  /** the chapter on the page now; the slides follow it */
  lesson: string | null;
  /** how many chapters are done; one more may open the next slides */
  finished: number;
  memory: BoardMemory;
  onClose: () => void;
  onSaved: (key: string) => void;
  onEdge: (edge: BoardEdge) => void;
}) {
  const { tt } = useT();
  const { key, open, find, pair, onPair } = useBoardKey(boardKey, memory, asked);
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
      {key.startsWith("doc:") ? (
        <DocBoard key={key} boardKey={key} lesson={lesson} pair={pair} onPair={onPair} frame={frame} onOpen={open} onClose={close} onSaved={onSaved} />
      ) : (
        <Board key={key} boardKey={key} lesson={lesson} finished={finished} memory={memory} pair={pair} onPair={onPair} find={find} frame={frame} onOpen={open} onClose={close} onSaved={onSaved} />
      )}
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

/* ----------------------------------------------------------- its pages */

type Pair = OpenedBoard["pair"];
type Trail = Map<string, { past: Step[]; future: Step[] }>;
/** By section and page: "2/5". */
type Pages = Record<string, Item[]>;
type Saving = "saved" | "saving" | "offline" | "full";
/** What this browser holds of one board that the server does not have yet. */
type Pending = { pages: Record<number, Item[]>; paper: Paper };
/** A section that has been fetched: what it is drawn on, and how tall each page is. */
type Loaded = { ground: Ground; heights: number[] | null };
type Step = { id: string; from: Item[]; to: Item[] };

const GAP = 30;
/** Room for the name of a chapter above its first page. */
const HEAD = 70;
/** The card that stands where the slides stop. */
const LOCK_H = 520;
const idOf = (section: number, page: number) => `${section}/${page}`;
const partsOf = (id: string) => id.split("/").map(Number) as [number, number];

const tool = "grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink disabled:pointer-events-none disabled:opacity-30 pointer-coarse:size-11";
const pill = "flex items-center rounded-full bg-white/95 p-0.5 shadow-[0_0_0_1px_rgba(16,24,40,.08),0_4px_14px_rgba(16,24,40,.14)]";
const round = "grid size-8 place-items-center rounded-full text-ink transition-colors hover:bg-surface disabled:opacity-30 pointer-coarse:size-10";

const KEYS: Record<string, Tool> = { v: "select", p: "pen", b: "brush", h: "mark", e: "eraser", t: "text", s: "shape" };

function Board({
  boardKey,
  lesson,
  finished,
  memory,
  pair,
  onPair,
  find,
  frame,
  onOpen,
  onClose,
  onSaved,
}: {
  boardKey: string;
  lesson: string | null;
  finished: number;
  memory: BoardMemory;
  pair: Pair;
  onPair: (pair: Pair) => void;
  find: RefObject<((key: string) => boolean) | null>;
  /** null for the small one */
  frame: Frame | null;
  onOpen: (key: string) => void;
  onClose: () => void;
  onSaved: (key: string) => void;
}) {
  const { tt, lang } = useT();
  const [board, setBoard] = useState<OpenedBoard | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Record<number, Loaded | "failed">>({});
  const [pages, setPages] = useState<Pages>({});
  const [papers, setPapers] = useState<Record<number, Paper>>({});
  /** plain pages asked for beyond the ones drawn on */
  const [added, setAdded] = useState<Record<number, number>>({});
  const [anchor, setAnchor] = useState("0/1");
  /** the page written on last, and the one in the middle of the view */
  const [active, setActive] = useState("0/1");
  const [here, setHere] = useState("0/1");
  /** the stretch that is drawn, somewhat more than what is in view */
  const [near, setNear] = useState({ from: -3000, to: 6000 });
  const eye = useRef<Eye | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const [state, setState] = useState<Saving>("saved");
  const [kit, setKit] = useState<Kit>(() => {
    const k = kept<Kit>(KIT);
    return k ? { ...FIRST_KIT, ...k, color: { ...FIRST_KIT.color, ...k.color }, step: { ...FIRST_KIT.step, ...k.step } } : FIRST_KIT;
  });
  useEffect(() => keep(KIT, kit), [kit]);
  const sections = board?.sections ?? NO_SECTIONS;
  const lessonNow = useRef(lesson);
  lessonNow.current = lesson;

  /* --------------------------------------------------------------- saving */

  const now = useRef({ pages, papers });
  const dirty = useRef(new Set<string>());
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const told = useRef(onSaved);
  told.current = onSaved;
  const open = useRef(board);
  open.current = board ?? open.current;
  const shelf = (section: number) => `1moby-board:${open.current!.owner}:${open.current!.sections[section]!.key}`;

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (busy.current || !open.current) return;
    busy.current = true;
    while (dirty.current.size) {
      const id = [...dirty.current][0]!;
      const [section, page] = partsOf(id);
      const { key } = open.current.sections[section]!;
      dirty.current.delete(id);
      const res = await saveBoardPage({ key, page, items: now.current.pages[id] ?? [], paper: now.current.papers[section] ?? "dots" }).catch(() => ({
        ok: false,
        full: false,
      }));
      if (!res.ok) {
        dirty.current.add(id);
        busy.current = false;
        setState(res.full ? "full" : "offline");
        // what is drawn stays in this browser until it gets through
        if (!res.full) timer.current = setTimeout(() => void flush(), 6000);
        return;
      }
      if (![...dirty.current].some((d) => partsOf(d)[0] === section)) {
        keep(shelf(section), null);
        told.current(key);
      }
    }
    busy.current = false;
    setState("saved");
  }, []);

  const mark = useCallback(
    (id: string) => {
      dirty.current.add(id);
      const [section] = partsOf(id);
      const mine = [...dirty.current].filter((d) => partsOf(d)[0] === section);
      keep(shelf(section), {
        pages: Object.fromEntries(mine.map((d) => [partsOf(d)[1], now.current.pages[d] ?? []])),
        paper: now.current.papers[section] ?? "dots",
      } satisfies Pending);
      setState("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 900);
    },
    [flush],
  );

  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && void flush();
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      void flush();
    };
  }, [flush]);

  /* -------------------------------------------------------------- opening */

  /** The same name for the slides whichever chapter they were opened from. */
  const kind = useRef(boardKey);
  const steps = useRef<{ past: Step[]; future: Step[] }>({ past: [], future: [] });
  /** kept outside too: turning to the notebook, or making it large, forgets nothing */
  const stepped = (next: { past: Step[]; future: Step[] }) => void memory.trail.set(kind.current, (steps.current = next));

  useEffect(() => {
    let gone = false;
    setFailed(false);
    openBoard(boardKey, lessonNow.current).then(
      (b) => {
        if (gone) return;
        if (!b) return setFailed(true);
        onPair(b.pair);
        // turning back to it finds the page it was left at
        kind.current = b.book ? b.pair!.slides : boardKey;
        steps.current = memory.trail.get(kind.current) ?? steps.current;
        const before = memory.left.get(kind.current);
        const stays = before && before.lesson === lessonNow.current && b.sections[partsOf(before.at)[0]];
        const want = memory.want;
        const wanted = want ? b.sections.findIndex((s) => s.key === want.key) : -1;
        if (wanted >= 0) memory.want = null;
        const first = wanted >= 0 ? idOf(wanted, want!.page) : stays ? before.at : idOf(b.start, 1);
        setAnchor(first);
        setActive(first);
        setHere(first);
        setBoard(b);
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [boardKey, attempt, onPair, memory]);

  // Another chapter, or one more finished, may open the slides that follow. The
  // ones that are here stay as they are; the new ones come after them.
  const opened = Boolean(board);
  const asked = useRef(`${lesson} ${finished}`);
  useEffect(() => {
    const ask = `${lesson} ${finished}`;
    if (!opened || asked.current === ask) return;
    asked.current = ask;
    let gone = false;
    openBoard(boardKey, lesson).then(
      (b) => {
        if (gone || !b) return;
        // the Word file it can turn to is the one of this chapter
        onPair(b.pair);
        if (b.book && b.ahead.length < open.current!.ahead.length) setBoard(b);
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [boardKey, lesson, finished, opened, onPair]);

  const fetching = useRef(new Map<number, Promise<Loaded>>());
  /** The file and the ink of one section; asked for twice, it is fetched once. */
  const load = useCallback((section: number): Promise<Loaded> => {
    const under = fetching.current.get(section);
    if (under) return under;
    const { key, file } = open.current!.sections[section]!;
    const work = (async () => {
      // the small board may be sending its last strokes while the large one opens
      const sent = kept<Pending>(shelf(section));
      const [ink, ground] = await Promise.all([readBoard(key), groundOf(file)]);
      const heights = ground.pages === null ? null : await Promise.all(Array.from({ length: ground.pages }, (_, n) => ground.height(n + 1)));
      const pending = kept<Pending>(shelf(section));
      const drawn: Record<string, Item[]> = { ...Object.fromEntries(ink.pages.map((p) => [p.page, p.items])), ...sent?.pages, ...pending?.pages };
      const next = { ...now.current.pages };
      for (const [p, items] of Object.entries(drawn)) next[idOf(section, Number(p))] = items;
      now.current = { pages: next, papers: { ...now.current.papers, [section]: pending?.paper ?? ink.paper } };
      setPages(next);
      setPapers(now.current.papers);
      const all = { ground, heights };
      setLoaded((l) => ({ ...l, [section]: all }));
      if (pending) {
        for (const p of Object.keys(pending.pages)) dirty.current.add(idOf(section, Number(p)));
        void flush();
      }
      return all;
    })();
    fetching.current.set(section, work);
    work.catch(() => {
      fetching.current.delete(section);
      setLoaded((l) => ({ ...l, [section]: "failed" }));
    });
    return work;
  }, [flush]);
  useEffect(() => {
    const all = fetching.current;
    return () => {
      for (const work of all.values()) work.then((l) => l.ground.close(), () => {});
      all.clear();
    };
  }, []);

  /* --------------------------------------------- the pages, one by one */

  /** How many pages a section has; null as long as nobody knows. */
  const countOf = useCallback(
    (section: number): number | null => {
      const s = sections[section]!;
      if (s.locked) return 1;
      const l = loaded[section];
      if (l && l !== "failed" && l.heights) return l.heights.length;
      if (s.file) return null;
      const drawn = Object.keys(pages).reduce((most, id) => (partsOf(id)[0] === section && pages[id]!.length ? Math.max(most, partsOf(id)[1]) : most), 0);
      return Math.max(s.extra ? 0 : 1, s.used, added[section] ?? 0, drawn);
    },
    [sections, loaded, pages, added],
  );
  // only these change where the pages lie; a stroke does not
  const counts = sections.map((_, n) => countOf(n));
  const shape = JSON.stringify([counts, anchor]);
  const stack = useMemo(() => {
    const out: Placed[] = [];
    if (!sections.length) return out;
    const tall = (s: number, p: number) => {
      if (sections[s]!.locked) return LOCK_H;
      const l = loaded[s];
      return (l && l !== "failed" && l.heights?.[p - 1]) || (sections[s]!.file ? 900 : BLANK_H);
    };
    const head = (s: number, p: number) => (board!.book && p === 1 && !sections[s]!.extra ? HEAD : 0);
    const [s0, p0] = partsOf(anchor);
    let y = 0;
    for (let s = s0; s < sections.length; s++) {
      const count = counts[s] ?? 1;
      for (let p = s === s0 ? p0 : 1; p <= count; p++) {
        if (s !== s0 || p !== p0) y += head(s, p);
        out.push({ id: idOf(s, p), top: y, height: tall(s, p), head: head(s, p) });
        y += tall(s, p) + GAP;
      }
      // nothing is known of what comes after until this one is here
      if (counts[s] === null) break;
    }
    y = -GAP - head(s0, p0);
    for (let s = s0; s >= 0; s--) {
      const count = counts[s] ?? 1;
      for (let p = s === s0 ? p0 - 1 : count; p >= 1; p--) {
        y -= tall(s, p);
        out.unshift({ id: idOf(s, p), top: y, height: tall(s, p), head: head(s, p) });
        y -= GAP + head(s, p);
      }
      if (counts[s] === null) break;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape, sections]);

  const isReady = (section: number) => Boolean(loaded[section] && loaded[section] !== "failed");
  const inView = stack.filter((s) => s.top + s.height > near.from && s.top < near.to);
  // what is near is fetched
  const wanted = [...new Set(inView.map((s) => partsOf(s.id)[0]))].filter((s) => !loaded[s] && !sections[s]!.locked).join();
  useEffect(() => {
    for (const s of wanted ? wanted.split(",") : []) load(Number(s)).catch(() => {});
  }, [wanted, load]);

  const draws = useRef(new Map<string, NonNullable<SheetData["ground"]>>());
  const sheets: SheetData[] = inView.map((placed) => {
    const [section, page] = partsOf(placed.id);
    const s = sections[section]!;
    const l = loaded[section];
    const there = l && l !== "failed" ? l : null;
    if (there && s.file && !draws.current.has(placed.id)) draws.current.set(placed.id, (width, stop) => there.ground.picture(page, width, stop));
    return {
      ...placed,
      items: pages[placed.id] ?? NO_ITEMS,
      paper: s.file ? null : (papers[section] ?? "dots"),
      ground: (there && draws.current.get(placed.id)) ?? null,
      title: board!.book && page === 1 && !s.extra ? chapterName(s, lang, tt) : null,
      lock: s.locked ? tt(`Finish chapter ${s.chapter! - 1} and these slides open by themselves.`, `เรียนบทที่ ${s.chapter! - 1} จบแล้ว สไลด์บทนี้จะเปิดให้เอง`) : undefined,
      state: s.locked ? "locked" : there ? "ready" : l === "failed" ? "failed" : "loading",
    };
  });

  const look = (from: number, to: number) => {
    const room = to - from;
    // a screen more on either side, so nothing has to appear while it is moved
    setNear((v) =>
      from - room * 0.35 < v.from || to + room * 0.35 > v.to || v.to - v.from > room * 5 ? { from: from - room, to: to + room } : v,
    );
    // the page under the upper part of the view; at the very end, the last one
    const middle = from + Math.min(room / 2, 500);
    const open = sections.at(-1)?.locked ? stack.slice(0, stack.at(-1)?.id === idOf(sections.length - 1, 1) ? -1 : undefined) : stack;
    const last = open.at(-1);
    const ended = last && to > last.top + last.height && from > open[0]!.top + 60;
    const at = ended ? last : open.find((s) => middle < s.top + s.height + GAP) ?? last;
    if (!at) return;
    setHere(at.id);
    memory.left.set(kind.current, { at: at.id, lesson });
  };

  /** Where to glide once it has been laid out. */
  const [seek, setSeek] = useState<string | null>(null);
  useEffect(() => {
    if (!seek) return;
    const at = stack.find((s) => s.id === seek);
    setSeek(null);
    if (at) eye.current?.go(at.top - at.head);
    // too far for that: it opens there
    else setAnchor(seek);
  }, [seek, stack]);

  const [section, page] = partsOf(here);
  const spot = sections[section];
  const count = counts[section] ?? null;
  const index = stack.findIndex((s) => s.id === here);
  const turn = (by: 1 | -1) => {
    const to = stack[index + by];
    if (to) eye.current?.go(to.top - to.head);
  };

  find.current = (key) => {
    if (!board) return false;
    const to = sections.findIndex((s) => s.key === key && !s.extra);
    const chapter = key.startsWith("lesson:") ? sections.findIndex((s) => s.chapterIds.includes(key.slice(7))) : -1;
    const at = to >= 0 ? to : chapter;
    if (at < 0) return false;
    const page = memory.want?.key === key ? memory.want.page : null;
    if (page !== null) memory.want = null;
    if (at !== section || page !== null) setSeek(idOf(at, page ?? 1));
    return true;
  };
  useEffect(() => () => void (find.current = null), [find]);

  // the slides go on with the lesson, unless something is being written
  const wrote = useRef(0);
  const astray = Boolean(board?.book && lesson && spot && !spot.chapterIds.includes(lesson) && sections.some((s) => s.chapterIds.includes(lesson)));
  const follow = () => void find.current?.(`lesson:${lesson}`);
  const was = useRef(lesson);
  useEffect(() => {
    // the slides of the chapter may still be on their way
    if (was.current === lesson || !sections.some((s) => s.chapterIds.includes(lesson ?? ""))) return;
    was.current = lesson;
    if (astray && Date.now() - wrote.current > 5000) follow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson, sections]);

  /** Plain paper after the slides of this chapter, or at the end of the board. */
  const blank = sections.findIndex((s, n) => n >= section && !s.file && s.chapter === spot?.chapter);
  const addPage = () => {
    const to = Math.min(MAX_BOARD_PAGES, (counts[blank] ?? 0) + 1);
    setAnchor(here);
    setAdded((a) => ({ ...a, [blank]: to }));
    setSeek(idOf(blank, to));
  };

  /* ---------------------------------------------------------------- steps */

  /** each page as it was after its last step */
  const base = useRef<Pages>({});
  const put = (id: string, items: Item[]) => {
    const next = { ...now.current.pages, [id]: items };
    now.current = { ...now.current, pages: next };
    setPages(next);
  };
  const items = pages[active] ?? NO_ITEMS;
  const commitTo = (id: string, next: Item[]) => {
    const from = base.current[id] ?? now.current.pages[id] ?? [];
    stepped({ past: [...steps.current.past.slice(-199), { id, from, to: next }], future: [] });
    base.current[id] = next;
    wrote.current = Date.now();
    put(id, next);
    mark(id);
  };
  const commit = (next: Item[]) => commitTo(active, next);
  const show = (next: Item[]) => {
    base.current[active] ??= now.current.pages[active] ?? [];
    put(active, next);
  };
  const back = (from: "past" | "future", to: "past" | "future") => {
    const step = steps.current[from].at(-1);
    if (!step) return;
    const next = from === "past" ? step.from : step.to;
    stepped({ ...steps.current, [from]: steps.current[from].slice(0, -1), [to]: [...steps.current[to], step] });
    base.current[step.id] = next;
    setPicked(new Set());
    put(step.id, next);
    mark(step.id);
    // what changes is seen to change
    if (!sheets.some((s) => s.id === step.id)) setSeek(step.id);
  };
  const undo = () => back("past", "future");
  const redo = () => back("future", "past");

  const write = (id: string) => {
    setPicked(new Set());
    setActive(id);
  };
  const choose = (t: Tool) => {
    if (t !== "select") setPicked(new Set());
    setKit((k) => ({ ...k, tool: t }));
  };
  /** A sticker lands in the middle of what is being looked at, ready to be moved. */
  const stick = (which: string) => {
    const on = stack.find((s) => s.id === here);
    if (!on || !isReady(section)) return;
    const centre = eye.current?.centre() ?? { x: 800, y: 400 };
    const all = now.current.pages[here] ?? [];
    const w = 150;
    const off = (all.filter((i) => i.k === "sticker").length % 5) * 24;
    const y = Math.min(on.height - w, Math.max(0, centre.y - on.top - w / 2 + off));
    const one = { id: newId(), k: "sticker" as const, n: which, x: Math.round(centre.x - w / 2 + off), y: Math.round(y), w };
    commitTo(here, [...all, one]);
    setActive(here);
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

  const onKey = (e: KeyboardEvent | React.KeyboardEvent) => {
    if ((e.target as Element).closest?.("input, textarea, select, [contenteditable]")) return;
    const ctrl = e.ctrlKey || e.metaKey;
    // on a Thai keyboard Z arrives as ผ: then the key itself counts
    const k = !/^[\x20-\x7e]+$/.test(e.key) && /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
    let used = true;
    if (ctrl && k === "z") (e.shiftKey ? redo : undo)();
    else if (ctrl && k === "y") redo();
    else if (ctrl && k === "a") {
      setKit((v) => ({ ...v, tool: "select" }));
      setActive(here);
      setPicked(new Set((pages[here] ?? []).map((i) => i.id)));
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
    else if (k === "pagedown" || k === "pageup") turn(k === "pagedown" ? 1 : -1);
    else if (!ctrl && !e.altKey && KEYS[k]) choose(KEYS[k]);
    else used = false;
    if (used) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // undo and redo work wherever the last press was, as long as the board is open
  const keys = useRef(onKey);
  keys.current = onKey;
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.altKey || !(e.code === "KeyZ" || e.code === "KeyY" || /^[zy]$/i.test(e.key))) return;
      keys.current(e);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  /* ------------------------------------------------------------ the words */

  const trouble = state === "offline" || state === "full";
  const name = board ? (lang === "th" && board.titleTh) || board.titleEn : "";
  const status = <Status state={state} />;

  return (
    <div data-board-box className="@container flex min-h-0 flex-1 flex-col" onKeyDown={onKey}>
      <Head frame={frame} pair={pair} boardKey={boardKey} name={name} status={board ? status : null} onOpen={onOpen} onClose={onClose}>
        {board && spot && isReady(section) ? (
          <Take
            key={board.book ? "book" : "one"}
            name={board.book ? `${name} ${chapterName(spot, lang, tt)}` : name}
            whole={board.book ? name : null}
            page={here}
            count={count}
            sheetsOf={async (what) => {
              const of = what === "course" ? sections.map((_, n) => n) : [section];
              const out: { ground: Ground; n: number; items: Item[]; paper: Paper }[] = [];
              for (const n of of) {
                if (sections[n]!.locked) continue;
                if (!sections[n]!.file && !countOf(n)) continue;
                const { ground, heights } = await load(n);
                const many = heights?.length ?? countOf(n) ?? 1;
                for (let p = 1; p <= many; p++) {
                  if (what === "page" && p !== page) continue;
                  out.push({ ground, n: p, items: now.current.pages[idOf(n, p)] ?? [], paper: now.current.papers[n] ?? "dots" });
                }
              }
              return out;
            }}
          />
        ) : null}
      </Head>

      {failed ? (
        <div className="grid flex-1 place-items-center bg-[#e6eaf1] p-6 text-center">
          <div>
            <p className="text-sm font-medium">{tt("The board could not be opened.", "เปิดกระดานไม่สำเร็จ")}</p>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => setAttempt((a) => a + 1)}>
              {tt("Try again", "ลองอีกครั้ง")}
            </Button>
          </div>
        </div>
      ) : board ? (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <Surface
            stack={stack}
            anchor={anchor}
            more={counts.some((c, n) => c === null && n >= partsOf(anchor)[0] && loaded[n] !== "failed")}
            sheets={sheets}
            active={active}
            onActive={write}
            onLook={look}
            onRetry={() => setLoaded((l) => Object.fromEntries(Object.entries(l).filter(([, v]) => v !== "failed")))}
            hold={holdOf(kit)}
            eye={eye}
            onUndo={undo}
            onRedo={redo}
            picked={picked}
            setPicked={setPicked}
            show={show}
            commit={commit}
          />
          <Guide />
          {pair && trouble ? (
            <p role="status" className="animate-board-in absolute left-1/2 top-3 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-4 py-2 text-xs font-medium shadow-[0_4px_14px_rgba(16,24,40,.2)]">
              {status}
            </p>
          ) : astray ? (
            <button
              type="button"
              onClick={follow}
              className="animate-board-in absolute left-1/2 top-3 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-4 py-2 text-xs font-medium text-white shadow-[0_4px_14px_rgba(16,24,40,.28)] transition-transform active:scale-95 pointer-coarse:py-3"
            >
              {tt("Go to the chapter you are on", "ไปหน้าของบทที่กำลังเรียน")}
            </button>
          ) : null}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-end justify-between gap-2 [&>*]:pointer-events-auto">
            <div className={pill}>
              {board.book ? (
                <Contents sections={sections} ahead={board.ahead} at={section} onGo={(n) => setSeek(idOf(n, 1))} />
              ) : null}
              <button type="button" className={cn(round, "@max-[430px]:hidden")} disabled={index <= 0} onClick={() => turn(-1)} aria-label={tt("Previous page", "หน้าก่อนหน้า")}>
                <ChevronUp size={17} />
              </button>
              <span className="min-w-11 px-1 text-center text-xs font-medium tabular-nums">
                {page} / {count ?? "…"}
              </span>
              <button type="button" className={cn(round, "@max-[430px]:hidden")} disabled={index >= stack.length - 1} onClick={() => turn(1)} aria-label={tt("Next page", "หน้าถัดไป")}>
                <ChevronDown size={17} />
              </button>
              {blank >= 0 ? (
                <button
                  type="button"
                  className={round}
                  disabled={(counts[blank] ?? 0) >= MAX_BOARD_PAGES}
                  onClick={addPage}
                  aria-label={board.book ? tt("Add a blank page after this chapter", "เพิ่มหน้าเปล่าท้ายบทนี้") : tt("Add a page", "เพิ่มหน้า")}
                  title={board.book ? tt("Add a blank page after this chapter", "เพิ่มหน้าเปล่าท้ายบทนี้") : tt("Add a page", "เพิ่มหน้า")}
                >
                  <Plus size={17} />
                </button>
              ) : null}
              {spot && !spot.file ? (
                <button
                  type="button"
                  className={round}
                  onClick={() => {
                    const next = PAPERS[(PAPERS.indexOf(papers[section] ?? "dots") + 1) % PAPERS.length]!;
                    now.current = { ...now.current, papers: { ...now.current.papers, [section]: next } };
                    setPapers(now.current.papers);
                    const drawn = Object.keys(pages).find((id) => partsOf(id)[0] === section && pages[id]!.length);
                    if (drawn) mark(drawn);
                  }}
                  aria-label={tt("Change the paper", "เปลี่ยนลายกระดาษ")}
                  title={tt("Dots, squares, lines or plain", "จุด ตาราง เส้นบรรทัด หรือเปล่า")}
                >
                  <Grid3x3 size={16} />
                </button>
              ) : null}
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
        undo={steps.current.past.length ? undo : null}
        redo={steps.current.future.length ? redo : null}
      />
    </div>
  );
}

function Status({ state, words }: { state: Saving; words?: boolean }) {
  const { tt } = useT();
  return state === "saving" ? (
    <>
      <Loader2 size={12} className="animate-spin" /> {tt("Saving…", "กำลังบันทึก…")}
    </>
  ) : state === "offline" ? (
    <span className="inline-flex items-center gap-1 text-accent">
      <CloudOff size={12} /> {tt("Kept on this device, will send again", "เก็บไว้ในเครื่องนี้ก่อน จะส่งใหม่ให้เอง")}
    </span>
  ) : state === "full" ? (
    <span className="text-accent">
      {words ? tt("This document is too long to save.", "เอกสารยาวเกินกว่าจะบันทึกได้") : tt("This page is full. Go on with a new one.", "หน้านี้เต็มแล้ว ใช้หน้าใหม่ได้เลย")}
    </span>
  ) : (
    <>
      <Check size={12} className="text-success" /> {tt("Saved. Only you can see it.", "บันทึกแล้ว เห็นคนเดียว")}
    </>
  );
}

/** What is open, how it is saved, and where it stands. */
function Head({
  frame,
  pair,
  boardKey,
  name,
  status,
  onOpen,
  onClose,
  children,
}: {
  frame: Frame | null;
  pair: Pair;
  boardKey: string;
  name: string;
  /** null while it opens */
  status: ReactNode;
  onOpen: (key: string) => void;
  /** on the small board, "float" opens it large and floating */
  onClose: (as?: "float") => void;
  children?: ReactNode;
}) {
  const { tt } = useT();
  const turned = boardKey === pair?.notes ? "notes" : boardKey.startsWith("doc:") ? "doc" : "slides";
  const sides = pair
    ? (
        [
          ["slides", Presentation, pair.notes ? tt("Slides", "สไลด์") : tt("Board", "กระดาน")],
          ["notes", NotebookPen, tt("Notebook", "สมุดเปล่า")],
          ["doc", FileText, tt("Doc", "เอกสาร")],
        ] as const
      ).filter(([to]) => pair[to])
    : [];
  return (
    <header
      {...frame?.bar}
      className={cn("@container relative z-20 flex shrink-0 select-none items-center gap-0.5 border-b border-line py-1 pr-1.5", pair ? "pl-2" : "pl-4", frame?.floating && "cursor-grab touch-none active:cursor-grabbing")}
    >
      {pair ? (
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex shrink-0 rounded-lg bg-surface p-0.5" role="group" aria-label={tt("What to write on", "เขียนบนอะไร")}>
            {sides.map(([to, Icon, label]) => (
              <button
                key={to}
                type="button"
                aria-pressed={turned === to}
                onClick={() => turned !== to && onOpen(pair[to]!)}
                className={cn(
                  "flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 @max-[430px]:px-2 text-[13px] font-medium text-muted transition-[background-color,color,box-shadow] duration-200 hover:text-ink pointer-coarse:h-9",
                  turned === to && "bg-white text-ink shadow-sm",
                )}
              >
                {/* with the window buttons beside it on a phone, only the side that is open has room for its name */}
                <Icon size={15} className={frame && sides.length > 2 ? cn(turned === to && "@max-[520px]:hidden") : "@max-[520px]:hidden"} />
                <span className={cn(frame && sides.length > 2 && turned !== to && "@max-[520px]:sr-only")}>{label}</span>
              </button>
            ))}
          </div>
          <p className="min-w-0 truncate text-xs text-muted @max-[620px]:sr-only" aria-live="polite">
            <span className="flex items-center gap-1 truncate">{status ?? tt("Opening…", "กำลังเปิด…")}</span>
          </p>
        </div>
      ) : (
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold leading-tight">{name || tt("Whiteboard", "กระดานโน้ต")}</p>
        <p className="flex items-center gap-1 truncate text-xs text-muted" aria-live="polite">
          {status ?? tt("Opening…", "กำลังเปิด…")}
        </p>
      </div>
      )}
      <Boards current={boardKey} onOpen={onOpen} />
      {children}
      {frame ? (
      <>
      <div className="mx-1 flex rounded-lg bg-surface p-0.5 ring-1 ring-brand/25" role="group" aria-label={tt("Where the board stands", "ตำแหน่งกระดาน")}>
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
                "flex h-7 min-w-8 items-center justify-center gap-1.5 rounded-md text-muted transition-[background-color,color,box-shadow] duration-200 hover:text-ink pointer-coarse:h-9 pointer-coarse:min-w-10",
                // floating is the one to find (owner, 2026-12-18): it says its name and wears the brand
                m === "float" && "px-2.5 font-bold text-brand hover:text-brand-dark",
                frame.mode === m && (m === "float" ? "bg-brand text-white shadow-sm hover:text-white" : "bg-white text-ink shadow-sm"),
              )}
            >
              <Icon size={16} />
              {m === "float" ? <span className="text-xs">{label}</span> : null}
            </button>
          );
        })}
      </div>
      <button type="button" className={tool} onClick={() => onClose()} aria-label={tt("Close the whiteboard", "ปิดกระดาน")}>
        <X size={19} />
      </button>
      </>
      ) : (
        <>
          {/* floating, beside "Make it large", and the one that stands out (owner, 2026-12-18) */}
          <button
            type="button"
            onClick={() => onClose("float")}
            aria-label={tt("Floating", "ลอย")}
            className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-brand px-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-brand-dark pointer-coarse:h-10"
            title={tt("Float it over the page", "ให้ลอยเหนือหน้า")}
          >
            <PictureInPicture2 size={15} /> {tt("Float", "ลอย")}
          </button>
          {/* and Make it large beside it, as easy to see (owner, 2026-12-18) */}
          <button
            type="button"
            onClick={() => onClose()}
            aria-label={tt("Make it large", "ขยายใหญ่")}
            className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-brand px-2 text-xs font-bold text-brand transition-colors hover:bg-brand-tint pointer-coarse:h-10"
            title={tt("Make it large", "ขยายใหญ่")}
          >
            <Maximize2 size={15} /> {tt("Large", "ขยาย")}
          </button>
        </>
      )}
    </header>
  );
}

/** A Word file of the lesson, opened to write in, with the same head as a board. */
function DocBoard({
  boardKey,
  lesson,
  pair,
  onPair,
  frame,
  onOpen,
  onClose,
  onSaved,
}: {
  boardKey: string;
  lesson: string | null;
  pair: Pair;
  onPair: (pair: Pair) => void;
  frame: Frame | null;
  onOpen: (key: string) => void;
  onClose: () => void;
  onSaved: (key: string) => void;
}) {
  const { tt } = useT();
  const [board, setBoard] = useState<OpenedBoard | null>(null);
  const [failed, setFailed] = useState(false);
  const [state, setState] = useState<Saving>("saved");
  const [make, setMake] = useState<((name: string) => Promise<File>) | null>(null);
  const writer = useCallback((m: ((name: string) => Promise<File>) | null) => setMake(() => m), []);
  const at = useRef(lesson);
  useEffect(() => {
    let gone = false;
    openBoard(boardKey, at.current).then(
      (b) => {
        if (gone) return;
        if (!b) return setFailed(true);
        onPair(b.pair);
        setBoard(b);
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [boardKey, onPair]);
  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <Head frame={frame} pair={pair} boardKey={boardKey} name={board?.titleEn ?? ""} status={board ? <Status state={state} words /> : null} onOpen={onOpen} onClose={onClose}>
        {make && board ? <TakeWord name={board.titleEn} make={make} /> : null}
      </Head>
      {failed ? (
        <div className="grid flex-1 place-items-center bg-[#e6eaf1] p-6 text-center text-sm">{tt("This document could not be opened.", "เปิดเอกสารนี้ไม่ได้")}</div>
      ) : board ? (
        <DocPad boardKey={boardKey} owner={board.owner} onState={setState} onSaved={onSaved} writer={writer} />
      ) : (
        <Leaf />
      )}
    </div>
  );
}

/** The sheet of a document that is still on its way. */
function Leaf() {
  return (
    <div className="flex-1 bg-[#e6eaf1] p-3 @min-[560px]:p-6">
      <div className="skeleton mx-auto h-full max-w-[772px] rounded-sm" />
    </div>
  );
}
const DocPad = dynamic(() => import("./DocPad").then((m) => m.DocPad), { ssr: false, loading: Leaf });

/** The text as a Word file again, with what was written in it. */
function TakeWord({ name, make }: { name: string; make: (name: string) => Promise<File> }) {
  const { tt } = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = failed ? tt("The Word file could not be made. Try again.", "สร้างไฟล์ Word ไม่สำเร็จ ลองใหม่") : tt("Download my copy as Word", "ดาวน์โหลดฉบับของฉันเป็น Word");
  return (
    <button
      type="button"
      className={cn(tool, failed && "text-accent")}
      disabled={busy}
      aria-label={label}
      title={label}
      onClick={async () => {
        setBusy(true);
        setFailed(false);
        try {
          const file = await make(name);
          if (handsOver()) {
            const how = await share(file);
            if (how !== "refused" && how !== "again") return;
          }
          save(file, file.name);
        } catch {
          setFailed(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
    </button>
  );
}

const NO_ITEMS: Item[] = [];
const NO_SECTIONS: Section[] = [];
type Say = (en: string, th: string) => string;
const chapterName = (s: Section, lang: string, tt: Say) =>
  `${tt(`Chapter ${s.chapter}`, `บทที่ ${s.chapter}`)} · ${(lang === "th" && s.titleTh) || s.titleEn}`;

/** The chapters in the slides of a course, to go straight to one. */
function Contents({ sections, ahead, at, onGo }: { sections: Section[]; ahead: Ahead[]; at: number; onGo: (section: number) => void }) {
  const { tt, lang } = useT();
  const firsts = sections.flatMap((s, n) => (!s.locked && sections.findIndex((o) => o.chapter === s.chapter) === n ? [{ s, n }] : []));
  return (
    <Menu up wide icon={<ListTree size={16} />} label={tt("Chapters", "ไปที่บท")} look={round}>
      {(close) => (
        <ul className="max-h-[min(340px,44dvh)] overflow-y-auto overscroll-contain">
          {firsts.map(({ s, n }) => (
            <li key={n}>
              <button
                type="button"
                aria-current={s.chapter === sections[at]?.chapter || undefined}
                onClick={() => (close(), onGo(n))}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-surface",
                  s.chapter === sections[at]?.chapter && "bg-brand-tint/60 font-bold",
                )}
              >
                <span className="w-5 shrink-0 text-right tabular-nums text-muted">{s.chapter}</span>
                <span className="min-w-0 flex-1 truncate">{(lang === "th" && s.titleTh) || s.titleEn}</span>
                {s.file ? null : <span className="shrink-0 text-xs font-normal text-muted">{tt("Blank page", "หน้าเปล่า")}</span>}
              </button>
            </li>
          ))}
          {ahead.map((s) => (
            <li key={s.chapter} className="flex items-center gap-3 px-2.5 py-2 text-sm text-muted">
              <span className="w-5 shrink-0 text-right tabular-nums">{s.chapter}</span>
              <span className="min-w-0 flex-1 truncate">{(lang === "th" && s.titleTh) || s.titleEn}</span>
              <Lock size={14} className="shrink-0" aria-label={tt("Not reached yet", "ยังเรียนไม่ถึง")} />
            </li>
          ))}
        </ul>
      )}
    </Menu>
  );
}

/* --------------------------------------------------------- the menus */

function Menu({
  icon,
  label,
  children,
  wide,
  up,
  look,
}: {
  icon: ReactNode;
  label: string;
  children: (close: () => void) => ReactNode;
  wide?: boolean;
  /** it opens upwards, from a button at the foot */
  up?: boolean;
  look?: string;
}) {
  const [open, setOpen] = useState(false);
  const me = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !me.current?.contains(e.target as Node) && setOpen(false);
    addEventListener("pointerdown", away, true);
    return () => removeEventListener("pointerdown", away, true);
  }, [open]);
  return (
    <div ref={me} className="relative @max-[640px]:static" onKeyDown={(e) => e.key === "Escape" && open && (e.stopPropagation(), setOpen(false))}>
      <button type="button" className={cn(look ?? tool, open && "bg-surface text-ink")} aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((o) => !o)}>
        {icon}
      </button>
      {open ? (
        <div
          className={cn(
            "animate-board-in absolute z-40 cursor-default rounded-xl border border-line bg-white p-1.5 shadow-[0_10px_30px_rgba(16,24,40,.18)]",
            up ? "bottom-[calc(100%+10px)] left-0" : "right-0 top-[calc(100%+6px)] @max-[640px]:right-2",
            wide ? "w-[min(340px,calc(100cqw-16px))]" : "w-64",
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
  whole,
  page,
  count,
  sheetsOf,
}: {
  name: string;
  /** the name of the course, when this is a book of its slides */
  whole: string | null;
  page: string;
  count: number | null;
  sheetsOf: (what: "page" | "part" | "course") => Promise<{ ground: Ground; n: number; items: Item[]; paper: Paper }[]>;
}) {
  const { tt } = useT();
  const [work, setWork] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** made, but not handed over yet */
  const made = useRef<{ of: string; file: File } | null>(null);

  const out = async (what: "page" | "part" | "course", close: () => void) => {
    if (work) return;
    setNote(null);
    const title = asFileName((what === "course" && whole ? whole : name).replace(/\.(pdf|png|jpe?g)$/i, ""));
    const of = `${what} ${page}`;
    try {
      setWork(what);
      const make = async () => {
        const all = await sheetsOf(what);
        if (what === "page") {
          const s = all[0]!;
          return new File([await pagePng(s.ground, s.n, s.items, s.paper)], `${title} ${s.n}.png`, { type: "image/png" });
        }
        const pdf = await boardPdf(all, (p) => setNote(tt(`Page ${p} of ${all.length}`, `หน้า ${p} จาก ${all.length}`)));
        return new File([pdf], `${title}.pdf`, { type: "application/pdf" });
      };
      const file = made.current?.of === of ? made.current.file : await make();
      made.current = null;
      if (handsOver()) {
        const how = await share(file);
        if (how === "again") {
          made.current = { of, file };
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
          <button type="button" className={row} disabled={!!work} onClick={() => void out("part", close)}>
            <FileText size={17} className="shrink-0 text-muted" />
            {whole
              ? tt(`This chapter as a PDF`, `บทนี้ เป็น PDF`)
              : (count ?? 1) > 1
                ? tt(`All ${count} pages as a PDF`, `ทั้ง ${count} หน้า เป็น PDF`)
                : tt("As a PDF", "เป็น PDF")}
          </button>
          {whole ? (
            <button type="button" className={row} disabled={!!work} onClick={() => void out("course", close)}>
              <FileText size={17} className="shrink-0 text-muted" /> {tt("Every open chapter as a PDF", "ทุกบทที่เปิดแล้ว เป็น PDF")}
            </button>
          ) : null}
          <button type="button" className={row} disabled={!!work} onClick={() => void out("page", close)}>
            <ImageDown size={17} className="shrink-0 text-muted" /> {tt("This page as a picture", "หน้านี้ เป็นรูปภาพ")}
          </button>
          {note ? <p className="px-2.5 pb-1 pt-1.5 text-xs text-muted" aria-live="polite">{note}</p> : null}
        </>
      )}
    </Menu>
  );
}
