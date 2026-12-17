"use client";

import { memo, useEffect, useId, useRef, useState, type PointerEvent as Press, type RefObject } from "react";
import { flushSync } from "react-dom";
import { Lock, Minus, Plus, Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Hold } from "./Dock";
import { Drawn, Ruling } from "./Drawn";
import {
  boxOf,
  circled,
  isInk,
  joined,
  LINE,
  MARK_ALPHA,
  meets,
  moved,
  neat,
  newId,
  PAGE_W,
  pathOf,
  rubbed,
  scaled,
  thinned,
  touches,
  wordsSize,
  type Ink,
  type Item,
  type Paper,
  type Shape,
  type Words,
} from "./model";
import { useCamera, type Camera, type Placed } from "./useCamera";

type Spot = { x: number; y: number };
type Act =
  | { on: "ink"; item: Ink; at: number; touch: boolean; still: Spot; hold?: ReturnType<typeof setTimeout> }
  /** from its first corner to the pointer; `off` is how far the pointer is from the other corner */
  | { on: "shape"; item: Shape | Ink; off: Spot }
  | { on: "rub"; x: number; y: number; r: number; hit: boolean }
  | { on: "move"; x: number; y: number; dx: number; dy: number }
  | { on: "size"; x: number; y: number; far: number; by: number }
  | { on: "lasso"; loop: number[]; add: boolean }
  | { on: "pan"; id: number; x: number; y: number; vx: number; vy: number; t: number }
  | { on: "pinch"; far: number; zoom: number; x: number; y: number };
type Editing = Words & { fresh: boolean };

/** What the window can ask of the paper. */
export type Eye = Pick<Camera, "centre" | "glide" | "go">;

export type SheetData = Placed & {
  items: Item[];
  /** the lines on plain paper; null when something is drawn under it */
  paper: Paper | null;
  /** draws what lies under it, so many dots wide */
  ground: ((width: number, stop: AbortSignal) => Promise<HTMLCanvasElement | null>) | null;
  /** stands above the first page of a chapter */
  title: string | null;
  /** not there yet; "failed" when it could not be fetched */
  state: "ready" | "loading" | "failed" | "locked";
  /** what opens it, when it is locked */
  lock?: string;
};

/** The page itself, drawn again finer when one comes nearer. */
const Ground = memo(function Ground({ draw, width }: { draw: NonNullable<SheetData["ground"]>; width: number }) {
  const at = useRef<HTMLDivElement>(null);
  const [there, setThere] = useState(false);
  useEffect(() => {
    const stop = new AbortController();
    // a page that only flies past is not drawn at all
    const soon = setTimeout(() => {
      draw(width, stop.signal)
        .then((canvas) => {
          if (stop.signal.aborted || !canvas || !at.current) return;
          canvas.className = "block size-full";
          at.current.replaceChildren(canvas);
          setThere(true);
        })
        .catch(() => {});
    }, 70);
    return () => {
      clearTimeout(soon);
      stop.abort();
    };
  }, [draw, width]);
  useEffect(() => {
    const el = at.current;
    // a tablet keeps the memory of a canvas until it is made small
    return () => el?.querySelectorAll("canvas").forEach((c) => (c.width = c.height = 0));
  }, []);
  return (
    <>
      {there ? null : <div className="skeleton absolute inset-0" />}
      <div ref={at} className="pointer-events-none absolute inset-0" aria-hidden />
    </>
  );
});

/**
 * Pages one under another to write on, with the manners of a note app on a tablet:
 * - a stylus writes, and from then on a finger only moves the paper;
 * - two fingers move and zoom it, and it glides on when let go;
 * - a double tap with two fingers undoes, with three redoes;
 * - holding still at the end of a stroke makes it a straight line or a shape;
 * - a loop drawn round things takes hold of them.
 * With a mouse the wheel moves it, Ctrl and the wheel zoom, and Space or the
 * middle button drags.
 */
export function Surface({
  stack,
  anchor,
  more,
  sheets,
  active,
  onActive,
  onLook,
  onRetry,
  hold,
  eye,
  picked,
  setPicked,
  show,
  commit,
  onUndo,
  onRedo,
}: {
  /** every page known so far, and the ones near enough to be drawn */
  stack: Placed[];
  anchor: string;
  /** the pages after these are still being fetched */
  more: boolean;
  sheets: SheetData[];
  /** the page being written on */
  active: string;
  onActive: (id: string) => void;
  onLook: (from: number, to: number) => void;
  onRetry: () => void;
  hold: Hold;
  eye: RefObject<Eye | null>;
  picked: ReadonlySet<string>;
  setPicked: (ids: Set<string>) => void;
  /** something under way on the page being written on, but not a step of its own yet */
  show: (items: Item[]) => void;
  /** finished: one step that undo takes back */
  commit: (items: Item[]) => void;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const { tt } = useT();
  const here = sheets.find((s) => s.id === active);
  const items = here?.items ?? NONE;
  const top = here?.top ?? 0;
  const height = here?.height ?? 0;
  const [grain, setGrain] = useState(1400);
  const view = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const live = useRef<SVGPathElement>(null);
  const loop = useRef<SVGPathElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const over = useRef<SVGSVGElement>(null);
  const percent = useRef<HTMLSpanElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const act = useRef<Act | null>(null);
  const fingers = useRef(new Map<number, Spot>());
  const tap = useRef({ t: 0, most: 0, still: true, from: new Map<number, Spot>() });
  const stylus = useRef(false);
  /** when the stylus last did anything: a resting palm must not undo its work */
  const wrote = useRef(-Infinity);
  const tapped = useRef({ t: -Infinity, most: 0 });
  const painting = useRef(0);
  const space = useRef(false);
  const latest = useRef(items);
  latest.current = items;
  const pattern = useId();
  /** how the things picked are being moved or sized, as a transform */
  const [change, setChange] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);

  const cam = useCamera({
    view,
    page,
    stack,
    anchor,
    more,
    onLook,
    onZoom: (z) => {
      if (percent.current) percent.current.textContent = `${Math.round(z * 100)}%`;
    },
    // drawn as fine as it is seen, in a few steps so it is not drawn all the time
    onRest: (pixels) => setGrain(pixels <= 1400 ? 1400 : pixels <= 2600 ? 2600 : 4800),
  });
  const { k, width } = cam;
  useEffect(() => {
    eye.current = { centre: cam.centre, glide: cam.glide, go: cam.go };
  });

  /* ------------------------------------------------------ wheel and touch */

  const camNow = useRef(cam);
  camNow.current = cam;
  useEffect(() => {
    const el = view.current!;
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest("textarea")) return;
      e.preventDefault();
      const c = camNow.current;
      const b = el.getBoundingClientRect();
      const [x, y] = [e.clientX - b.left, e.clientY - b.top];
      const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? b.height : 1;
      const dy = e.deltaY * unit;
      if (e.ctrlKey || e.metaKey) {
        // a notch of a wheel glides; a trackpad is followed as it is
        if (Math.abs(dy) >= 50) c.glide(dy < 0 ? 1.2 : 1 / 1.2, x, y);
        else c.pinch(Math.max(c.least(), c.cam.current.z * Math.exp(-dy * 0.011)), x, y);
      } else if (e.shiftKey && !e.deltaX) c.scroll(dy, 0);
      else c.scroll(e.deltaX * unit, dy);
    };
    // Safari on an iPad would otherwise scroll, select, or take a stroke for
    // handwriting to turn into text, halfway through a line
    const still = (e: TouchEvent) => {
      if (!(e.target as Element).closest("textarea, button")) e.preventDefault();
    };
    const key = (e: KeyboardEvent) => {
      if (e.code !== "Space" || (e.target as Element).closest?.("input, textarea, button, video")) return;
      space.current = e.type === "keydown";
      if (el.closest("[data-board-box]")?.contains(document.activeElement)) e.preventDefault();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("touchstart", still, { passive: false });
    el.addEventListener("touchmove", still, { passive: false });
    addEventListener("keydown", key);
    addEventListener("keyup", key);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("touchstart", still);
      el.removeEventListener("touchmove", still);
      removeEventListener("keydown", key);
      removeEventListener("keyup", key);
    };
  }, []);

  /* -------------------------------------------------------------- drawing */

  const topNow = useRef(top);
  topNow.current = top;
  /** Where something is on the page being written on. */
  const at = (e: { clientX: number; clientY: number }): Spot => {
    const b = page.current!.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * PAGE_W, y: ((e.clientY - b.top) / b.width) * PAGE_W - topNow.current };
  };
  const inView = (x: number, y: number): Spot => {
    const b = view.current!.getBoundingClientRect();
    return { x: x - b.left, y: y - b.top };
  };
  const topmost = (x: number, y: number) => [...latest.current].reverse().find((i) => touches(i, x, y, 8 / cam.live()));

  /** What is being drawn lives on a sheet of its own, so nothing under it is painted again. */
  const trace = () => {
    const a = act.current;
    const el = live.current!;
    loop.current!.setAttribute("d", a?.on === "lasso" && a.loop.length > 4 ? `M${a.loop.join(" ")}` : "");
    if (a?.on !== "ink" && a?.on !== "shape") return el.setAttribute("d", "");
    const i = a.item;
    const brush = i.k === "brush";
    el.setAttribute("d", pathOf(i));
    el.setAttribute("fill", brush ? i.c : "none");
    el.setAttribute("stroke", brush ? "none" : i.c);
    el.setAttribute("stroke-width", String(i.w));
    el.style.opacity = i.k === "mark" ? String(MARK_ALPHA) : "1";
    over.current!.style.mixBlendMode = i.k === "mark" ? "multiply" : "normal";
  };
  /** A stylus reports up to 240 times a second; the screen shows fewer. */
  const soon = () => {
    if (!painting.current) {
      painting.current = requestAnimationFrame(() => {
        painting.current = 0;
        trace();
      });
    }
  };
  const drop = () => {
    const a = act.current;
    if (a?.on === "ink") clearTimeout(a.hold);
    if (a?.on === "rub" && a.hit) commit(latest.current);
    act.current = null;
    setChange(null);
    trace();
  };

  /** How wide a brush is here: by pressure from a stylus, else by speed. */
  const swell = (a: Extract<Act, { on: "ink" }>, e: PointerEvent, gone: number) => {
    const last = a.item.p.at(-1);
    if (e.pointerType === "pen" && e.pressure > 0) {
      const want = a.item.w * (0.22 + e.pressure * 1.25);
      return last === undefined ? want : last * 0.5 + want * 0.5;
    }
    const speed = gone / Math.max(1, e.timeStamp - a.at);
    const want = a.item.w * (0.3 + 0.85 / (1 + speed * 0.55));
    return last === undefined ? a.item.w * 0.6 : last * 0.78 + want * 0.22;
  };

  const draw = (a: Extract<Act, { on: "ink" }>, e: PointerEvent) => {
    const { p } = a.item;
    const brush = a.item.k === "brush";
    const s = brush ? 3 : 2;
    let { x, y } = at(e);
    const [lx, ly] = [p.at(-s), p.at(1 - s)];
    let gone = 0;
    if (lx !== undefined && ly !== undefined) {
      // a mouse or a finger trembles; a stylus is followed to the letter
      if (e.pointerType !== "pen") [x, y] = [lx + (x - lx) * 0.62, ly + (y - ly) * 0.62];
      gone = Math.hypot(x - lx, y - ly);
      if (gone < 0.5 / cam.live()) return;
    }
    const w = brush ? swell(a, e, gone) : 0;
    p.push(x, y);
    if (brush) p.push(w);
    a.at = e.timeStamp;
  };

  /** Held still for a moment: make it neat, and let the pointer go on sizing it. */
  const wait = (a: Extract<Act, { on: "ink" }>, e: PointerEvent) => {
    if (a.hold && Math.hypot(e.clientX - a.still.x, e.clientY - a.still.y) < 5) return;
    a.still = { x: e.clientX, y: e.clientY };
    clearTimeout(a.hold);
    a.hold = setTimeout(() => {
      if (act.current !== a) return;
      const better = neat(a.item);
      if (!better) return;
      const { x, y } = at({ clientX: a.still.x, clientY: a.still.y });
      act.current = { on: "shape", item: better, off: { x: x - better.p[2]!, y: y - better.p[3]! } };
      trace();
    }, 520);
  };

  const rub = (a: Extract<Act, { on: "rub" }>, x: number, y: number) => {
    let changed = false;
    const next = latest.current.flatMap((i) => {
      const left = rubbed(i, a.x, a.y, x, y, a.r);
      if (left) changed = true;
      return left ?? [i];
    });
    a.x = x;
    a.y = y;
    if (!changed) return;
    a.hit = true;
    latest.current = next;
    show(next);
  };

  const circle = (e: { clientX: number; clientY: number } | null) => {
    const el = ring.current!;
    el.style.display = e ? "" : "none";
    if (!e) return;
    const { x, y } = at(e);
    el.setAttribute("cx", String(x));
    el.setAttribute("cy", String(y));
    el.setAttribute("r", String(hold.size / 2));
  };

  useEffect(() => {
    if (hold.tool !== "eraser") circle(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hold.tool]);

  /* ------------------------------------------------------------- pointers */

  const box = joined(items.filter((i) => picked.has(i.id)).map(boxOf));
  const pad = 10;

  const pan = (e: Press<HTMLDivElement>): Act => ({ on: "pan", id: e.pointerId, x: e.clientX, y: e.clientY, vx: 0, vy: 0, t: e.timeStamp });

  const again = useRef<(e: Press<HTMLDivElement>) => void>(() => {});
  const down = (e: Press<HTMLDivElement>) => {
    if ((e.target as Element).closest("button, textarea")) return;
    const finger = e.pointerType === "touch";
    if (e.pointerType === "pen") {
      stylus.current = true;
      wrote.current = e.timeStamp;
      // a palm that landed first was not meant
      if (act.current) drop();
    }
    cam.stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (finger) {
      const all = fingers.current;
      all.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (all.size === 1) tap.current = { t: e.timeStamp, most: 1, still: true, from: new Map() };
      tap.current.from.set(e.pointerId, { x: e.clientX, y: e.clientY });
      tap.current.most = Math.max(tap.current.most, all.size);
      if (all.size > 1) {
        // a stylus at work is not disturbed by a hand
        if (act.current && act.current.on !== "pan" && act.current.on !== "pinch" && stylus.current) return;
        drop();
        const [a, b] = [...all.values()] as [Spot, Spot];
        act.current = { on: "pinch", far: Math.hypot(a.x - b.x, a.y - b.y), zoom: cam.cam.current.z, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        return;
      }
    }
    if (act.current || e.button === 2) return;
    // leaving the words is what this press was for; a tablet does not do it by itself
    if (editing) return area.current?.blur();
    if (e.button === 1 || space.current || (finger && stylus.current)) {
      e.preventDefault();
      act.current = pan(e);
      return;
    }
    const y0 = at(e).y + topNow.current;
    const under = sheets.find((s) => y0 >= s.top - 14 && y0 < s.top + s.height + 14);
    if (under && under.state !== "ready") return;
    if (under && under.id !== active) {
      // another page: it is the one written on from now, starting with this press
      flushSync(() => onActive(under.id));
      fingers.current.delete(e.pointerId);
      return again.current(e);
    }
    const { x, y } = at(e);
    // the other end of some styluses
    const tool = e.buttons & 32 ? "eraser" : hold.tool;
    if (tool === "pen" || tool === "brush" || tool === "mark") {
      const a: Act = {
        on: "ink",
        item: { id: newId(), k: tool, c: hold.color, w: hold.size, p: [] },
        at: e.timeStamp,
        touch: finger,
        still: { x: e.clientX, y: e.clientY },
      };
      act.current = a;
      draw(a, e.nativeEvent);
      trace();
    } else if (tool === "eraser") {
      const a: Act = { on: "rub", x, y, r: (hold.tool === "eraser" ? hold.size : 36) / 2, hit: false };
      act.current = a;
      rub(a, x, y);
    } else if (tool === "shape") {
      act.current = { on: "shape", item: { id: newId(), k: hold.shape, c: hold.color, w: hold.size, p: [x, y, x, y] }, off: { x: 0, y: 0 } };
    } else if (tool === "text") {
      const there = topmost(x, y);
      e.preventDefault();
      if (there?.k === "text") setEditing({ ...there, fresh: false });
      else setEditing({ id: newId(), k: "text", c: hold.color, s: hold.size, x, y: y - hold.size * 0.75, t: "", fresh: true });
    } else {
      const reach = (finger || e.pointerType === "pen" ? 26 : 14) / cam.live();
      if (box && Math.hypot(x - box.x1 - pad, y - box.y1 - pad) < reach) {
        act.current = { on: "size", x: box.x0, y: box.y0, far: Math.hypot(x - box.x0, y - box.y0), by: 1 };
        return;
      }
      const there = topmost(x, y);
      const inside = box && x > box.x0 - pad && x < box.x1 + pad && y > box.y0 - pad && y < box.y1 + pad;
      if (there && !picked.has(there.id) && !inside) setPicked(new Set(e.shiftKey ? [...picked, there.id] : [there.id]));
      if (there || inside) act.current = { on: "move", x, y, dx: 0, dy: 0 };
      else {
        if (!e.shiftKey && picked.size) setPicked(new Set());
        act.current = { on: "lasso", loop: [x, y], add: e.shiftKey };
      }
    }
  };

  again.current = down;

  const move = (e: Press<HTMLDivElement>) => {
    const finger = e.pointerType === "touch";
    if (hold.tool === "eraser") circle(finger && stylus.current ? null : e);
    if (fingers.current.has(e.pointerId)) {
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const from = tap.current.from.get(e.pointerId);
      if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) tap.current.still = false;
    }
    const a = act.current;
    if (!a) return;
    if (a.on === "pinch") {
      const [p, q] = [...fingers.current.values()];
      if (!p || !q) return;
      const [x, y] = [(p.x + q.x) / 2, (p.y + q.y) / 2];
      cam.drag(x - a.x, y - a.y);
      a.x = x;
      a.y = y;
      const v = inView(x, y);
      cam.pinch(a.zoom * (Math.hypot(p.x - q.x, p.y - q.y) / (a.far || 1)), v.x, v.y);
      return;
    }
    if (a.on === "pan") {
      if (e.pointerId !== a.id) return;
      const [dx, dy, dt] = [e.clientX - a.x, e.clientY - a.y, Math.max(1, e.timeStamp - a.t)];
      cam.drag(dx, dy);
      a.vx = a.vx * 0.6 + (dx / dt) * 0.4;
      a.vy = a.vy * 0.6 + (dy / dt) * 0.4;
      a.x = e.clientX;
      a.y = e.clientY;
      a.t = e.timeStamp;
      return;
    }
    // a palm resting while the stylus writes
    if (finger && stylus.current) return;
    if (e.pointerType === "pen") wrote.current = e.timeStamp;
    const { x, y } = at(e);
    if (a.on === "ink") {
      const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const one of all.length ? all : [e.nativeEvent]) draw(a, one);
      wait(a, e.nativeEvent);
      soon();
    } else if (a.on === "shape") {
      const [x0, y0] = a.item.p as [number, number];
      let [dx, dy] = [x - a.off.x - x0, y - a.off.y - y0];
      if (e.shiftKey) {
        if (a.item.k === "rect" || a.item.k === "oval") {
          const side = Math.max(Math.abs(dx), Math.abs(dy));
          [dx, dy] = [Math.sign(dx || 1) * side, Math.sign(dy || 1) * side];
        } else {
          const turn = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
          const far = Math.hypot(dx, dy);
          [dx, dy] = [Math.cos(turn) * far, Math.sin(turn) * far];
        }
      }
      a.item.p = [x0, y0, x0 + dx, y0 + dy].map((v) => Math.round(v * 10) / 10);
      trace();
    } else if (a.on === "rub") rub(a, x, y);
    else if (a.on === "move") {
      a.dx = x - a.x;
      a.dy = y - a.y;
      setChange(`translate(${a.dx} ${a.dy})`);
    } else if (a.on === "size") {
      a.by = Math.max(0.1, Math.hypot(x - a.x, y - a.y) / (a.far || 1));
      setChange(`translate(${a.x} ${a.y}) scale(${a.by}) translate(${-a.x} ${-a.y})`);
    } else {
      a.loop.push(Math.round(x), Math.round(y));
      trace();
    }
  };

  const up = (e: Press<HTMLDivElement>) => {
    const gone = e.type === "pointercancel";
    if (fingers.current.delete(e.pointerId) && !fingers.current.size && !gone) {
      const { t, most, still } = tap.current;
      if (still && most > 1 && e.timeStamp - t < 320 && e.timeStamp - wrote.current > 700) {
        const twice = tapped.current.most === most && t - tapped.current.t < 420;
        tapped.current = twice ? { t: -Infinity, most: 0 } : { t: e.timeStamp, most };
        act.current = null;
        cam.home(false);
        if (twice && most === 2) onUndo();
        else if (twice && most === 3) onRedo();
        return;
      }
    }
    const a = act.current;
    if (!a) return;
    if (a.on === "pinch") {
      const [left] = fingers.current;
      if (fingers.current.size > 1) return;
      const v = inView(a.x, a.y);
      cam.release(v.x, v.y);
      // the finger that stays goes on moving the paper
      act.current = left ? { on: "pan", id: left[0], ...left[1], vx: 0, vy: 0, t: e.timeStamp } : null;
      return;
    }
    if (a.on === "pan") {
      if (e.pointerId !== a.id) return;
      act.current = null;
      const idle = e.timeStamp - a.t > 60;
      cam.let(idle ? 0 : a.vx, idle ? 0 : a.vy);
      return;
    }
    if (e.pointerType === "touch" && stylus.current) return;
    act.current = null;
    if (a.on === "ink") {
      clearTimeout(a.hold);
      if (!(gone && a.touch) && a.item.p.length) commit([...latest.current, thinned(a.item, 0.45)]);
    } else if (a.on === "shape") {
      const [x0, y0, x1, y1] = a.item.p as [number, number, number, number];
      if (!gone && Math.hypot(x1 - x0, y1 - y0) > 8) commit([...latest.current, a.item]);
    } else if (a.on === "rub" && a.hit) commit(latest.current);
    else if (a.on === "move") {
      if (Math.hypot(a.dx, a.dy) * cam.live() > 2) commit(latest.current.map((i) => (picked.has(i.id) ? moved(i, a.dx, a.dy) : i)));
    } else if (a.on === "size") {
      if (a.by !== 1) commit(latest.current.map((i) => (picked.has(i.id) ? scaled(i, a.x, a.y, a.by) : i)));
    } else if (a.on === "lasso" && a.loop.length > 8) {
      setPicked(new Set([...(a.add ? picked : []), ...latest.current.filter((i) => circled(i, a.loop)).map((i) => i.id)]));
    }
    setChange(null);
    trace();
  };

  /* ---------------------------------------------------------------- words */

  useEffect(() => {
    if (editing) area.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);

  const written = () => {
    if (!editing) return;
    const { fresh, ...words } = editing;
    words.t = words.t.replace(/\s+$/, "");
    setEditing(null);
    if (!words.t) {
      if (!fresh) commit(latest.current.filter((i) => i.id !== words.id));
      return;
    }
    const before = latest.current.find((i) => i.id === words.id);
    if (before?.k === "text" && before.t === words.t) return;
    commit(fresh ? [...latest.current, words] : latest.current.map((i) => (i.id === words.id ? words : i)));
  };
  const size = editing ? wordsSize(editing.t || " ", editing.s) : null;
  const cursor = hold.tool === "eraser" ? "none" : hold.tool === "text" ? "text" : hold.tool === "select" ? "default" : "crosshair";
  const layer = "absolute inset-0 size-full overflow-hidden";
  const frame = `0 0 ${PAGE_W} ${height}`;
  const round = "grid size-8 place-items-center rounded-full text-ink transition-colors hover:bg-surface pointer-coarse:size-10";

  return (
    <div
      ref={view}
      className="relative min-h-0 flex-1 select-none overflow-hidden bg-[#e6eaf1]"
      style={{ touchAction: "none", cursor, WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => circle(null)}
      onContextMenu={(e) => e.preventDefault()}
      onDoubleClick={(e) => {
        const { x, y } = at(e);
        const there = hold.tool === "select" ? topmost(x, y) : null;
        if (there?.k === "text") setEditing({ ...there, fresh: false });
      }}
    >
      <div
        ref={page}
        className="absolute left-0 top-0 origin-top-left will-change-transform"
        style={{ width, visibility: cam.ready ? undefined : "hidden" }}
      >
        {sheets.map((s) => (
          <div key={s.id} className="absolute inset-x-0" style={{ top: s.top * k, height: s.height * k }}>
            {s.title ? (
              <p
                className="absolute inset-x-0 truncate font-bold text-[#4b5568]"
                style={{ bottom: `calc(100% + ${22 * k}px)`, fontSize: Math.max(12, 34 * k), lineHeight: 1.5 }}
              >
                {s.title}
              </p>
            ) : null}
            {s.state === "locked" ? (
              <div className="absolute inset-0 grid place-content-center justify-items-center gap-2 rounded-xl border-2 border-dashed border-[#aeb8c8] bg-[#dbe1ea] px-5 text-center text-sm font-medium leading-relaxed text-[#4b5568]">
                <span className="grid size-10 place-items-center rounded-full bg-white text-ink">
                  <Lock size={18} />
                </span>
                {s.lock}
              </div>
            ) : (
            <div
              className="absolute inset-0 bg-white shadow-[0_1px_2px_rgba(16,24,40,.08),0_8px_24px_rgba(16,24,40,.10)]"
              role="img"
              aria-label={tt("Paper to write on", "กระดาษสำหรับเขียน")}
            >
              {s.state === "loading" ? <div className="skeleton absolute inset-0" /> : null}
              {s.state === "failed" ? (
                <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 text-sm text-muted">
                  {tt("These pages could not be opened.", "เปิดหน้าเหล่านี้ไม่สำเร็จ")}
                  <button type="button" onClick={onRetry} className="rounded-lg border border-line px-3 py-2 font-medium text-ink hover:bg-surface">
                    {tt("Try again", "ลองอีกครั้ง")}
                  </button>
                </div>
              ) : null}
              {s.ground ? <Ground draw={s.ground} width={grain} /> : null}
              <svg viewBox={`0 0 ${PAGE_W} ${s.height}`} className={layer}>
                {s.paper ? <Ruling paper={s.paper} id={`${pattern}${s.id}`} /> : null}
                {s.id === active ? (
                  items.map((i) =>
                    i.id === editing?.id ? null : picked.has(i.id) && change ? (
                      <g key={i.id} transform={change}>
                        <Drawn i={i} />
                      </g>
                    ) : (
                      <Drawn key={i.id} i={i} />
                    ),
                  )
                ) : (
                  <Ink items={s.items} />
                )}
              </svg>
            </div>
            )}
          </div>
        ))}
        <div className="absolute inset-x-0" style={{ top: top * k, height: height * k }}>
        <svg ref={over} viewBox={frame} className={`${layer} pointer-events-none`} aria-hidden>
          <path ref={live} strokeLinecap="round" strokeLinejoin="round" />
          <path ref={loop} fill="rgba(0,107,255,.07)" stroke="#006bff" strokeWidth={1.6 / k} strokeDasharray={`${6 / k} ${4 / k}`} strokeLinejoin="round" />
          {box ? (
            <g transform={change ?? undefined}>
              <rect
                x={box.x0 - pad}
                y={box.y0 - pad}
                width={box.x1 - box.x0 + pad * 2}
                height={box.y1 - box.y0 + pad * 2}
                rx={8}
                fill="rgba(0,107,255,.04)"
                stroke="#006bff"
                strokeWidth={1.5 / k}
                strokeDasharray={`${5 / k} ${4 / k}`}
              />
              <circle cx={box.x1 + pad} cy={box.y1 + pad} r={6.5 / k} fill="#fff" stroke="#006bff" strokeWidth={2.5 / k} />
            </g>
          ) : null}
          <circle ref={ring} style={{ display: "none" }} fill="rgba(255,255,255,.55)" stroke="#1a2233" strokeWidth={1.5 / k} />
        </svg>
        {box && !change ? (
          <button
            type="button"
            aria-label={tt("Delete what is selected", "ลบสิ่งที่เลือก")}
            onClick={() => {
              commit(items.filter((i) => !picked.has(i.id)));
              setPicked(new Set());
            }}
            className="absolute grid size-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-ink text-white shadow-md transition-transform active:scale-95 pointer-coarse:size-10"
            style={{ left: Math.min(width - 16, (box.x1 + pad) * k), top: Math.max(16, (box.y0 - pad) * k) }}
          >
            <Trash2 size={15} />
          </button>
        ) : null}
        {editing && size ? (
          <textarea
            ref={area}
            value={editing.t}
            aria-label={tt("Text", "ข้อความ")}
            spellCheck={false}
            onChange={(e) => setEditing({ ...editing, t: e.target.value.slice(0, 4000) })}
            onBlur={written}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") e.currentTarget.blur();
            }}
            wrap="off"
            className="absolute origin-top-left select-text resize-none overflow-hidden rounded-[4px] bg-white/70 p-0 font-medium outline-2 outline-offset-4 outline-brand"
            style={{
              left: editing.x * k,
              top: editing.y * k,
              // written at its real size and scaled, so a phone does not zoom in on small type
              transform: `scale(${k})`,
              fontSize: editing.s,
              lineHeight: LINE,
              color: editing.c,
              width: size.w + editing.s,
              height: size.h,
              cursor: "text",
            }}
          />
        ) : null}
        </div>
      </div>

      <div className="absolute bottom-3 right-3 z-10 flex cursor-default items-center rounded-full bg-white/95 p-0.5 shadow-[0_0_0_1px_rgba(16,24,40,.08),0_4px_14px_rgba(16,24,40,.14)]">
        <button type="button" className={round} onClick={() => cam.glide(0.8)} aria-label={tt("Zoom out", "ซูมออก")}>
          <Minus size={16} />
        </button>
        <button
          type="button"
          className="min-w-12 rounded-full text-center text-xs font-medium tabular-nums hover:text-brand pointer-coarse:h-10"
          onClick={() => cam.glide(0)}
          title={tt("Fit the width", "พอดีความกว้าง")}
        >
          <span ref={percent}>100%</span>
        </button>
        <button type="button" className={round} onClick={() => cam.glide(1.25)} aria-label={tt("Zoom in", "ซูมเข้า")}>
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}

const NONE: Item[] = [];
const Ink = memo(function Ink({ items }: { items: Item[] }) {
  return items.map((i) => <Drawn key={i.id} i={i} />);
});

/** The colour or size of what is selected, changed to what was just chosen. */
export function restyled(items: Item[], picked: ReadonlySet<string>, p: { c?: string; step?: number }, sizes: Record<string, readonly number[]>): Item[] {
  return items.map((i) => {
    if (!picked.has(i.id) || i.k === "sticker") return i;
    const next = p.c ? { ...i, c: p.c } : { ...i };
    if (p.step !== undefined) {
      const size = sizes[i.k === "text" ? "text" : isInk(i) ? i.k : "shape"]![p.step]!;
      if (next.k === "text") next.s = size;
      else if (next.k === "brush") {
        const by = size / next.w;
        next.p = next.p.map((v, n) => (n % 3 === 2 ? v * by : v));
        next.w = size;
      } else next.w = size;
    }
    return next;
  });
}
