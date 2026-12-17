import { paintSticker } from "./stickers";

/**
 * What is on a whiteboard, and the geometry of drawing, rubbing out and moving
 * it. A page is 1600 units wide whatever the screen, so a board looks the same
 * everywhere and in an export.
 */

export const PAGE_W = 1600;
export const BLANK_H = 2263;
export const MAX_BOARD_PAGES = 200;
/** A server action takes about a megabyte; one page stays well under it. */
export const MAX_PAGE_CHARS = 700_000;

export type InkKind = "pen" | "brush" | "mark";
export type ShapeKind = "line" | "arrow" | "rect" | "oval";

/** A line drawn by hand: x, y in turn; a brush adds its width at each point. */
export type Ink = { id: string; k: InkKind; c: string; w: number; p: number[] };
/** From one corner or end to the other. */
export type Shape = { id: string; k: ShapeKind; c: string; w: number; p: number[] };
export type Words = { id: string; k: "text"; c: string; s: number; x: number; y: number; t: string };
export type Stuck = { id: string; k: "sticker"; n: string; x: number; y: number; w: number };
export type Item = Ink | Shape | Words | Stuck;

export const PAPERS = ["dots", "grid", "lines", "plain"] as const;
export type Paper = (typeof PAPERS)[number];

export type Box = { x0: number; y0: number; x1: number; y1: number };

export const LINE = 1.5;
/** How see-through a highlighter is. */
export const MARK_ALPHA = 0.38;

let serial = 0;
export const newId = () => `${Date.now().toString(36)}${(serial++).toString(36)}`;

export const isInk = (i: Item): i is Ink => i.k === "pen" || i.k === "brush" || i.k === "mark";
const stride = (i: Ink) => (i.k === "brush" ? 3 : 2);
const r1 = (n: number) => Math.round(n * 10) / 10;

/* ---------------------------------------------------------------- shapes */

/** A smooth way through the points, bending at the middle of each step. */
function smooth(pts: [number, number][], start = "M") {
  const [a] = pts;
  if (!a) return "";
  let d = `${start}${r1(a[0])} ${r1(a[1])}`;
  if (pts.length === 1) return `${d}l.01 0`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i]!;
    const [nx, ny] = pts[i + 1]!;
    d += `Q${r1(x)} ${r1(y)} ${r1((x + nx) / 2)} ${r1((y + ny) / 2)}`;
  }
  const end = pts.at(-1)!;
  return `${d}L${r1(end[0])} ${r1(end[1])}`;
}

/** The outline of a brush stroke, down one side and back up the other. */
function ribbon(p: number[]) {
  const n = p.length / 3;
  if (n < 2) {
    const r = r1((p[2] ?? 4) / 2);
    return `M${r1(p[0]! - r)} ${r1(p[1]!)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  }
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 3;
    const b = Math.min(n - 1, i + 1) * 3;
    const dx = p[b]! - p[a]!;
    const dy = p[b + 1]! - p[a + 1]!;
    const len = Math.hypot(dx, dy) || 1;
    const half = p[i * 3 + 2]! / 2;
    const x = p[i * 3]!;
    const y = p[i * 3 + 1]!;
    left.push([x - (dy / len) * half, y + (dx / len) * half]);
    right.push([x + (dy / len) * half, y - (dx / len) * half]);
  }
  return `${smooth(left)}${smooth(right.reverse(), "L")}Z`;
}

/** The path of anything but words. A brush is filled, the rest are lines. */
export function pathOf(i: Ink | Shape): string {
  if (i.k === "brush") return ribbon(i.p);
  if (isInk(i)) {
    const pts: [number, number][] = [];
    for (let n = 0; n < i.p.length; n += 2) pts.push([i.p[n]!, i.p[n + 1]!]);
    return smooth(pts);
  }
  const [x0, y0, x1, y1] = i.p as [number, number, number, number];
  if (i.k === "line") return `M${x0} ${y0}L${x1} ${y1}`;
  if (i.k === "arrow") {
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const size = Math.min(14 + i.w * 3, Math.hypot(x1 - x0, y1 - y0) * 0.6);
    const side = (turn: number) => `${r1(x1 - Math.cos(angle + turn) * size)} ${r1(y1 - Math.sin(angle + turn) * size)}`;
    return `M${x0} ${y0}L${x1} ${y1}M${side(0.5)}L${x1} ${y1}L${side(-0.5)}`;
  }
  const [l, t, w, h] = [Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)];
  if (i.k === "rect") return `M${l} ${t}h${w}v${h}h${-w}Z`;
  const [rx, ry] = [w / 2, h / 2];
  return `M${l} ${t + ry}a${rx} ${ry} 0 1 0 ${w} 0a${rx} ${ry} 0 1 0 ${-w} 0Z`;
}

/* ----------------------------------------------------------------- words */

let ruler: CanvasRenderingContext2D | null = null;
export const boardFont = (size: number) => `500 ${size}px ${getComputedStyle(document.body).fontFamily}`;

export function wordsSize(t: string, s: number) {
  ruler ??= document.createElement("canvas").getContext("2d");
  const lines = t.split("\n");
  if (!ruler) return { w: t.length * s * 0.6, h: lines.length * s * LINE };
  ruler.font = boardFont(s);
  return { w: Math.max(...lines.map((l) => ruler!.measureText(l).width), s * 0.4), h: lines.length * s * LINE };
}

/* ------------------------------------------------------- where things are */

export function boxOf(i: Item): Box {
  if (i.k === "sticker") return { x0: i.x, y0: i.y, x1: i.x + i.w, y1: i.y + i.w };
  if (i.k === "text") {
    const { w, h } = wordsSize(i.t, i.s);
    return { x0: i.x, y0: i.y, x1: i.x + w, y1: i.y + h };
  }
  const step = isInk(i) ? stride(i) : 2;
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let n = 0; n < i.p.length; n += step) {
    b.x0 = Math.min(b.x0, i.p[n]!);
    b.x1 = Math.max(b.x1, i.p[n]!);
    b.y0 = Math.min(b.y0, i.p[n + 1]!);
    b.y1 = Math.max(b.y1, i.p[n + 1]!);
  }
  const pad = i.w / 2;
  return { x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad };
}

export const joined = (boxes: Box[]): Box | null =>
  boxes.length
    ? {
        x0: Math.min(...boxes.map((b) => b.x0)),
        y0: Math.min(...boxes.map((b) => b.y0)),
        x1: Math.max(...boxes.map((b) => b.x1)),
        y1: Math.max(...boxes.map((b) => b.y1)),
      }
    : null;

export const meets = (a: Box, b: Box) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

/** How far a point is from a piece of line. */
function away(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** The straight pieces a shape is made of; an oval in 24 of them. */
function edges(i: Shape): number[] {
  const [x0, y0, x1, y1] = i.p as [number, number, number, number];
  if (i.k === "line" || i.k === "arrow") return [x0, y0, x1, y1];
  if (i.k === "rect") return [x0, y0, x1, y0, x1, y1, x0, y1, x0, y0];
  return Array.from({ length: 25 }, (_, n) => {
    const a = (n / 24) * Math.PI * 2;
    return [(x0 + x1) / 2 + (Math.cos(a) * (x1 - x0)) / 2, (y0 + y1) / 2 + (Math.sin(a) * (y1 - y0)) / 2];
  }).flat();
}

/** Whether a point is on something, give or take `slack`. */
export function touches(i: Item, x: number, y: number, slack: number): boolean {
  if (!meets(boxOf(i), { x0: x - slack, y0: y - slack, x1: x + slack, y1: y + slack })) return false;
  if (i.k === "text" || i.k === "sticker") return true;
  const step = isInk(i) ? stride(i) : 2;
  const p = isInk(i) ? i.p : edges(i);
  const reach = slack + i.w / 2;
  if (p.length <= step) return Math.hypot(x - p[0]!, y - p[1]!) <= reach;
  for (let n = 0; n + step < p.length; n += step) {
    if (away(x, y, p[n]!, p[n + 1]!, p[n + step]!, p[n + step + 1]!) <= reach) return true;
  }
  return false;
}

export function moved<T extends Item>(i: T, dx: number, dy: number): T {
  if (i.k === "text" || i.k === "sticker") return { ...i, x: r1(i.x + dx), y: r1(i.y + dy) };
  const step = isInk(i) ? stride(i) : 2;
  return { ...i, p: i.p.map((v, n) => (n % step === 0 ? r1(v + dx) : n % step === 1 ? r1(v + dy) : v)) };
}

/** Larger or smaller, holding on to one corner. */
export function scaled<T extends Item>(i: T, ox: number, oy: number, by: number): T {
  const at = (v: number, o: number) => r1(o + (v - o) * by);
  if (i.k === "text") return { ...i, x: at(i.x, ox), y: at(i.y, oy), s: r1(Math.max(8, i.s * by)) };
  if (i.k === "sticker") return { ...i, x: at(i.x, ox), y: at(i.y, oy), w: r1(i.w * by) };
  const step = isInk(i) ? stride(i) : 2;
  return { ...i, w: Math.max(1, r1(i.w * by)), p: i.p.map((v, n) => (n % step === 0 ? at(v, ox) : n % step === 1 ? at(v, oy) : r1(v * by))) };
}

/** Whether most of something lies within a loop drawn round it. */
export function circled(i: Item, loop: number[]): boolean {
  const within = (x: number, y: number) => {
    let odd = false;
    for (let a = 0, b = loop.length - 2; a < loop.length; b = a, a += 2) {
      const [ax, ay, bx, by] = [loop[a]!, loop[a + 1]!, loop[b]!, loop[b + 1]!];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
    }
    return odd;
  };
  if (!isInk(i)) {
    const b = boxOf(i);
    return within((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
  }
  const s = stride(i);
  let count = 0;
  for (let n = 0; n < i.p.length; n += s) if (within(i.p[n]!, i.p[n + 1]!)) count++;
  return count * 2 >= i.p.length / s;
}

/**
 * Held still at the end of a stroke, the pen meant something neater: a straight
 * line, a rectangle or an oval. Null when it looks like none of them.
 */
export function neat(i: Ink): Ink | Shape | null {
  const s = stride(i);
  const pts: [number, number][] = [];
  for (let n = 0; n < i.p.length; n += s) pts.push([i.p[n]!, i.p[n + 1]!]);
  if (pts.length < 3) return null;
  const [a, z] = [pts[0]!, pts.at(-1)!];
  const way = pts.reduce((sum, p, n) => (n ? sum + Math.hypot(p[0] - pts[n - 1]![0], p[1] - pts[n - 1]![1]) : 0), 0);
  const gap = Math.hypot(z[0] - a[0], z[1] - a[1]);
  if (way < 40) return null;
  const ends = [a[0], a[1], z[0], z[1]].map(r1);
  if (gap > way * 0.9 && Math.max(...pts.map((p) => away(p[0], p[1], ...a, ...z))) < gap * 0.09) {
    // a highlighter stays a highlighter
    return i.k === "mark" ? { ...i, p: ends } : { id: i.id, k: "line", c: i.c, w: i.k === "brush" ? i.w * 0.5 : i.w, p: ends };
  }
  if (gap > way * 0.22 || i.k === "mark") return null;
  const b = { x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) };
  const [w, h] = [b.x1 - b.x0, b.y1 - b.y0];
  if (Math.min(w, h) < 12) return null;
  // how much of its box the stroke goes round: all for a rectangle, 0.785 for an oval
  const area = Math.abs(pts.reduce((sum, p, n) => { const q = pts[(n + 1) % pts.length]!; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const share = area / (w * h);
  if (share < 0.62) return null;
  return { id: i.id, k: share > 0.87 ? "rect" : "oval", c: i.c, w: i.k === "brush" ? i.w * 0.5 : i.w, p: [b.x0, b.y0, b.x1, b.y1].map(r1) };
}

/* --------------------------------------------------------------- thinning */

/** Drop the points a line can do without. */
export function thinned(i: Ink, slack = 0.7): Ink {
  const s = stride(i);
  const n = i.p.length / s;
  if (n < 3) return { ...i, p: i.p.map(r1) };
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const work: [number, number][] = [[0, n - 1]];
  while (work.length) {
    const [a, b] = work.pop()!;
    let far = slack;
    let at = -1;
    for (let m = a + 1; m < b; m++) {
      let d = away(i.p[m * s]!, i.p[m * s + 1]!, i.p[a * s]!, i.p[a * s + 1]!, i.p[b * s]!, i.p[b * s + 1]!);
      // a brush also keeps the places where it swells
      if (s === 3) d = Math.max(d, Math.abs(i.p[m * 3 + 2]! - (i.p[a * 3 + 2]! + i.p[b * 3 + 2]!) / 2) / 3);
      if (d > far) [far, at] = [d, m];
    }
    if (at > 0) {
      keep[at] = 1;
      work.push([a, at], [at, b]);
    }
  }
  return { ...i, p: i.p.filter((_, m) => keep[Math.floor(m / s)]).map(r1) };
}

/* ------------------------------------------------------------ rubbing out */

/**
 * What is left of something after a rubber of radius `r` went from one point to
 * another. A hand-drawn line loses only the part that was touched; a shape or
 * words go whole. Null when it was missed.
 */
export function rubbed(i: Item, ax: number, ay: number, bx: number, by: number, r: number): Item[] | null {
  const path = { x0: Math.min(ax, bx) - r, y0: Math.min(ay, by) - r, x1: Math.max(ax, bx) + r, y1: Math.max(ay, by) + r };
  if (!meets(boxOf(i), path)) return null;
  if (!isInk(i)) {
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / r));
    for (let n = 0; n <= steps; n++) {
      if (touches(i, ax + ((bx - ax) * n) / steps, ay + ((by - ay) * n) / steps, r)) return [];
    }
    return null;
  }
  const s = stride(i);
  const reach = r + i.w / 4;
  const step = Math.max(2, r / 3);
  const runs: number[][] = [[]];
  let hit = false;
  const visit = (point: number[]) => {
    if (away(point[0]!, point[1]!, ax, ay, bx, by) <= reach) {
      hit = true;
      if (runs.at(-1)!.length) runs.push([]);
    } else runs.at(-1)!.push(...point);
  };
  visit(i.p.slice(0, s));
  for (let n = s; n < i.p.length; n += s) {
    const from = i.p.slice(n - s, n);
    const to = i.p.slice(n, n + s);
    const parts = Math.max(1, Math.ceil(Math.hypot(to[0]! - from[0]!, to[1]! - from[1]!) / step));
    for (let m = 1; m <= parts; m++) visit(from.map((v, q) => v + ((to[q]! - v) * m) / parts));
  }
  if (!hit) return null;
  return runs.filter((p) => p.length > s).map((p) => thinned({ ...i, id: newId(), p }, 0.4));
}

/* --------------------------------------------------------------- painting */

export function paint(g: CanvasRenderingContext2D, i: Item) {
  if (i.k === "sticker") return paintSticker(g, i.n, i.x, i.y, i.w);
  g.save();
  if (i.k === "text") {
    g.font = boardFont(i.s);
    g.fillStyle = i.c;
    g.textBaseline = "alphabetic";
    i.t.split("\n").forEach((line, n) => g.fillText(line, i.x, i.y + i.s * (1.1 + n * LINE)));
  } else {
    const path = new Path2D(pathOf(i));
    if (i.k === "brush") {
      g.fillStyle = i.c;
      g.fill(path);
    } else {
      g.strokeStyle = i.c;
      g.lineWidth = i.w;
      g.lineCap = g.lineJoin = "round";
      if (i.k === "mark") {
        g.globalAlpha = MARK_ALPHA;
        g.globalCompositeOperation = "multiply";
      }
      g.stroke(path);
    }
  }
  g.restore();
}
