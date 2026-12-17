import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { PAGE_W } from "./model";

/** One sheet of the stack: its place is counted from the top of the anchor. */
export type Placed = { id: string; top: number; height: number; /** room above it for a title */ head: number };

const EDGE = 18;
/** Room for the page and zoom buttons under the last line. */
const FOOT = 62;
const MOST = 8;

type Way =
  | { on: "fling"; vx: number; vy: number }
  | { on: "home" }
  | { on: "go"; top: number }
  | { on: "zoom"; z: number; x: number; y: number };

/**
 * Looking at the paper: where it lies and how near it is. While it moves only a
 * transform changes, which the graphics card does by itself, so nothing is laid
 * out or drawn again; once a zoom comes to rest the page is set at its real
 * size and every line is sharp. It carries on after a throw, gives a little at
 * its edges and comes back.
 */
export function useCamera({
  view,
  page,
  stack,
  anchor,
  more,
  onLook,
  onZoom,
  onRest,
}: {
  view: RefObject<HTMLDivElement | null>;
  page: RefObject<HTMLDivElement | null>;
  /** every sheet there is, from the first to the last */
  stack: Placed[];
  /** the sheet all places are counted from, so what is added above it moves nothing */
  anchor: string;
  /** pages below are still on their way: the end that is known is not the end, so it holds nothing back */
  more: boolean;
  /** what is in view after every move, in the units of the paper */
  onLook: (from: number, to: number) => void;
  /** every frame of a zoom, for the number that shows it */
  onZoom: (z: number) => void;
  /** at rest: how many real pixels wide the page is now */
  onRest: (pixels: number) => void;
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [shown, setShown] = useState(1);
  const cam = useRef({ x: 0, y: 0, z: 1 });
  const laid = useRef(1);
  const way = useRef<Way | null>(null);
  const frame = useRef(0);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const placed = useRef(false);
  const told = useRef({ onZoom, onRest, onLook });
  told.current = { onZoom, onRest, onLook };

  const fit = Math.max(160, size.w - EDGE * 2);
  const from = (stack[0]?.top ?? 0) - (stack[0]?.head ?? 0);
  const to = stack.length ? stack.at(-1)!.top + stack.at(-1)!.height + (more ? 4000 : 0) : PAGE_W;
  const box = useRef({ ...size, fit, from, to });
  const known = useRef({ anchor, stack });

  useEffect(() => {
    const el = view.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);

  const api = useMemo(() => {
    /** Small enough to see several pages at once. */
    const least = () => 0.35;
    /** Where the paper may lie along one side. */
    const range = (room: number, long: number, foot: number): [number, number] =>
      long + EDGE + foot <= room ? [(room - long - foot + EDGE) / 2, (room - long - foot + EDGE) / 2] : [room - long - foot, EDGE];
    const ranges = () => {
      const { w, h, fit: f, from: a, to: b } = box.current;
      const pw = f * cam.current.z;
      const k = pw / PAGE_W;
      const [low, high] = range(h, (b - a) * k, FOOT);
      return { x: range(w, pw, EDGE), y: [low - a * k, high - a * k] as [number, number] };
    };
    const inside = (v: number, [a, b]: [number, number]) => Math.min(b, Math.max(a, v));

    const apply = () => {
      const { x, y, z } = cam.current;
      if (page.current) page.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${z / laid.current})`;
      const k = (box.current.fit * z) / PAGE_W;
      told.current.onLook(-y / k, (box.current.h - y) / k);
    };
    const stop = () => {
      cancelAnimationFrame(frame.current);
      way.current = null;
    };
    const settle = () => {
      clearTimeout(rest.current);
      rest.current = setTimeout(() => {
        setShown(cam.current.z);
        told.current.onRest(box.current.fit * cam.current.z * Math.min(devicePixelRatio || 1, 2));
      }, 140);
    };
    const zoomTo = (z: number, x: number, y: number) => {
      const c = cam.current;
      const by = z / c.z;
      cam.current = { x: x - (x - c.x) * by, y: y - (y - c.y) * by, z };
      told.current.onZoom(z);
      settle();
    };

    const run = (next: Way) => {
      stop();
      way.current = next;
      let last = performance.now();
      const step = (t: number) => {
        const dt = Math.min(40, t - last) || 8;
        last = t;
        const c = cam.current;
        const w = way.current;
        if (!w) return;
        const r = ranges();
        let more = true;
        if (w.on === "fling") {
          c.x += w.vx * dt;
          c.y += w.vy * dt;
          // beyond the edge it loses its speed much sooner
          w.vx *= Math.exp(-dt / (c.x === inside(c.x, r.x) ? 330 : 45));
          w.vy *= Math.exp(-dt / (c.y === inside(c.y, r.y) ? 330 : 45));
          if (Math.hypot(w.vx, w.vy) < 0.02) way.current = { on: "home" };
        } else if (w.on === "zoom") {
          const gap = Math.log(w.z / c.z);
          zoomTo(Math.abs(gap) < 0.002 ? w.z : c.z * Math.exp(gap * (1 - Math.exp(-dt / 55))), w.x, w.y);
          const now = cam.current;
          const r2 = ranges();
          now.x = inside(now.x, r2.x);
          now.y = inside(now.y, r2.y);
          more = now.z !== w.z;
        } else if (w.on === "go") {
          const want = inside(EDGE - (w.top * box.current.fit * c.z) / PAGE_W, r.y);
          c.y += (want - c.y) * (1 - Math.exp(-dt / 95));
          if (Math.abs(want - c.y) < 0.4) {
            c.y = want;
            more = false;
          }
        } else {
          const want = { x: inside(c.x, r.x), y: inside(c.y, r.y) };
          const a = 1 - Math.exp(-dt / 75);
          c.x += (want.x - c.x) * a;
          c.y += (want.y - c.y) * a;
          if (Math.hypot(want.x - c.x, want.y - c.y) < 0.3) {
            Object.assign(c, want);
            more = false;
          }
        }
        apply();
        if (more) frame.current = requestAnimationFrame(step);
        else way.current = null;
      };
      frame.current = requestAnimationFrame(step);
    };

    return {
      cam,
      apply,
      stop,
      least,
      /** Moved by hand; past its edge it follows only part of the way. */
      drag(dx: number, dy: number) {
        const r = ranges();
        const give = (v: number, d: number, [a, b]: [number, number]) => v + ((v < a && d < 0) || (v > b && d > 0) ? d * 0.32 : d);
        cam.current.x = give(cam.current.x, dx, r.x);
        cam.current.y = give(cam.current.y, dy, r.y);
        apply();
      },
      /** Moved by a wheel, which has its own momentum: it simply stops at the edge. */
      scroll(dx: number, dy: number) {
        stop();
        const r = ranges();
        cam.current.x = inside(cam.current.x - dx, r.x);
        cam.current.y = inside(cam.current.y - dy, r.y);
        apply();
      },
      /** Glide to where a sheet begins. */
      go(top: number) {
        run({ on: "go", top });
      },
      let(vx: number, vy: number) {
        run(Math.hypot(vx, vy) > 0.08 ? { on: "fling", vx, vy } : { on: "home" });
      },
      /** Two fingers: straight to it, a little past the limits if need be. */
      pinch(z: number, x: number, y: number) {
        stop();
        zoomTo(Math.min(MOST * 1.15, Math.max(least() * 0.75, z)), x, y);
        apply();
      },
      /** After two fingers: back within the limits. */
      release(x: number, y: number) {
        const z = Math.min(MOST, Math.max(least(), cam.current.z));
        if (z !== cam.current.z) run({ on: "zoom", z, x, y });
        else run({ on: "home" });
      },
      /** By a button or a notch of the wheel: it glides there. */
      glide(by: number, x?: number, y?: number) {
        const from = way.current?.on === "zoom" ? way.current.z : cam.current.z;
        const z = by === 0 ? 1 : Math.min(MOST, Math.max(least(), from * by));
        run({ on: "zoom", z, x: x ?? box.current.w / 2, y: y ?? box.current.h / 2 });
      },
      centre() {
        const { w, h, fit: f } = box.current;
        const k = (f * cam.current.z) / PAGE_W;
        return { x: (w / 2 - cam.current.x) / k, y: ((h - FOOT) / 2 - cam.current.y) / k };
      },
      home(now: boolean) {
        const r = ranges();
        if (!now) return run({ on: "home" });
        cam.current.x = inside(cam.current.x, r.x);
        cam.current.y = inside(cam.current.y, r.y);
        apply();
      },
    };
  }, [page]);

  // the new size and the transform that went with the old one change together
  useLayoutEffect(() => {
    const old = known.current;
    known.current = { anchor, stack };
    laid.current = shown;
    box.current = { ...size, fit, from, to };
    if (!size.w) return;
    const top = old.anchor === anchor ? 0 : old.stack.find((s) => s.id === anchor)?.top;
    if (!placed.current || top === undefined) {
      // opened, or gone to a place that was not laid out yet
      placed.current = true;
      api.stop();
      cam.current.y = EDGE + ((stack.find((s) => s.id === anchor)?.head ?? 0) * fit * cam.current.z) / PAGE_W;
    } else cam.current.y += (top * fit * cam.current.z) / PAGE_W;
    if (way.current) api.apply();
    else api.home(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, size, stack, anchor, more, api]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      clearTimeout(rest.current);
    },
    [],
  );

  const width = fit * shown;
  return { ...api, ready: size.w > 0, width, k: width / PAGE_W, live: useCallback(() => (box.current.fit * cam.current.z) / PAGE_W, []) };
}

export type Camera = ReturnType<typeof useCamera>;
