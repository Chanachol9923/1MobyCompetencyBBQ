"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, BookOpen, Check, LocateFixed, Lock, Play, type LucideIcon } from "lucide-react";
import { ChestArt } from "@/components/learning/journey/ChestArt";
import { stopHref, whyLocked } from "@/components/learning/journey/JourneyTrail";
import { pick } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { JourneyStop, PathStepView } from "@/server/journeys";
import type { KeepInside } from "@/server/plan-world";
import { travel } from "@/components/layout/TravelVeil";
import { Moby, type MobyMood } from "@/components/learning/Moby";
import type { Biome } from "./biomes";
import { GuardianArt } from "./KeepArt";


/* The room is measured in its own units: 800 of them from the top of the view
   to the bottom, whatever the screen. Depth runs away from the viewer. */
const VIEW = 800;
const LENS = 760;
/** how high the eye line is on the view, and where the floor meets its bottom */
const EYE = 150;
const FLOOR = 770;
const WALL = 440;
/** A stop or a course's board reaches this far from the middle at most. What
 *  stands beside the trail keeps outside it: nearer things only move outwards
 *  on the screen, so nothing there can ever cover what is on the trail. */
const CLEAR = 350;
const TALL = 820;
/** from one stop to the next, and how far in front of the viewer one stands when reached */
const GAP = 320;
const STAND = 300;
/** scroll needed per unit walked */
const PACE = 0.7;
const SIGHT = 2700;
const WALKED = "1moby-walk:";
/** Where the stops stand from the middle: to the left and to the right in turn,
 *  like the pillars, so a near one does not hide the next. */
const BEND = [0, -172, 160, -150, 178, -168, 150, -160];

type Spot = { key: string; x: number; d: number } & (
  | { kind: "course"; step: PathStepView; at: number }
  | { kind: "chest"; step: PathStepView; at: number }
  | { kind: "end" }
);

/** How a course stands on the trail, from its own stops. */
type CourseState = "done" | "current" | "open" | "locked";
function courseState(step: PathStepView): CourseState {
  if (step.state === "complete" || (step.stops.length > 0 && step.stops.every((n) => n.state === "done"))) return "done";
  if (step.stops.some((n) => n.state === "current")) return "current";
  if (step.state === "locked" || step.stops.every((n) => n.state === "locked")) return "locked";
  return "open";
}
/** Where a course is entered: the stop the person is at, else the first open one. */
function nextStop(step: PathStepView): JourneyStop | undefined {
  return step.stops.find((n) => n.state === "current") ?? step.stops.find((n) => n.state === "open") ?? step.stops[0];
}

/**
 * Everything on the way, from the door to the summit: one stop for each course
 * (owner, 2026-12-19: one node is one course; its chapters are inside it), and
 * a course's chest right after it.
 */
function layOut(steps: PathStepView[]): Spot[] {
  const spots: Spot[] = [];
  const put = (s: object, key: string) =>
    spots.push({ ...s, key, x: BEND[spots.length % BEND.length]!, d: STAND + spots.length * GAP } as Spot);
  steps.forEach((step, at) => {
    put({ kind: "course", step, at }, `course:${step.courseId}`);
    if (step.chest) put({ kind: "chest", step, at }, `chest:${step.courseId}`);
  });
  spots.push({ kind: "end", key: "end", x: 0, d: spots.length * GAP + 470 });
  return spots;
}

/**
 * The trail of a competency, walked rather than read: an outdoor path in true
 * perspective, where scrolling up goes further along (owner, 2026-12-17; out
 * in the open since 2026-12-18). Stops stand along the winding path and grow
 * as they come near, the island's trees, buildings or rocks go by on either
 * side, and the summit waits at the far end.
 *
 * What stands in front of the person is told in one card at the bottom, with
 * its one action. Pressing something further away walks there.
 */
export function KeepWalk({
  inside,
  biome,
  shape,
  fresh,
  strip,
  back,
  held,
  onChest,
  onHoard,
}: {
  inside: KeepInside;
  biome: Biome;
  /** which of the island's trails this is: it only changes what grows beside it */
  shape: number;
  /** stops finished since the person last looked: they light up one by one */
  fresh: string[];
  /** what a phone shows along the top, where the side card has no room */
  strip: ReactNode;
  back: ReactNode;
  /** a scene plays over the passage: nothing moves until it is over */
  held: boolean;
  onChest: (step: PathStepView) => void;
  onHoard: () => void;
}) {
  const { tt, lang } = useT();
  const { steps, hoard, keep } = inside;

  const spots = useMemo(() => layOut(steps), [steps]);
  const last = spots.length - 1;
  const length = last * GAP;
  const here = useMemo(() => {
    const ready = spots.findIndex((s) => s.kind === "chest" && s.step.chest!.state === "ready");
    if (ready >= 0) return ready;
    const next = spots.findIndex((s) => s.kind === "course" && courseState(s.step) === "current");
    if (next >= 0) return next;
    const open = spots.findIndex((s) => s.kind === "course" && courseState(s.step) === "open");
    if (open >= 0) return open;
    return keep.state === "cleared" || spots.every((s) => s.kind !== "course" || courseState(s.step) === "done") ? last : 0;
  }, [spots, last, keep.state]);
  const [near, setNear] = useState(here);
  const [walked, setWalked] = useState(false);
  /** how much of the path is already walked: it lights up as the person goes along it */
  const [lit, setLit] = useState(here);

  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);

  /** where on the page a point of the way is reached */
  const pageAt = useCallback(
    (depth: number) => {
      const top = track.current!.getBoundingClientRect().top + window.scrollY;
      return top - parseFloat(getComputedStyle(stage.current!).top) + (length - depth) * PACE;
    },
    [length],
  );
  const walkTo = useCallback(
    (i: number) => window.scrollTo({ top: pageAt(Math.min(i, last) * GAP), behavior: "smooth" }),
    [last, pageAt],
  );

  useLayoutEffect(() => {
    const fit = () => view.current!.style.setProperty("scale", String(stage.current!.clientHeight / VIEW));
    const watch = new ResizeObserver(fit);
    watch.observe(stage.current!);
    fit();
    return () => watch.disconnect();
  }, []);

  // the camera: it follows the scroll, a little late, the way a walk does
  const start = useRef(here);
  const depth = useRef(NaN);
  /** a walk from one stop to another that goes by itself */
  const trip = useRef<{ from: number; to: number; began: number; ms: number } | null>(null);
  const walkOn = useRef<(to: number) => void>(() => {});
  const way = `${WALKED}${keep.key}`;
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const things = [...world.current!.querySelectorAll<HTMLElement>("[data-d]")].map((el) => ({
      el,
      from: Number(el.dataset.d),
      to: Number(el.dataset.e ?? el.dataset.d),
      spot: el.dataset.spot !== undefined,
      was: "",
    }));
    const bend = (depth: number) => {
      const f = Math.max(0, Math.min(last, depth / GAP));
      const i = Math.floor(f);
      const a = spots[i]!.x;
      const b = spots[Math.min(last, i + 1)]!.x;
      const k = f - i;
      return a + (b - a) * k * k * (3 - 2 * k);
    };
    const goal = () => {
      const top = track.current!.getBoundingClientRect().top - parseFloat(getComputedStyle(stage.current!).top);
      return Math.max(0, Math.min(length, length + top / PACE));
    };

    let at = depth.current;
    /** the camera's step to the side, which trails the trail's bends more slowly
     *  than the walk itself, so a fast scroll past several bends glides instead of
     *  swinging left and right (owner, 2026-12-18: it shook and made people dizzy) */
    let side = NaN;
    const sideOf = (depth: number) => -bend(depth) * 0.32;
    let frame = 0;
    let before = 0;
    const draw = (dt = 0) => {
      const aim = sideOf(at);
      if (Number.isNaN(side) || calm) side = aim;
      else if (dt) side += (aim - side) * (1 - Math.exp(-dt * 2.4));
      world.current!.style.transform = `translate3d(${side.toFixed(2)}px, 0, ${at.toFixed(2)}px)`;
      for (const thing of things) {
        const far = thing.from - at;
        const close = thing.to - at;
        let show = close < -300 || far > SIGHT ? 0 : Math.min(1, (SIGHT - far) / 500);
        // what is walked past melts away instead of filling the view
        // before it gets close enough to fill the view: walking back, a stop behind
        // the camera would otherwise come in huge and half see-through
        if (thing.spot && far < 260) {
          const k = Math.max(0, Math.min(1, (far - 150) / 110));
          show = k * k * (3 - 2 * k);
        }
        // and what stands beside the trail before it reaches the viewer's shoulder
        else if (!thing.spot && close < 60) show = Math.max(0, Math.min(show, (close + 240) / 300));
        const now = show.toFixed(2);
        if (now === thing.was) continue;
        thing.was = now;
        thing.el.style.opacity = now;
        thing.el.style.visibility = show ? "" : "hidden";
        if (thing.spot) thing.el.style.pointerEvents = show > 0.4 ? "" : "none";
      }
      depth.current = at;
      setNear(Math.max(0, Math.min(last, Math.round(at / GAP))));
      if (trip.current) setLit((was) => Math.max(was, Math.floor(at / GAP + 0.15)));
    };
    const step = (time: number) => {
      frame = 0;
      const t = trip.current;
      if (t) {
        const k = Math.max(0, Math.min(1, (time - t.began) / t.ms));
        // sets off and arrives gently, with an even pace between
        at = t.from + (t.to - t.from) * (k * k * k * (k * (k * 6 - 15) + 10));
        if (k === 1) trip.current = null;
        draw(before ? Math.min(0.05, (time - before) / 1000) : 0.016);
        before = time;
        frame = requestAnimationFrame(step);
        return;
      }
      const to = goal();
      const dt = before ? Math.min(0.05, (time - before) / 1000) : 0.016;
      before = time;
      if (calm) at = to;
      else {
        // follows a little late, and never faster than a brisk walk: a flick of the
        // wheel glides there instead of jumping the whole scene at once
        const move = (to - at) * (1 - Math.exp(-dt * 4.5));
        const most = 1500 * dt;
        at += Math.max(-most, Math.min(most, move));
      }
      if (Math.abs(to - at) < 0.3) at = to;
      draw(dt);
      if (at !== to || Math.abs(sideOf(at) - side) > 0.3) frame = requestAnimationFrame(step);
      else before = 0;
    };
    const go = () => {
      frame ||= requestAnimationFrame(step);
    };

    walkOn.current = (i) => {
      const to = Math.min(i * GAP, length);
      if (calm || Number.isNaN(at)) setLit(i);
      else trip.current = { from: at, to, began: performance.now(), ms: Math.min(5200, 900 + (Math.abs(to - at) / GAP) * 850) };
      window.scrollTo({ top: pageAt(to), behavior: "instant" });
      go();
    };

    // the first time: to where the person is, coming in from a little before it;
    // a link to one goal goes to that goal instead (see `point-out`).
    // Someone who got further since they last looked walks there from where they stood.
    let pause = 0;
    const opening = requestAnimationFrame(() => {
      if (start.current >= 0) {
        if (!new URLSearchParams(window.location.search).has("goal") || window.innerWidth >= 1024) {
          window.scrollTo({ top: pageAt(start.current * GAP), behavior: "instant" });
        }
        let stood = -1;
        try {
          const seen = localStorage.getItem(way);
          stood = spots.findIndex((s) => s.key === seen);
        } catch {
          // private window: comes in from the door of the stop
        }
        const on = start.current;
        start.current = -1;
        if (!calm && stood >= 0 && stood < on && Math.abs(goal() - on * GAP) < GAP) {
          at = stood * GAP;
          setLit(stood);
          trip.current = { from: at, to: at, began: performance.now(), ms: 700 };
          pause = window.setTimeout(() => walkOn.current(on), 650);
        } else at = calm ? goal() : goal() - 560;
      } else if (Number.isNaN(at)) at = goal();
      draw();
      view.current!.style.opacity = "1";
      go();
    });
    const onScroll = () => {
      if (!Number.isNaN(at)) go();
    };
    // a hand on the page always wins over a walk that goes by itself
    const onHand = () => {
      setWalked(true);
      window.clearTimeout(pause);
      trip.current = null;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("wheel", onHand, { passive: true });
    window.addEventListener("touchmove", onHand, { passive: true });
    return () => {
      cancelAnimationFrame(opening);
      window.clearTimeout(pause);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("wheel", onHand);
      window.removeEventListener("touchmove", onHand);
    };
  }, [last, length, pageAt, spots, way]);

  // a chest was opened or a stop was finished: on to the next thing
  const stood = useRef(here);
  useEffect(() => {
    try {
      localStorage.setItem(way, spots[here]!.key);
    } catch {
      // private window: the walk is not remembered
    }
    if (held || stood.current === here) return;
    stood.current = here;
    walkOn.current(here);
  }, [here, held, spots, way]);

  const act = (s: Spot) => {
    if (s.kind === "course" && courseState(s.step) !== "locked") travel(courseHref(s.step), biome.id);
    else if (s.kind === "chest" && s.step.chest!.state === "ready") onChest(s.step);
    else if (s.kind === "end" && hoard.state === "ready" && hoard.points) onHoard();
  };
  // a chest opens by itself when the person has come to it (owner, 2026-12-17)
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const s = spots[near]!;
    const ready = s.kind === "chest" ? s.step.chest!.state === "ready" : s.kind === "end" && hoard.state === "ready" && hoard.points > 0;
    if (held || near !== here || !ready || asked.current.has(s.key)) return;
    const id = window.setTimeout(() => {
      asked.current.add(s.key);
      if (s.kind === "chest") onChest(s.step);
      else onHoard();
    }, 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, here, held, spots]);

  const spot = spots[near]!;

  return (
    <div ref={track} className="relative [--stage:calc(100dvh-60px-56px)] lg:[--stage:calc(100dvh-56px)]" style={{ height: `calc(var(--stage) + ${length * PACE}px)`, background: LOOK[biome.id].haze }}>
      <div ref={stage} className="sticky top-[60px] h-(--stage) select-none overflow-clip lg:top-14" style={{ background: "#e8f6fc" }}>
        {/* the far end of the passage stands left of the side card */}
        <div className="absolute inset-y-0 left-0 right-0 lg:right-[380px]">
          {/* the sky, and from the eye line down the ground: one flat colour, paler far
              away. Only the trail itself lies in the room, so there is nothing to tear. */}
          <div
            aria-hidden
            className="absolute inset-0 lg:-right-[380px]"
            style={{ background: `linear-gradient(${LOOK[biome.id].sky}, ${LOOK[biome.id].haze} ${HORIZON}%, ${LOOK[biome.id].far} ${HORIZON}%, ${LOOK[biome.id].ground} ${HORIZON + 34}%)` }}
          />
          <div
            ref={view}
            className="absolute left-1/2 top-0 w-0 origin-top opacity-0 transition-opacity duration-500"
            style={{ height: VIEW, perspective: LENS, perspectiveOrigin: `0 ${EYE}px` }}
          >
            <div ref={world} className="hall-3d absolute left-0 top-0 will-change-transform">
              <Passage biome={biome} kind={shape % 3} spots={spots} lit={lit} />
              {spots.map((s, i) => (
                <SpotAt key={s.key} spot={s} y={FLOOR}>
                  {s.kind === "course" ? (
                    <Medal
                      step={s.step}
                      at={s.at}
                      title={pick(lang, s.step.titleEn, s.step.titleTh)}
                      biome={biome}
                      near={i === near}
                      litAfter={s.step.stops.some((n) => fresh.includes(n.id)) ? 0 : undefined}
                      bubble={courseState(s.step) !== "current" ? (i === here && courseState(s.step) === "open" ? tt("Start", "เริ่ม") : null) : tt("Continue", "เรียนต่อ")}
                      onPress={() => (i === near ? act(s) : walkTo(i))}
                      onReach={() => walkTo(i)}
                    />
                  ) : s.kind === "chest" ? (
                    <ChestHere step={s.step} near={i === near} onPress={() => (i === near ? act(s) : walkTo(i))} onReach={() => walkTo(i)} />
                  ) : (
                    <Guardian inside={inside} biome={biome} onPress={() => (i === near ? act(s) : walkTo(i))} onReach={() => walkTo(i)} />
                  )}
                </SpotAt>
              ))}
            </div>
          </div>
        </div>

        <div className="absolute left-4 right-4 top-3 lg:left-8 lg:right-auto lg:top-5">
          <div className="hidden lg:block">{back}</div>
          <div className="lg:hidden">{strip}</div>
        </div>

        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-2 lg:bottom-6 lg:left-6 lg:right-[380px]">
          <p
            className={cn(
              "rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-medium text-ink shadow transition-opacity duration-500",
              (walked || near === last) && "opacity-0",
            )}
          >
            {tt("Scroll up to walk on", "เลื่อนขึ้นเพื่อเดินต่อ")}
          </p>
          <div className="pointer-events-auto relative flex w-full max-w-[700px] items-stretch gap-2">
            {/* Moby comes along and says what stands ahead */}
            <div aria-hidden className="pointer-events-none max-sm:absolute max-sm:-top-[52px] max-sm:left-1 sm:relative sm:-mr-1 sm:w-[104px] sm:shrink-0 sm:self-end">
              <Moby land={biome.id} mood={moodAt(spot, inside)} className="w-[62px] drop-shadow-[0_8px_12px_rgb(0_0_0/.45)] sm:w-full" />
            </div>
            <div className="relative flex min-h-[104px] min-w-0 flex-1 items-center gap-3 rounded-2xl bg-white p-3.5 text-ink shadow-[0_14px_36px_rgb(0_0_0/.4)] sm:px-5">
              <i aria-hidden className="absolute bottom-9 -left-1.5 size-3.5 rotate-45 bg-white max-sm:-top-1.5 max-sm:bottom-auto max-sm:left-7" />
              <div aria-live="polite" className="min-w-0 flex-1">
                {spot.kind === "end" ? null : (
                  <Link
                    href={`/lms/${spot.step.slug}`}
                    data-travel={biome.id}
                    title={tt("Open the course", "เปิดหน้าคอร์ส")}
                    className="flex items-center gap-1.5 text-xs text-muted hover:text-ink hover:underline"
                  >
                    <BookOpen size={13} className="shrink-0" />
                    <span className="truncate">
                      {tt(`Course ${spot.at + 1} of ${steps.length}`, `คอร์สที่ ${spot.at + 1} จาก ${steps.length}`)}
                      {spot.kind === "chest" ? ` · ${pick(lang, spot.step.titleEn, spot.step.titleTh)}` : ""}
                    </span>
                  </Link>
                )}
                <Told spot={spot} inside={inside} biome={biome} />
              </div>
              <Action spot={spot} inside={inside} biome={biome} onPress={() => act(spot)} />
            </div>
            <div className="flex w-12 shrink-0 flex-col gap-2">
              <Walk label={tt("Walk on", "เดินหน้า")} off={near === last} onPress={() => walkTo(near + 1)}>
                <ArrowUp size={20} strokeWidth={2.6} />
              </Walk>
              <Walk label={tt("Step back", "ถอยกลับ")} off={near === 0} onPress={() => walkTo(near - 1)}>
                <ArrowDown size={20} strokeWidth={2.6} />
              </Walk>
            </div>
          </div>
        </div>

        <button
          type="button"
          tabIndex={near === here ? -1 : undefined}
          aria-hidden={near === here}
          onClick={() => walkTo(here)}
          className={cn(
            "absolute bottom-[164px] right-3 flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold max-sm:size-12 max-sm:justify-center max-sm:px-0 shadow-[0_8px_20px_rgb(0_0_0/.35)] transition duration-200 lg:bottom-[178px] lg:right-[400px]",
            near === here && "pointer-events-none translate-y-2 opacity-0",
          )}
          style={{ color: biome.main }}
        >
          <LocateFixed size={17} />
          {/* on a phone the mark alone: words there would lie over the trail */}
          <span className="max-sm:sr-only">{tt("Where I am", "จุดที่อยู่ตอนนี้")}</span>
        </button>
      </div>
    </div>
  );
}

/** Into a course: where the person is in it, or its page once it is done. */
function courseHref(step: PathStepView) {
  const stop = nextStop(step);
  return courseState(step) === "done" || !stop ? `/lms/${step.slug}` : stopHref(step, stop);
}

const stopName = (stop: JourneyStop, tt: (en: string, th: string) => string, lang: "en" | "th") =>
  stop.kind === "PRE"
    ? tt("Pre-test", "แบบทดสอบก่อนเรียน")
    : stop.kind === "POST"
      ? tt("Post-test", "แบบทดสอบหลังเรียน")
      : pick(lang, stop.titleEn ?? "", stop.titleTh);

/* ---------------------------------------------------------------- the card */

/** How Moby takes what stands ahead. */
function moodAt(s: Spot, { keep, hoard }: KeepInside): MobyMood {
  if (s.kind === "course") {
    const state = courseState(s.step);
    return state === "done" ? "happy" : state === "locked" ? "look" : "talk";
  }
  if (s.kind === "chest") return s.step.chest!.state === "locked" ? "look" : "happy";
  return keep.state === "cleared" || hoard.state === "ready" ? "happy" : "look";
}

/** What stands in front of the person, in words. */
function Told({ spot: s, inside, biome }: { spot: Spot; inside: KeepInside; biome: Biome }) {
  const { tt, lang } = useT();
  const { keep, hoard } = inside;
  void biome;
  let title: string;
  let note: ReactNode;
  if (s.kind === "course") {
    title = pick(lang, s.step.titleEn, s.step.titleTh);
    const state = courseState(s.step);
    const stop = nextStop(s.step);
    const chapters = s.step.stops.filter((n) => n.kind !== "PRE" && n.kind !== "POST");
    const chaptersDone = chapters.filter((n) => n.state === "done").length;
    const first = s.step.state === "locked" ? s.step.missing[0] : undefined;
    note =
      state === "locked" ? (
        first ? (
          <>
            {tt("First finish", "ต้องเรียนให้จบก่อน:")}{" "}
            <Link href={`/lms/${first.slug}`} data-travel={biome.id} className="font-medium text-brand hover:underline">
              {pick(lang, first.titleEn, first.titleTh)}
            </Link>
          </>
        ) : stop ? (
          whyLocked(s.step, stop, s.at > 0, tt)
        ) : null
      ) : state === "done" ? (
        tt("Course complete. You can go over it again.", "เรียนจบคอร์สนี้แล้ว กลับไปทบทวนได้")
      ) : (
        [
          tt(`${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"}`, `${chapters.length} บท`),
          chaptersDone ? tt(`${chaptersDone} done`, `เรียนแล้ว ${chaptersDone}`) : null,
          stop ? `${tt("Next", "ถัดไป")}: ${stopName(stop, tt, lang)}` : null,
        ]
          .filter(Boolean)
          .join(" · ")
      );
  } else if (s.kind === "chest") {
    const chest = s.step.chest!;
    title = chest.state === "opened" ? tt("Chest opened", "เปิดหีบแล้ว") : tt(`Chest, ${chest.points} points`, `หีบ ${chest.points} คะแนน`);
    note =
      chest.state === "opened"
        ? tt(`You got ${chest.points} points here.`, `ได้รับ ${chest.points} คะแนนจากหีบนี้แล้ว`)
        : chest.state === "ready"
          ? tt("It is yours. Open it.", "หีบนี้เป็นของคุณ เปิดได้เลย")
          : chest.beforeTest
            ? tt("Finish every chapter of this course to open it.", "เรียนครบทุกบทของคอร์สนี้ แล้วเปิดได้เลย")
            : tt("Finish everything up to here to open it.", "เรียนให้ครบทุกจุดก่อนถึงหีบนี้ แล้วเปิดได้เลย");
  } else {
    const won = keep.state === "cleared";
    title = won ? tt("Summit reached", "ถึงยอดแล้ว") : tt("The summit", "ยอดเขา");
    note = won
      ? hoard.state === "ready" && hoard.points
        ? tt("You made it to the top. The big chest is yours.", "ถึงยอดแล้ว หีบใหญ่เป็นของคุณ")
        : tt("Every stop on this trail is done. Well walked.", "ผ่านครบทุกจุดบนเส้นทางนี้แล้ว เยี่ยมมาก")
      : `${(() => {
          const left = inside.steps.filter((x) => courseState(x) !== "done").length;
          return tt(`${left} more ${left === 1 ? "course" : "courses"} to the top.`, `อีก ${left} คอร์สถึงยอด`);
        })()}${hoard.points ? ` +${hoard.points} ${tt("points", "คะแนน")}` : ""}`;
  }
  return (
    <>
      <p className="mt-0.5 line-clamp-2 text-base font-bold leading-snug">{title}</p>
      <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-muted">{note}</p>
    </>
  );
}

function Action({ spot: s, inside, biome, onPress }: { spot: Spot; inside: KeepInside; biome: Biome; onPress: () => void }) {
  const { tt } = useT();
  const pay = s.kind === "chest" ? s.step.chest! : s.kind === "end" ? inside.hoard : null;
  const base = "flex min-h-11 shrink-0 items-center justify-center rounded-xl px-4 text-sm font-bold transition-transform active:translate-y-0.5";
  if (pay) {
    return pay.state === "ready" && pay.points ? (
      <button type="button" onClick={onPress} className={cn(base, "bg-[#ffb81f] text-[#4a2c00] shadow-[0_4px_0_#c98500]")}>
        {tt("Open", "เปิดหีบ")} +{pay.points}
      </button>
    ) : null;
  }
  if (s.kind !== "course") return null;
  const state = courseState(s.step);
  if (state === "locked") return null;
  const done = state === "done";
  const points = s.step.stops.reduce((a, n) => a + n.points, 0);
  return (
    <Link
      href={courseHref(s.step)}
      data-travel={biome.id}
      className={cn(base, "flex-col leading-tight", done ? "border border-line bg-white text-ink" : "text-white")}
      style={done ? undefined : { background: biome.main, boxShadow: `0 4px 0 ${biome.edge}` }}
    >
      {done ? tt("Go over it", "ทบทวน") : state === "current" ? tt("Continue", "เรียนต่อ") : tt("Start", "เริ่มเรียน")}
      {!done && points ? <span className="text-xs tabular-nums">+{points}</span> : null}
    </Link>
  );
}

function Walk({ label, off, onPress, children }: { label: string; off: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={off}
      onClick={onPress}
      className="grid min-h-11 flex-1 place-items-center rounded-xl bg-white text-ink shadow-[0_14px_36px_rgb(0_0_0/.4)] transition-transform active:scale-95 disabled:bg-white/60 disabled:text-muted"
    >
      {children}
    </button>
  );
}

/* -------------------------------------------------- what stands on the way */

/** Upright on the floor, its foot in the middle of the path. */
function SpotAt({ spot, y, children }: { spot: Spot; y: number; children: ReactNode }) {
  return (
    <div data-d={spot.d} data-spot="" style={{ transform: `translate3d(${spot.x}px, ${y}px, ${-spot.d}px)` }}>
      <div className="absolute bottom-0 left-0 -translate-x-1/2">{children}</div>
    </div>
  );
}

const reached = (onReach: () => void) => (e: React.FocusEvent<HTMLElement>) => {
  if (e.currentTarget.matches(":focus-visible")) onReach();
};

function Bubble({ gold, color, children }: { gold?: boolean; color?: string; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn(
        "animate-hop pointer-events-none absolute -top-[66px] left-1/2 z-10 whitespace-nowrap rounded-2xl border-[3px] bg-white px-5 py-2 text-xl font-bold",
        gold ? "border-[#ffd45c] text-[#a35b00]" : "border-white",
      )}
      style={{ color }}
    >
      {children}
      <i className={cn("absolute -bottom-[9px] left-1/2 size-4 -translate-x-1/2 rotate-45 border-b-[3px] border-r-[3px] bg-white", gold ? "border-[#ffd45c]" : "border-white")} />
    </span>
  );
}

/** A course: a big round marker over the path, standing on a board with the
 *  course's name. It floats a little above the ground, so its glow is never cut
 *  off by it; its shade is drawn on the ground itself. A course under way shows
 *  how much of it is done as a ring. */
function Medal({
  step,
  at,
  title,
  biome,
  near,
  litAfter,
  bubble,
  onPress,
  onReach,
}: {
  step: PathStepView;
  at: number;
  title: string;
  biome: Biome;
  near: boolean;
  litAfter?: number;
  bubble: string | null;
  onPress: () => void;
  onReach: () => void;
}) {
  const { tt } = useT();
  const state = courseState(step);
  const says = { done: tt("complete", "เรียนจบแล้ว"), current: tt("in progress", "กำลังเรียน"), open: tt("open", "เปิดแล้ว"), locked: tt("locked", "ยังล็อก") };
  const Icon: LucideIcon = state === "done" ? Check : state === "locked" ? Lock : state === "current" ? Play : BookOpen;
  const fill = state === "done" ? "#14a05c" : state === "current" ? "#ffb020" : state === "open" ? "#fff" : "#e3e8ee";
  const ink = state === "open" ? biome.main : state === "locked" ? "#8592a0" : "#fff";
  const part = step.stops.length ? step.stops.filter((n) => n.state === "done").length / step.stops.length : 0;
  return (
    <div className="relative w-[160px]">
      {bubble ? <Bubble color={biome.main}>{bubble}</Bubble> : null}
      <button
        type="button"
        aria-label={`${title}, ${says[state]}`}
        title={title}
        onClick={onPress}
        onFocus={reached(onReach)}
        className="relative mx-auto block size-[150px] rounded-full outline-offset-8 transition-transform duration-200 hover:scale-105 focus-visible:outline-4 focus-visible:outline-white active:scale-95"
      >
        {state === "current" ? <span aria-hidden className="absolute -inset-5 animate-pulse rounded-full bg-[#ffb020]/30 motion-reduce:animate-none" /> : null}
        <span
          className="relative grid size-full place-items-center rounded-full border-[10px] border-white transition-[background-color,box-shadow] duration-700"
          style={{
            background: fill,
            color: ink,
            boxShadow: `${state === "open" ? `inset 0 0 0 5px ${biome.main},` : ""} 0 0 0 ${near ? 8 : 0}px rgb(255 255 255 / .5), 0 4px 14px rgb(16 24 40 / .2)`,
            transitionDelay: litAfter === undefined ? undefined : "0.6s",
          }}
        >
          <Icon size={64} strokeWidth={state === "done" ? 3.4 : 2.4} fill={Icon === Play ? "currentColor" : "none"} className={Icon === Play ? "translate-x-1" : undefined} />
        </span>
        {/* how much of a course under way is done, round its rim */}
        {state === "current" && part > 0 ? (
          <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 -rotate-90">
            <circle cx="50" cy="50" r="46.5" fill="none" stroke="#14a05c" strokeWidth="7" strokeLinecap="round" pathLength={100} strokeDasharray={`${part * 100} 100`} />
          </svg>
        ) : null}
      </button>
      <Board at={at} step={step} title={title} biome={biome} />
    </div>
  );
}

/** The name of a course, on the board its stop stands on. */
function Board({ at, step, title, biome }: { at: number; step: PathStepView; title: string; biome: Biome }) {
  const { tt } = useT();
  const tone = step.state === "complete" ? "#0f7f48" : step.state === "locked" ? "#5f6b78" : biome.main;
  return (
    <div aria-hidden className="pointer-events-none relative -ml-[90px] -mt-5 w-[340px] rounded-[22px] border-[5px] bg-white px-4 py-2 text-center" style={{ borderColor: tone }}>
      <p className="text-base font-bold leading-tight" style={{ color: tone }}>
        {tt(`Course ${at + 1}`, `คอร์สที่ ${at + 1}`)}
      </p>
      <p className="line-clamp-3 text-balance text-xl font-bold leading-snug text-ink">{title}</p>
    </div>
  );
}

function ChestHere({ step, near, onPress, onReach }: { step: PathStepView; near: boolean; onPress: () => void; onReach: () => void }) {
  const { tt } = useT();
  const chest = step.chest!;
  const ready = chest.state === "ready";
  return (
    <div className="relative w-[168px]">
      {ready ? <Glow size={340} /> : null}
      {ready ? <Bubble gold>{tt("Open", "เปิดเลย")}</Bubble> : null}
      <button
        type="button"
        onClick={onPress}
        onFocus={reached(onReach)}
        aria-label={ready ? tt(`Open the chest, ${chest.points} points`, `เปิดหีบ รับ ${chest.points} คะแนน`) : tt(`Chest, ${chest.points} points`, `หีบ ${chest.points} คะแนน`)}
        className={cn("relative z-10 block w-full rounded-2xl outline-offset-8 focus-visible:outline-4 focus-visible:outline-white", ready && "animate-chest-call")}
      >
        <ChestArt open={chest.state === "opened"} dull={chest.state === "locked"} className={cn("w-full", near && "drop-shadow-[0_0_10px_#fff]")} />
      </button>
    </div>
  );
}

/** Rays behind something worth having. They melt away towards the ground, which would cut them off. */
function Glow({ size }: { size: number }) {
  const mask = "linear-gradient(#000 45%, transparent 96%)";
  return (
    <span aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 overflow-hidden" style={{ width: size, height: size * 0.75, maskImage: mask, WebkitMaskImage: mask }}>
      <span className="journey-rays absolute left-1/2" style={{ width: size, height: size, top: size / 2 }} />
    </span>
  );
}

/** The summit at the end of the trail, how far up the person is, and the big chest. */
function Guardian({ inside, biome, onPress, onReach }: { inside: KeepInside; biome: Biome; onPress: () => void; onReach: () => void }) {
  const { tt } = useT();
  const { keep, hoard } = inside;
  const won = keep.state === "cleared";
  const ready = hoard.state === "ready" && hoard.points > 0;
  return (
    <button type="button" onClick={onPress} onFocus={reached(onReach)} className="relative block w-[520px] text-ink outline-offset-8 focus-visible:outline-4 focus-visible:outline-white">
      {won ? <Glow size={760} /> : null}
      <span className="relative mx-auto mb-3 block w-[360px]">
        <span className="mx-auto block w-fit rounded-full bg-white px-5 py-1 text-[26px] font-bold leading-tight shadow-[0_8px_20px_rgb(16_24_40/.2)]">
          {won ? tt("Summit reached", "ถึงยอดแล้ว") : tt("The summit", "ยอดเขา")}
        </span>
        {won ? null : (
          <span className="mt-2 block h-5 overflow-hidden rounded-full border-[3px] border-white bg-[#e6ebf1]">
            <i className="block h-full rounded-full" style={{ width: `${keep.percent}%`, background: biome.main }} />
          </span>
        )}
      </span>
      <span className="relative flex items-end justify-center">
        <GuardianArt id={biome.id} asleep={won} className="w-[420px]" />
        {hoard.points ? (
          <span className={cn("-ml-24 block w-[170px]", ready && "animate-chest-call")}>
            <ChestArt open={hoard.state === "opened"} className="w-full" />
          </span>
        ) : null}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------- the trail */

/** how large the trees, rocks and buildings along the trail are drawn (owner: "fill the eye") */
const PROP = 3;
/** half the width of the trail's own sheet: its widest bend and a stop's shade fit */
const SHEET = 330;
/** where the eye line is on the view, in percent */
const HORIZON = (EYE / VIEW) * 100;
/** Each island's sky, its ground near and far, and its path. */
const LOOK: Record<Biome["id"], { sky: string; haze: string; far: string; ground: string; edge: string; way: string }> = {
  forest: { sky: "#a9dcf3", haze: "#e3f4fb", far: "#b5e3b8", ground: "#8cd396", edge: "#e4d8b6", way: "#fbf5e3" },
  forge: { sky: "#a9dcf3", haze: "#e8f6fd", far: "#eef7fc", ground: "#dcedf8", edge: "#c0dcee", way: "#ffffff" },
  peaks: { sky: "#9fd6f2", haze: "#fdf0d2", far: "#f7e0a6", ground: "#efd08c", edge: "#d9b26a", way: "#fbecc6" },
};

/** The trail, with the island's own things along both sides, up to the summit. */
const Passage = memo(function Passage({ biome, kind, spots, lit }: { biome: Biome; kind: number; spots: Spot[]; lit: number }) {
  const id = biome.id;
  const last = spots.length - 1;
  const ends = last + (last % 2 ? 1 : 2);
  const depth = (s: number) => STAND + s * GAP;

  // the island's things go by on either side, two stops apart
  const sides: ReactNode[] = [];
  for (let s = -4; s < ends; s += 2) {
    const n = (s + 4) / 2;
    for (const side of [-1, 1]) {
      const d = depth(s) + GAP * (side > 0 ? 0.4 : 1.2);
      const k = n * 2 + (side > 0 ? 1 : 0) + kind;
      // outside the trail by whatever this group reaches towards it
      const x = side * (CLEAR + reachOf(id, k) * PROP);
      sides.push(
        <svg
          key={`t${s}.${side}`}
          data-d={d}
          width={420 * PROP}
          height={400 * PROP}
          viewBox="-210 -400 420 400"
          className="pointer-events-none max-w-none overflow-visible"
          style={{ transform: `translate3d(${x - 210 * PROP}px, ${FLOOR - 400 * PROP}px, ${-d}px)` }}
        >
          <Roadside id={id} k={k} flip={side > 0} />
        </svg>,
      );
    }
  }

  const back = depth(ends);
  return (
    <div aria-hidden>
      <svg
        viewBox={`0 0 ${HORIZON_W} ${TALL}`}
        width={HORIZON_W * HORIZON_BIG}
        height={TALL * HORIZON_BIG}
        className="pointer-events-none absolute left-0 top-0 max-w-none"
        style={{ transform: `translate3d(${(-HORIZON_W * HORIZON_BIG) / 2}px, ${FLOOR - TALL * HORIZON_BIG}px, ${-(back + HORIZON_BACK)}px)` }}
      >
        <Horizon id={id} />
      </svg>
      <svg
        viewBox={`0 0 ${WALL * 4} ${TALL}`}
        width={WALL * 4}
        height={TALL}
        className="pointer-events-none absolute left-0 top-0 max-w-none"
        style={{ transform: `translate3d(${-WALL * 2}px, ${FLOOR - TALL}px, ${-back}px)` }}
      >
        <FarView id={id} />
      </svg>
      <TrailSheet biome={biome} spots={spots} ends={ends} lit={lit} />
      {sides}
    </div>
  );
});

/**
 * The trail seen from above, laid flat on the ground: one sheet from before the
 * first stop to the summit, near end on top. One piece on purpose. It used to be
 * a strip for every stop, and steps on some trails, and the strips showed as
 * bars across the grass and cut the path to pieces (owner, 2026-12-19).
 */
function TrailSheet({ biome, spots, ends, lit }: { biome: Biome; spots: Spot[]; ends: number; lit: number }) {
  const look = LOOK[biome.id];
  const first = -4;
  const tall = (ends - first) * GAP;
  const x = (s: number) => SHEET + spots[Math.max(0, Math.min(spots.length - 1, s))]!.x;
  const y = (s: number) => (s - first) * GAP;
  const bend = (s: number) => `C${x(s)} ${y(s) + GAP / 2} ${x(s + 1)} ${y(s) + GAP / 2} ${x(s + 1)} ${y(s + 1)}`;
  const parts = Array.from({ length: ends - first }, (_, i) => first + i);
  const way = `M${x(first)} 0 ${parts.map(bend).join(" ")}`;
  return (
    <svg
      viewBox={`0 0 ${SHEET * 2} ${tall}`}
      width={SHEET * 2}
      height={tall}
      className="pointer-events-none absolute left-0 top-0 max-w-none"
      style={{ transform: `translate3d(${-SHEET}px, ${FLOOR}px, ${-(STAND + first * GAP)}px) rotateX(-90deg)`, transformOrigin: "0 0" }}
    >
      <path d={way} stroke={look.edge} strokeWidth="176" fill="none" />
      <path d={way} stroke={look.way} strokeWidth="150" fill="none" />
      {parts.map((s) => (
        <path key={s} d={`M${x(s)} ${y(s)} ${bend(s)}`} stroke={s < lit ? biome.main : "#cdbf95"} strokeWidth="18" strokeDasharray="40 44" fill="none" className="transition-[stroke] duration-700" />
      ))}
      {/* the shade of each stop, in the island's colour up to where the person is */}
      {spots.map((s, i) =>
        s.kind === "end" ? null : (
          <circle
            key={s.key}
            cx={x(i)}
            cy={y(i)}
            r="104"
            fill={i <= lit ? biome.tones[s.at % biome.tones.length]!.face : "#1f4d2e"}
            fillOpacity={i <= lit ? 0.25 : 0.12}
            className="transition-[fill,fill-opacity] duration-700"
          />
        ),
      )}
    </svg>
  );
}

/** How far each of a trail's groups of things reaches towards the path (`Roadside`), before `PROP`. */
const REACH: Record<Biome["id"], [number, number, number]> = { forest: [190, 152, 174], forge: [156, 156, 182], peaks: [126, 180, 190] };
const reachOf = (id: Biome["id"], k: number) => REACH[id][k % 3]!;

/** What stands beside the trail on each island: trees, buildings, or rocks and pines. Its foot at 0,0. */
function Roadside({ id, k, flip }: { id: Biome["id"]; k: number; flip: boolean }) {
  const pine = (x: number, s: number, dark?: boolean) => (
    <g key={`p${x}`} transform={`translate(${x} 0) scale(${s})`}>
      <rect x="-6" y="-24" width="12" height="24" rx="3" fill="#7b5a3c" />
      <path d="M0 -150 L54 -20 H-54 Z" fill={dark ? "#2c8a52" : "#3caa68"} />
      <path d="M0 -150 L54 -20 H0 Z" fill="#000" opacity=".09" />
    </g>
  );
  const round = (x: number, s: number) => (
    <g key={`r${x}`} transform={`translate(${x} 0) scale(${s})`}>
      <rect x="-6" y="-30" width="12" height="30" rx="3" fill="#7b5a3c" />
      <circle cy="-80" r="58" fill="#4bb873" />
      <circle cx="18" cy="-94" r="24" fill="#78cf93" />
    </g>
  );
  let body: ReactNode;
  if (id === "forest") {
    body = k % 3 === 0 ? [pine(-60, 1.3), round(60, 1.1), pine(140, 0.9, true)] : k % 3 === 1 ? [round(-40, 1.3), pine(70, 1.5, true)] : [pine(-80, 1, true), pine(10, 1.4), round(120, 0.9)];
  } else if (id === "forge") {
    const snowPine = (x: number, s: number) => (
      <g key={`s${x}`} transform={`translate(${x} 0) scale(${s})`}>
        <rect x="-6" y="-24" width="12" height="24" rx="3" fill="#7b5a3c" />
        <path d="M0 -150 L54 -20 H-54 Z" fill="#3e9a6a" />
        <path d="M0 -150 L27 -86 Q0 -76 -27 -86 Z M-40 -52 Q0 -38 40 -52 L50 -28 Q0 -14 -50 -28 Z" fill="#fff" />
      </g>
    );
    const crystal = (x: number, s: number) => (
      <g key={`c${x}`} transform={`translate(${x} 0) scale(${s})`}>
        <path d="M-40 0 L-26 -110 L0 -140 L26 -110 L40 0 Z" fill="#bfe6fb" />
        <path d="M0 -140 L26 -110 L40 0 H0 Z" fill="#8fcbef" />
        <path d="M-14 -20 L-8 -110" stroke="#e9f7ff" strokeWidth="6" strokeLinecap="round" />
        <path d="M30 0 L46 -60 L58 -72 L70 -60 L76 0 Z" fill="#a9daf6" />
      </g>
    );
    body = k % 3 === 0 ? [snowPine(-60, 1.3), crystal(80, 1)] : k % 3 === 1 ? [crystal(-50, 1.2), snowPine(80, 1.4)] : [snowPine(-90, 1), snowPine(10, 1.3), crystal(120, 0.8)];
  } else {
    // the desert island (owner, 2026-12-18): palms, cacti and sandstone beside the trail
    const palm = (x: number, s: number) => (
      <g key={`m${x}`} transform={`translate(${x} 0) scale(${s})`}>
        <path d="M0 0 C6 -50 -4 -100 14 -150" stroke="#9b6a3a" strokeWidth="14" fill="none" strokeLinecap="round" />
        <path d="M14 -150 c-44 -12 -70 8 -82 26 M14 -150 c44 -16 70 0 82 18 M14 -150 c-14 -38 -50 -46 -70 -38 M14 -150 c20 -34 56 -36 70 -24" stroke="#3a9a4a" strokeWidth="18" fill="none" strokeLinecap="round" />
      </g>
    );
    const cactus = (x: number, s: number) => (
      <g key={`t${x}`} transform={`translate(${x} 0) scale(${s})`}>
        <path d="M0 0 V-110 M0 -60 H-30 V-90 M0 -44 H28 V-80" stroke="#4f9a4a" strokeWidth="22" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
    const stone = (x: number, s: number) => (
      <g key={`k${x}`} transform={`translate(${x} 0) scale(${s})`}>
        <path d="M-70 0 L-56 -52 L-4 -70 L54 -44 L72 0 Z" fill="#e2b874" />
        <path d="M-4 -70 L54 -44 L72 0 H10 Z" fill="#c9974f" />
        <path d="M-50 -30 H40" stroke="#c9974f" strokeWidth="5" opacity=".6" />
      </g>
    );
    body = k % 3 === 0 ? [palm(-50, 1.2), cactus(90, 0.9)] : k % 3 === 1 ? [stone(-60, 1.1), palm(60, 1.4)] : [cactus(-100, 1), palm(0, 1.1), stone(130, 0.8)];
  }
  return <g transform={flip ? "scale(-1 1)" : undefined}>{body}</g>;
}

/** How far behind the summit the horizon stands, and how wide it is: wide enough to fill the sky at either side. */
const HORIZON_BACK = 900;
/** drawn larger than its units, so the far things read at their distance */
const HORIZON_BIG = 4.6;
const HORIZON_W = 9000;

/**
 * The rest of the world around the island, far off, so the sky is never empty
 * (owner, 2026-12-18): the sea at the edge of the land with boats, rocks and
 * small islands in it, and what belongs to this island on the skyline — hills
 * and a lake for the forest, towers, cranes and a ship for the city, snowy
 * ranges for the ice, dunes, pyramids and a caravan for the desert. Clouds and birds over all.
 */
function Horizon({ id }: { id: Biome["id"] }) {
  const w = HORIZON_W;
  const foot = TALL;
  // up to the eye line exactly, where a flat sea ends at any distance
  const sea = foot - (FLOOR - EYE) / HORIZON_BIG;
  const boat = (x: number, s: number, sail: string) => (
    <g key={`b${x}`} transform={`translate(${x} ${sea + 22}) scale(${s})`}>
      <path d="M-60 0 H60 L44 22 H-44 Z" fill="#6b4a35" />
      <path d="M0 -4 V-110" stroke="#5b4636" strokeWidth="5" />
      <path d="M4 -104 L58 -10 H4 Z" fill={sail} />
      <path d="M-4 -86 L-46 -10 H-4 Z" fill="#fff" opacity=".85" />
    </g>
  );
  const isle = (x: number, s: number, palm?: boolean) => (
    <g key={`i${x}`} transform={`translate(${x} ${sea + 14}) scale(${s})`}>
      <ellipse rx="120" ry="20" fill="#bfe6f4" />
      <path d="M-90 0 C-60 -40 60 -40 90 0 Z" fill="#7fbf86" />
      <path d="M-90 0 C-60 -12 60 -12 90 0 Z" fill="#e8d49a" />
      {palm ? (
        <g>
          <path d="M0 -30 C6 -70 2 -100 -6 -130" stroke="#8a6a48" strokeWidth="7" fill="none" />
          <path d="M-6 -130 c-30 -6 -50 4 -60 18 M-6 -130 c30 -8 52 2 62 16 M-6 -130 c-12 -24 -36 -30 -50 -28 M-6 -130 c14 -24 38 -28 52 -24" stroke="#3caa68" strokeWidth="12" strokeLinecap="round" fill="none" />
        </g>
      ) : null}
    </g>
  );
  const rock = (x: number, s: number) => (
    <g key={`r${x}`} transform={`translate(${x} ${sea + 16}) scale(${s})`}>
      <path d="M-50 4 L-34 -40 L4 -58 L40 -30 L54 4 Z" fill="#9aa2ad" />
      <path d="M4 -58 L40 -30 L54 4 H12 Z" fill="#7d8692" />
    </g>
  );
  const cloud = (x: number, y: number, s: number) => (
    <g key={`c${x}`} transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity=".92">
      <ellipse rx="110" ry="34" />
      <circle cx="-40" cy="-22" r="40" />
      <circle cx="26" cy="-36" r="52" />
    </g>
  );
  const bird = (x: number, y: number) => <path key={`v${x}`} d={`M${x - 16} ${y} q8 -10 16 0 q8 -10 16 0`} stroke="#5b6b78" strokeWidth="4" fill="none" strokeLinecap="round" />;
  // each hill by itself, so there is open sky between them
  const range = (tone: string, snow: boolean, base: number, peaks: [number, number][]) => (
    <g>
      {peaks.map(([x, h]) => (
        <g key={x}>
          <path d={`M${x - h * 1.5} ${base} L${x} ${base - h} L${x + h * 1.5} ${base} Z`} fill={tone} />
          <path d={`M${x} ${base - h} L${x + h * 1.5} ${base} H${x + h * 0.3} Z`} fill="#000" opacity=".05" />
          {snow ? <path d={`M${x - h * 0.3} ${base - h * 0.8} L${x} ${base - h} L${x + h * 0.3} ${base - h * 0.8} L${x + h * 0.12} ${base - h * 0.84} L${x} ${base - h * 0.74} L${x - h * 0.12} ${base - h * 0.85} Z`} fill="#fff" /> : null}
        </g>
      ))}
    </g>
  );

  let land: ReactNode;
  if (id === "forest") {
    land = (
      <>
        {range("#a7d3b0", false, sea, [[2988, 150], [3324, 220], [3660, 140], [5340, 170], [5676, 240], [6012, 150]])}
        {[3114, 3240, 3408, 3534, 5466, 5592, 5802, 5928].map((x, i) => (
          <path key={x} d={`M${x} ${sea - 60 - (i % 3) * 30} l40 90 h-80 Z`} fill={i % 2 ? "#3caa68" : "#2c8a52"} />
        ))}
        {[isle(3996, 1.4, true), isle(4962, 1.1, true), boat(4248, 1.3, "#ff6b4a"), boat(4794, 1, "#ffb020"), rock(4458, 1.2), rock(5130, 0.9)]}
      </>
    );
  } else if (id === "forge") {
    const berg = (x: number, s: number) => (
      <g key={`g${x}`} transform={`translate(${x} ${sea + 18}) scale(${s})`}>
        <path d="M-120 0 L-80 -150 L-20 -220 L40 -160 L110 -60 L130 0 Z" fill="#e6f6ff" />
        <path d="M-20 -220 L40 -160 L110 -60 L130 0 H10 Z" fill="#b9e2f5" />
        <path d="M-130 0 H140 L120 22 H-110 Z" fill="#8fcbef" opacity=".6" />
      </g>
    );
    const penguin = (x: number) => (
      <g key={`n${x}`} transform={`translate(${x} ${sea - 6})`}>
        <ellipse cy="-30" rx="18" ry="30" fill="#1f2a3a" />
        <ellipse cy="-26" rx="11" ry="22" fill="#fff" />
        <path d="M-4 -50 L4 -50 L0 -44 Z" fill="#ffb020" />
      </g>
    );
    land = (
      <>
        {range("#cfe6f5", true, sea, [[3000, 200], [3560, 260], [5340, 220], [5900, 280]])}
        {[berg(3500, 1.3), berg(5500, 1), berg(4300, 0.7)]}
        <g transform={`translate(4600 ${sea - 8})`}>
          <ellipse rx="260" ry="26" fill="#e6f6ff" />
          {[-150, -100, -40, 60, 120].map((px) => penguin(px))}
        </g>
        {[boat(3900, 1, "#e0533d"), rock(5050, 0.9)]}
      </>
    );
  } else {
    // the desert: dunes, pyramids and a palm oasis on the skyline, a camel caravan, a boat on the sea
    const pyramid = (x: number, s: number) => (
      <g key={`y${x}`} transform={`translate(${x} ${sea}) scale(${s})`}>
        <path d="M-200 0 L0 -260 L200 0 Z" fill="#f2c46b" />
        <path d="M0 -260 L200 0 H40 Z" fill="#d49a42" />
      </g>
    );
    const camel = (x: number) => (
      <g key={`m${x}`} transform={`translate(${x} ${sea - 10})`} fill="#8a5a2e">
        <path d="M-40 0 V-34 C-40 -60 -14 -70 0 -52 C10 -70 30 -64 34 -40 L50 -56 L62 -50 L50 -30 V0 H42 V-24 H-30 V0 Z" />
      </g>
    );
    land = (
      <>
        {range("#f0cf86", false, sea, [[2900, 110], [3300, 150], [3760, 90], [5300, 120], [5700, 160], [6100, 100]])}
        {[pyramid(3350, 1.2), pyramid(3700, 0.8), pyramid(5600, 1)]}
        {[isle(4000, 1.3, true), isle(5000, 1, true), boat(4290, 1, "#ff6b4a")]}
        {[camel(5200), camel(5290), camel(5380)]}
      </>
    );
  }

  return (
    <>
      {[cloud(2900, 470, 0.9), cloud(3480, 420, 0.7), cloud(3960, 500, 0.8), cloud(5060, 450, 0.9), cloud(5560, 510, 0.7), cloud(6120, 430, 0.8)]}
      {[bird(4180, 560), bird(4222, 536), bird(4850, 545), bird(4890, 566)]}
      {/* the sea runs right across at the foot of the sky */}
      <rect x={0} y={sea} width={w} height={foot - sea} fill="#8fd3ee" />
      <g stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".8">
        {[800, 1700, 2900, 3700, 5000, 5800, 6900, 8000].map((x, i) => (
          <path key={x} d={`M${x} ${sea + 24 + (i % 2) * 18} q14 -12 28 0 q14 12 28 0`} />
        ))}
      </g>
      {land}
      <rect y={foot - 8} width={w} height="8" fill={LOOK[id].far} />
    </>
  );
}

/** Behind the summit: the island's own hills, low and plain, so the one flag is the summit's. */
function FarView({ id }: { id: Biome["id"] }) {
  const w = WALL * 4;
  const tone = id === "forest" ? "#86bf94" : id === "forge" ? "#b9dcf0" : "#e9bd68";
  return (
    <>
      {([[w / 2 - 400, 300], [w / 2 + 70, 210], [w / 2 + 430, 340]] as const).map(([x, h]) => (
        <g key={x}>
          <path d={`M${x - h * 1.3} ${TALL} L${x} ${TALL - h} L${x + h * 1.3} ${TALL} Z`} fill={tone} />
          <path d={`M${x} ${TALL - h} L${x + h * 1.3} ${TALL} H${x + h * 0.3} Z`} fill="#000" opacity=".07" />
        </g>
      ))}
    </>
  );
}
