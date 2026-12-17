"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, BookOpen, Check, LocateFixed, Lock } from "lucide-react";
import { ChestArt } from "@/components/learning/journey/ChestArt";
import { STOP_ICON, stopHref, whyLocked } from "@/components/learning/journey/JourneyTrail";
import { pick } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { JourneyStop, PathStepView } from "@/server/journeys";
import type { KeepInside } from "@/server/plan-world";
import { travel } from "@/components/layout/TravelVeil";
import { Moby, type MobyMood } from "@/components/learning/Moby";
import { BiomeAir } from "./BiomeScene";
import type { Biome } from "./biomes";
import { Banner, Gear, HallDefs, Hanging, Lamp, Mark, Standing, STUFF, Window, type Stuff } from "./hall-parts";
import { GuardianArt } from "./KeepArt";
import { ChestStand, Dais, NodeArt } from "./NodeArt";

/* The room is measured in its own units: 800 of them from the top of the view
   to the bottom, whatever the screen. Depth runs away from the viewer. */
const VIEW = 800;
const LENS = 760;
/** how high the eye line is on the view, and where the floor meets its bottom */
const EYE = 250;
const FLOOR = 770;
const WALL = 440;
const TALL = 820;
/** from one stop to the next, and how far in front of the viewer one stands when reached */
const GAP = 320;
const STAND = 300;
/** scroll needed per unit walked */
const PACE = 0.7;
const SIGHT = 2700;
/** how far behind its course's first stop a sign hangs: read while standing at
 *  that stop, it melts away between the other two once the person walks on */
const SIGN = 190;
const SIGN_FULL = STAND + SIGN - 20;
const SIGN_GONE = STAND + SIGN - GAP + 60;
const WALKED = "1moby-walk:";
/** Where the stops stand from the middle: to the left and to the right in turn,
 *  like the pillars, so a near one does not hide the next. */
const BEND = [0, -172, 160, -150, 178, -168, 150, -160];

type Spot = { key: string; x: number; d: number } & (
  | { kind: "stop"; step: PathStepView; at: number; stop: JourneyStop }
  | { kind: "chest"; step: PathStepView; at: number }
  | { kind: "end" }
);

/** Everything on the way, from the door to the guardian. */
function layOut(steps: PathStepView[]): Spot[] {
  const spots: Spot[] = [];
  const put = (s: object, key: string) =>
    spots.push({ ...s, key, x: BEND[spots.length % BEND.length]!, d: STAND + spots.length * GAP } as Spot);
  steps.forEach((step, at) => {
    for (const stop of step.stops) {
      if (stop.kind === "POST" && step.chest?.beforeTest) put({ kind: "chest", step, at }, `chest:${step.courseId}`);
      put({ kind: "stop", step, at, stop }, stop.id);
    }
    if (step.chest && !step.chest.beforeTest) put({ kind: "chest", step, at }, `chest:${step.courseId}`);
  });
  spots.push({ kind: "end", key: "end", x: 0, d: spots.length * GAP + 470 });
  return spots;
}

/**
 * The way through a stronghold, walked rather than read: a passage in true
 * perspective, where scrolling up goes further in (owner, 2026-12-17). Stops
 * stand along a winding path and grow as they come near, arches go by, and
 * the guardian waits at the far end.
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
  /** 0 a castle's hall, 1 a tower with stairs, 2 a dungeon's vaults */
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
  const m = STUFF[biome.id];
  const room = shape % 3;
  /** a tower's floor climbs, by this much from stop to stop */
  const rise = room === 1 ? 52 : 0;

  const spots = useMemo(() => layOut(steps), [steps]);
  const last = spots.length - 1;
  const length = last * GAP;
  const here = useMemo(() => {
    const ready = spots.findIndex((s) => s.kind === "chest" && s.step.chest!.state === "ready");
    if (ready >= 0) return ready;
    const next = spots.findIndex((s) => s.kind === "stop" && s.stop.state === "current");
    if (next >= 0) return next;
    return keep.state === "cleared" || spots.every((s) => s.kind !== "stop" || s.stop.state === "done") ? last : 0;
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
      sign: el.dataset.sign !== undefined ? (el.firstElementChild as HTMLElement) : null,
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
    let frame = 0;
    let before = 0;
    const draw = () => {
      const sway = calm ? 0 : Math.sin((at / GAP) * Math.PI * 4) * 5;
      world.current!.style.transform = `translate3d(${(-bend(at) * 0.45).toFixed(2)}px, ${((at / GAP) * rise + sway).toFixed(2)}px, ${at.toFixed(2)}px)`;
      for (const thing of things) {
        const far = thing.from - at;
        const close = thing.to - at;
        let show = close < -300 || far > SIGHT ? 0 : Math.min(1, (SIGHT - far) / 500);
        // what is walked past melts away instead of filling the view
        if (thing.spot && far < 130) show = Math.max(0, far / 130);
        if (thing.sign && far < SIGN_FULL) {
          const k = Math.max(0, (far - SIGN_GONE) / (SIGN_FULL - SIGN_GONE));
          show = k * k * (3 - 2 * k);
          if (!calm) thing.sign.style.transform = `translate(-50%, ${((1 - show) * -46).toFixed(1)}px) scale(${(1 + (1 - show) * 0.07).toFixed(3)})`;
        }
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
        draw();
        before = time;
        frame = requestAnimationFrame(step);
        return;
      }
      const to = goal();
      const dt = before ? Math.min(0.05, (time - before) / 1000) : 0.016;
      before = time;
      at += (to - at) * (calm ? 1 : 1 - Math.exp(-dt * 5.5));
      if (Math.abs(to - at) < 0.3) at = to;
      draw();
      if (at !== to) frame = requestAnimationFrame(step);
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
  }, [last, length, pageAt, rise, spots, way]);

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
    if (s.kind === "stop" && s.stop.state !== "locked") travel(stopHref(s.step, s.stop), biome.id);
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

  const [first] = useState(() => spots[here]!);
  const spot = spots[near]!;
  const began = steps.some((s) => s.state !== "available" && s.state !== "locked");

  return (
    <div ref={track} className="relative [--stage:calc(100dvh-60px-56px)] lg:[--stage:calc(100dvh-56px)]" style={{ height: `calc(var(--stage) + ${length * PACE}px)` }}>
      <div ref={stage} className="sticky top-[60px] h-(--stage) select-none overflow-clip lg:top-14" style={{ background: biome.deep }}>
        <HallDefs m={m} />
        {/* the far end of the passage stands left of the side card */}
        <div className="absolute inset-y-0 left-0 right-0 lg:right-[380px]">
          <div
            aria-hidden
            className="absolute inset-0 lg:-right-[380px]"
            style={{ background: `radial-gradient(60% 50% at 40% ${(EYE / VIEW) * 100}%, ${m.far}, ${m.wallDeep} 60%, ${biome.deep})` }}
          />
          <div
            ref={view}
            className="absolute left-1/2 top-0 w-0 origin-top opacity-0 transition-opacity duration-500"
            style={{ height: VIEW, perspective: LENS, perspectiveOrigin: `0 ${EYE}px` }}
          >
            <div ref={world} className="hall-3d absolute left-0 top-0 will-change-transform">
              <Passage biome={biome} m={m} room={room} rise={rise} spots={spots} lit={lit} />
              {spots.map((s, i) => (
                <SpotAt key={s.key} spot={s} y={FLOOR - Math.min(i, last) * rise}>
                  {s.kind === "stop" ? (
                    <Medal
                      stop={s.stop}
                      name={stopName(s.stop, tt, lang)}
                      biome={biome}
                      m={m}
                      tone={biome.tones[s.at % biome.tones.length]!}
                      near={i === near}
                      litAfter={fresh.includes(s.stop.id) ? fresh.indexOf(s.stop.id) : undefined}
                      bubble={s.stop.state !== "current" ? null : began || s.stop.kind !== "PRE" ? tt("Continue", "เรียนต่อ") : tt("Start", "เริ่ม")}
                      onPress={() => (i === near ? act(s) : walkTo(i))}
                      onReach={() => walkTo(i)}
                    />
                  ) : s.kind === "chest" ? (
                    <ChestHere step={s.step} biome={biome} m={m} near={i === near} onPress={() => (i === near ? act(s) : walkTo(i))} onReach={() => walkTo(i)} />
                  ) : (
                    <Guardian inside={inside} biome={biome} onPress={() => (i === near ? act(s) : walkTo(i))} onReach={() => walkTo(i)} />
                  )}
                </SpotAt>
              ))}
              {/* each course begins under its own sign */}
              {spots.map((s, i) =>
                s.kind === "stop" && s.stop === s.step.stops[0] ? (
                  <Sign key={`sign:${s.step.courseId}`} d={s.d + SIGN} y={FLOOR - i * rise - 64} at={s.at} step={s.step} biome={biome} title={pick(lang, s.step.titleEn, s.step.titleTh)} />
                ) : null,
              )}
            </div>
          </div>
          <BiomeAir biome={biome} />
        </div>

        {/* someone who comes in halfway through a course never passes its sign: it is shown once */}
        {first.kind === "stop" && first.stop !== first.step.stops[0] ? (
          <div aria-hidden className="pointer-events-none absolute inset-x-4 top-20 flex justify-center lg:right-[380px] lg:top-24">
            <div className="hall-title max-w-[min(420px,80vw)] rounded-2xl border-[3px] px-6 py-3 text-center text-white shadow-[0_14px_34px_rgb(0_0_0/.45)]" style={{ background: biome.main, borderColor: biome.bright }}>
              <p className="text-sm text-white/90">{tt(`Course ${first.at + 1}`, `คอร์สที่ ${first.at + 1}`)}</p>
              <p className="text-xl font-bold leading-snug">{pick(lang, first.step.titleEn, first.step.titleTh)}</p>
            </div>
          </div>
        ) : null}
        <div className="absolute left-4 right-4 top-3 lg:left-8 lg:right-auto lg:top-5">
          <div className="hidden lg:block">{back}</div>
          <div className="lg:hidden">{strip}</div>
        </div>

        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-2 lg:bottom-6 lg:left-6 lg:right-[380px]">
          <p
            className={cn(
              "rounded-full bg-black/55 px-3.5 py-1.5 text-xs font-medium text-white transition-opacity duration-500",
              (walked || near === last) && "opacity-0",
            )}
          >
            {tt("Scroll up to walk further in", "เลื่อนขึ้นเพื่อเดินเข้าไปข้างใน")}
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
                    title={tt("Open the course", "เปิดหน้าคอร์ส")}
                    className="flex items-center gap-1.5 text-xs text-muted hover:text-ink hover:underline"
                  >
                    <BookOpen size={13} className="shrink-0" />
                    <span className="truncate">
                      {tt(`Course ${spot.at + 1} of ${steps.length}`, `คอร์สที่ ${spot.at + 1} จาก ${steps.length}`)} ·{" "}
                      {pick(lang, spot.step.titleEn, spot.step.titleTh)}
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
            "absolute bottom-[164px] right-3 flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold shadow-[0_8px_20px_rgb(0_0_0/.35)] transition duration-200 lg:bottom-[178px] lg:right-[400px]",
            near === here && "pointer-events-none translate-y-2 opacity-0",
          )}
          style={{ color: biome.main }}
        >
          <LocateFixed size={17} /> {tt("Where I am", "จุดที่อยู่ตอนนี้")}
        </button>
      </div>
    </div>
  );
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
  if (s.kind === "stop") return s.stop.state === "done" ? "happy" : s.stop.state === "locked" ? "look" : "talk";
  if (s.kind === "chest") return s.step.chest!.state === "locked" ? "look" : "happy";
  return keep.state === "cleared" || hoard.state === "ready" ? "happy" : "look";
}

/** What stands in front of the person, in words. */
function Told({ spot: s, inside, biome }: { spot: Spot; inside: KeepInside; biome: Biome }) {
  const { tt, lang } = useT();
  const { keep, hoard } = inside;
  let title: string;
  let note: ReactNode;
  if (s.kind === "stop") {
    title = stopName(s.stop, tt, lang);
    const first = s.step.state === "locked" ? s.step.missing[0] : undefined;
    note =
      s.stop.state === "locked" ? (
        first ? (
          <>
            {tt("First finish", "ต้องเรียนให้จบก่อน:")}{" "}
            <Link href={`/lms/${first.slug}`} className="font-medium text-brand hover:underline">
              {pick(lang, first.titleEn, first.titleTh)}
            </Link>
          </>
        ) : (
          whyLocked(s.step, s.stop, s.at > 0, tt)
        )
      ) : s.stop.state === "done" ? (
        tt("We cleared this one. You can go over it again.", "เราเคลียร์ด่านนี้แล้ว กลับไปทบทวนได้นะ")
      ) : s.stop.kind === "PRE" ? (
        tt("No pass mark here. Just show what you know already.", "ด่านนี้ไม่มีตก แค่ดูว่ารู้อะไรอยู่แล้วบ้าง")
      ) : s.stop.kind === "POST" ? (
        tt("The last push. Pass it and the certificate is yours.", "ด่านสุดท้ายแล้ว ผ่านเมื่อไรได้ใบรับรองเลย")
      ) : (
        [s.stop.kind === "VIDEO" ? tt("Video", "วิดีโอ") : tt("Document", "เอกสาร"), s.stop.minutes ? tt(`${s.stop.minutes} min`, `${s.stop.minutes} นาที`) : null]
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
    const who = pick(lang, biome.guardianEn, biome.guardianTh);
    const won = keep.state === "cleared";
    title = won ? tt("Conquered", "พิชิตแล้ว") : who;
    note = won
      ? hoard.state === "ready" && hoard.points
        ? tt(`${who} has fallen asleep. The great chest is yours.`, `${who}หลับไปแล้ว หีบใหญ่เป็นของคุณ`)
        : tt("Every stop here is done. Well fought.", "เคลียร์ครบทุกด่านแล้ว เยี่ยมมาก")
      : `${tt(`Clear ${keep.total - keep.done} more stops to win.`, `เคลียร์อีก ${keep.total - keep.done} ด่านเพื่อเอาชนะ`)}${hoard.points ? ` +${hoard.points} ${tt("points", "คะแนน")}` : ""}`;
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
  if (s.kind !== "stop" || s.stop.state === "locked") return null;
  const test = s.stop.kind === "PRE" || s.stop.kind === "POST";
  const done = s.stop.state === "done";
  return (
    <Link
      href={stopHref(s.step, s.stop)}
      data-travel={biome.id}
      className={cn(base, "flex-col leading-tight", done ? "border border-line bg-white text-ink" : "text-white")}
      style={done ? undefined : { background: biome.main, boxShadow: `0 4px 0 ${biome.edge}` }}
    >
      {done ? tt("Go over it", "ทบทวน") : test ? tt("Take the test", "ทำแบบทดสอบ") : tt("Start", "เริ่มเรียน")}
      {!done && s.stop.points ? <span className="text-xs tabular-nums">+{s.stop.points}</span> : null}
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

/** A stop: its sign on its stand (`NodeArt`), in a beam of light when it is next. */
function Medal({
  stop,
  name,
  biome,
  m,
  tone,
  near,
  litAfter,
  bubble,
  onPress,
  onReach,
}: {
  stop: JourneyStop;
  name: string;
  biome: Biome;
  m: Stuff;
  tone: { face: string; edge: string; pale: string };
  near: boolean;
  litAfter?: number;
  bubble: string | null;
  onPress: () => void;
  onReach: () => void;
}) {
  const { tt } = useT();
  const says = { done: tt("done", "เรียนแล้ว"), current: tt("next up", "ต่อไป"), open: tt("open", "เปิดแล้ว"), locked: tt("locked", "ยังล็อก") };
  return (
    <div className="relative w-[160px]">
      {stop.state === "current" ? (
        <span
          aria-hidden
          className="hall-light pointer-events-none absolute -inset-x-8 -top-[420px] bottom-2"
          style={{ background: `linear-gradient(transparent, ${biome.bright}66)`, clipPath: "polygon(38% 0, 62% 0, 100% 100%, 0 100%)" }}
        />
      ) : null}
      {bubble ? <Bubble color={biome.main}>{bubble}</Bubble> : null}
      <button
        type="button"
        aria-label={`${name}, ${says[stop.state]}`}
        title={name}
        onClick={onPress}
        onFocus={reached(onReach)}
        className="relative block w-full rounded-3xl outline-offset-8 transition-transform duration-200 hover:scale-105 focus-visible:outline-4 focus-visible:outline-white active:scale-95"
      >
        <NodeArt
          id={biome.id}
          m={m}
          tone={tone}
          state={stop.state}
          icon={STOP_ICON[stop.kind]}
          near={near}
          lit={litAfter === undefined ? undefined : 0.6 + litAfter * 0.22}
          className="w-full"
        />
      </button>
    </div>
  );
}

function ChestHere({ step, biome, m, near, onPress, onReach }: { step: PathStepView; biome: Biome; m: Stuff; near: boolean; onPress: () => void; onReach: () => void }) {
  const { tt } = useT();
  const chest = step.chest!;
  const ready = chest.state === "ready";
  return (
    <div className="relative w-[168px]">
      {ready ? <span aria-hidden className="journey-rays absolute left-1/2 top-1/2 size-[340px]" /> : null}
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
      <ChestStand id={biome.id} m={m} awake={chest.state !== "locked"} className="-mx-4 -mt-5 w-[200px] max-w-none" />
    </div>
  );
}

/** The guardian before the far wall, its strength over its head, and what it guards. */
function Guardian({ inside, biome, onPress, onReach }: { inside: KeepInside; biome: Biome; onPress: () => void; onReach: () => void }) {
  const { tt, lang } = useT();
  const { keep, hoard } = inside;
  const won = keep.state === "cleared";
  const ready = hoard.state === "ready" && hoard.points > 0;
  return (
    <button type="button" onClick={onPress} onFocus={reached(onReach)} className="relative block w-[520px] text-white outline-offset-8 focus-visible:outline-4 focus-visible:outline-white">
      <span aria-hidden className="absolute -bottom-2 left-6 right-6 h-10 rounded-[50%] bg-black/45" />
      {won ? <span aria-hidden className="journey-rays absolute left-1/2 top-1/2 size-[760px]" /> : null}
      <span className="relative mx-auto mb-3 block w-[360px]">
        <span className="mx-auto block w-fit rounded-full bg-black/65 px-5 py-1 text-[26px] font-bold leading-tight">
          {won ? tt("Conquered", "พิชิตแล้ว") : pick(lang, biome.guardianEn, biome.guardianTh)}
        </span>
        {won ? null : (
          <span className="mt-2 block h-5 overflow-hidden rounded-full border-[3px] border-black/50 bg-black/50">
            <i className="block h-full rounded-full bg-gradient-to-b from-[#ff7a70] to-[#d92f38]" style={{ width: `${100 - keep.percent}%` }} />
          </span>
        )}
      </span>
      <span className="relative flex items-end justify-center">
        <GuardianArt id={biome.id} asleep={won} className={cn("w-[390px]", !won && "animate-guardian")} />
        {hoard.points ? (
          <span className={cn("-ml-16 block w-[180px]", ready && "animate-chest-call")}>
            <ChestArt open={hoard.state === "opened"} className="w-full" />
          </span>
        ) : null}
      </span>
    </button>
  );
}

function Sign({ d, y, at, step, biome, title }: { d: number; y: number; at: number; step: PathStepView; biome: Biome; title: string }) {
  const { tt } = useT();
  const done = step.state === "complete";
  return (
    <div data-d={d} data-sign="" aria-hidden className="pointer-events-none" style={{ transform: `translate3d(0, ${y - 344}px, ${-d}px)` }}>
      <div className="absolute bottom-0 left-0 w-[430px]" style={{ transform: "translate(-50%, 0)" }}>
        <i className="absolute bottom-full left-12 h-[420px] w-1.5 bg-black/60" />
        <i className="absolute bottom-full right-12 h-[420px] w-1.5 bg-black/60" />
        <div
          className="rounded-2xl border-4 px-5 py-3 text-center text-white"
          style={{ background: step.state === "locked" ? "#3b414d" : biome.main, borderColor: done ? "#ffd45c" : step.state === "locked" ? "#6b7280" : biome.bright }}
        >
          <p className="flex items-center justify-center gap-1.5 text-base text-white/85">
            {done ? <Check size={18} strokeWidth={3.4} className="text-[#ffd45c]" /> : step.state === "locked" ? <Lock size={15} /> : null}
            {tt(`Course ${at + 1}`, `คอร์สที่ ${at + 1}`)}
          </p>
          <p className="line-clamp-2 text-2xl font-bold leading-snug">{title}</p>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- the passage */

const flat = (d: number, y: number) => `translate3d(${-WALL}px, ${y}px, ${-d}px) rotateX(-90deg)`;

/** Walls, floor, roof and arches, two stops to a bay, up to the far wall. */
const Passage = memo(function Passage({ biome, m, room, rise, spots, lit }: { biome: Biome; m: Stuff; room: number; rise: number; spots: Spot[]; lit: number }) {
  const id = biome.id;
  const last = spots.length - 1;
  // the far wall stands on the first bay line that leaves the guardian room
  const ends = last + (last % 2 ? 1 : 2);
  const level = (s: number) => Math.min(Math.max(s, -8), last) * rise;
  const depth = (s: number) => STAND + s * GAP;
  const pathX = (s: number) => spots[Math.max(0, Math.min(last, s))]!.x;

  const strips: ReactNode[] = [];
  for (let s = -4; s < ends; s++) {
    const a = pathX(s) + WALL;
    const b = pathX(s + 1) + WALL;
    const climbs = rise > 0 && s < last;
    // in a tower: half a landing, three steps, and half the next landing
    const edges = climbs ? [0, 132, 160, 188, GAP] : [0, GAP];
    const cuts = edges.length - 1;
    for (let k = 0; k < cuts; k++) {
      const from = edges[k]!;
      const long = edges[k + 1]! - from;
      const d = depth(s) + from;
      const y = FLOOR - level(s) - (climbs ? (k / (cuts - 1)) * rise : 0);
      strips.push(
        <svg
          key={`f${s}.${k}`}
          data-d={d}
          data-e={d + long}
          viewBox={`0 ${from} ${WALL * 2} ${long}`}
          preserveAspectRatio="none"
          width={WALL * 2}
          // a hair longer, so no light comes through between two
          height={long + 1}
          className="pointer-events-none max-w-none origin-top"
          style={{ transform: flat(d, y), transformOrigin: "0 0" }}
        >
          <FloorPaint m={m} a={a} b={b} odd={s % 2 !== 0} lit={s < lit}  />
        </svg>,
      );
      if (climbs && k) {
        const up = rise / (cuts - 1);
        strips.push(
          <div
            key={`r${s}.${k}`}
            data-d={d}
            className="pointer-events-none"
            style={{ width: WALL * 2, height: up + 1, background: `linear-gradient(${m.pierLight} 22%, ${m.pierShade} 22%)`, transform: `translate3d(${-WALL}px, ${y}px, ${-d + 0.5}px)` }}
          />,
        );
      }
    }
  }

  const bays: ReactNode[] = [];
  for (let s = -4; s < ends; s += 2) {
    const d = depth(s);
    const low = level(s);
    const high = level(s + 2);
    const tall = TALL + high - low;
    const top = FLOOR - high - TALL;
    const n = (s + 4) / 2;
    const long = GAP * 2;
    for (const side of [-1, 1]) {
      bays.push(
        <svg
          key={`w${s}.${side}`}
          data-d={d}
          data-e={d + long}
          viewBox={`0 0 ${long} ${tall}`}
          width={long + 1}
          height={tall}
          className="pointer-events-none max-w-none"
          style={{ transform: `translate3d(${side * WALL}px, ${top}px, ${-d}px) rotateY(90deg)`, transformOrigin: "0 0" }}
        >
          <WallPaint id={id} m={m} room={room} long={long} tall={tall} turn={n + (side > 0 ? 1 : 0)} />
        </svg>,
      );
    }
    bays.push(
      <div
        key={`c${s}`}
        data-d={d}
        data-e={d + long}
        className="pointer-events-none"
        style={{ width: WALL * 2, height: long + 1, transformOrigin: "0 0", transform: flat(d, top), background: `repeating-linear-gradient(0deg, ${m.wallDeep} 0 70px, ${m.joint} 70px 80px)` }}
      />,
      <svg
        key={`a${s}`}
        data-d={d + 8}
        viewBox={`0 0 ${WALL * 2} ${TALL}`}
        width={WALL * 2}
        height={TALL}
        className="pointer-events-none max-w-none overflow-visible"
        style={{ transform: `translate3d(${-WALL}px, ${FLOOR - low - TALL}px, ${-d - 8}px)` }}
      >
        <ArchPaint id={id} m={m} room={room} deep={biome.deep} />
      </svg>,
    );
    // the light of its two lamps, apart from the drawing so it can flicker for nothing
    for (const side of [-1, 1]) {
      bays.push(
        <div key={`g${s}.${side}`} data-d={d} className="pointer-events-none" style={{ transform: `translate3d(${side * 392}px, ${FLOOR - low - 430}px, ${-d + 6}px)` }}>
          <i
            className="hall-light absolute -left-[190px] -top-[190px] size-[380px] rounded-full"
            style={{ background: `radial-gradient(closest-side, ${m.flame}99, ${m.flame}33 40%, transparent)`, animationDelay: side > 0 ? "-1.4s" : undefined }}
          />
        </div>,
      );
    }
    if (s >= 0 && s < ends - 2) {
      const side = n % 2 ? 1 : -1;
      bays.push(
        <svg
          key={`s${s}`}
          data-d={d + GAP * 1.5}
          width="220"
          height="200"
          viewBox="-110 -190 220 200"
          className="pointer-events-none max-w-none overflow-visible"
          style={{ transform: `translate3d(${side * 350 - 110}px, ${FLOOR - level(s + 1) - rise / 2 - 190}px, ${-(d + GAP * 1.5)}px)` }}
        >
          <Standing id={id} m={m} spots={[[0, 0, 1.25]]} />
        </svg>,
      );
    }
  }

  const back = depth(ends);
  return (
    <div aria-hidden>
      {strips}
      {bays}
      <svg
        data-d={back}
        viewBox={`0 0 ${WALL * 2} ${TALL}`}
        width={WALL * 2}
        height={TALL}
        className="pointer-events-none max-w-none"
        style={{ transform: `translate3d(${-WALL}px, ${FLOOR - level(ends) - TALL}px, ${-back}px)` }}
      >
        <FarWall id={id} m={m} room={room} />
      </svg>
      {/* a round of stone under each stop, lit up to where the person is */}
      {spots.map((s, i) =>
        s.kind === "end" ? null : (
          <div key={`o${s.key}`} data-d={s.d} className="pointer-events-none" style={{ transform: `translate3d(${s.x}px, ${FLOOR - i * rise - 2}px, ${-s.d}px) rotateX(-90deg)` }}>
            <Dais m={m} color={biome.tones[s.at % biome.tones.length]!.face} awake={i <= lit} />
            {i === lit ? (
              <i className="hall-light absolute -left-[190px] -top-[190px] size-[380px] rounded-full" style={{ background: `radial-gradient(closest-side, ${biome.bright}cc, ${biome.bright}44 60%, transparent)` }} />
            ) : null}
          </div>
        ),
      )}
    </div>
  );
});

/** One stretch of floor seen from above, near edge on top, with the path winding from a to b. */
function FloorPaint({ m, a, b, odd, lit }: { m: Stuff; a: number; b: number; odd: boolean; lit: boolean }) {
  const w = WALL * 2;
  const way = `M${a} -4 C${a} ${GAP / 2} ${b} ${GAP / 2} ${b} ${GAP + 4}`;
  const rows = 3;
  return (
    <>
      <rect width={w} height={GAP} fill={m.floor} />
      {Array.from({ length: rows }, (_, r) => {
        const y = (r * GAP) / rows;
        return (
          <g key={r} stroke={m.joint} strokeWidth="5">
            <path d={`M0 ${y} H${w}`} />
            {[0, 1, 2, 3, 4].map((c) => (
              <path key={c} d={`M${c * 196 + ((r + (odd ? 1 : 0)) % 2 ? 98 : 0)} ${y} v${GAP / rows}`} />
            ))}
          </g>
        );
      })}
      <path d={way} stroke={m.joint} strokeWidth="186" fill="none" opacity=".6" />
      <path d={way} stroke={lit ? m.runEdge : m.pierShade} strokeWidth="168" fill="none" className="transition-[stroke] duration-700" />
      <path d={way} stroke={lit ? m.run : m.pier} strokeWidth="142" fill="none" className="transition-[stroke] duration-700" />
      <path d={way} stroke={lit ? m.light : m.pierLight} strokeWidth="26" strokeDasharray="34 46" fill="none" opacity={lit ? 0.8 : 0.5} />
      <rect width={w} height={GAP} fill="url(#hall-edges)" />
    </>
  );
}

/** A side wall, from the near end to the far one. */
function WallPaint({ id, m, room, long, tall, turn }: { id: Biome["id"]; m: Stuff; room: number; long: number; tall: number; turn: number }) {
  const mid = long / 2;
  const foot = tall - 10;
  const odd = turn % 2 !== 0;
  return (
    <>
      <rect width={long} height={tall} fill={m.wall} />
      <g stroke={m.joint} strokeWidth="5" opacity=".8">
        {Array.from({ length: Math.ceil(tall / 74) }, (_, r) => (
          <path key={r} d={`M0 ${r * 74} H${long}${[0, 1, 2, 3].map((c) => ` M${c * 160 + (r % 2 ? 80 : 0)} ${r * 74} v74`).join("")}`} />
        ))}
      </g>
      {room === 2 ? (
        odd ? (
          <Cell m={m} x={mid} y={foot - 34} k={2.1} />
        ) : (
          <Hanging id={id} spots={[[mid - 110, 120, 2], [mid + 110, 120, 1.7]]} />
        )
      ) : odd ? (
        <Window id={id} m={m} x={mid} y={foot - (room === 1 ? 260 : 190)} w={190} h={room === 1 ? 330 : 440} round={room === 1} />
      ) : id === "forge" ? (
        <>
          <Gear x={mid - 70} y={340} r={120} color={m.pier} hub={m.wallDeep} />
          <Gear x={mid + 96} y={486} r={74} color={m.pierShade} hub={m.wallDeep} />
        </>
      ) : (
        <Banner id={id} m={m} x={mid} y={190} k={2.7} />
      )}
      <rect y={tall - 44} width={long} height="44" fill={m.pierShade} />
      <rect y={tall - 44} width={long} height="9" fill={m.pier} />
      <rect width={long} height={tall} fill="url(#hall-side)" />
    </>
  );
}

/** Something looks out from behind the bars. */
function Cell({ m, x, y, k }: { m: Stuff; x: number; y: number; k: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <path d="M-58 0 V-96 A58 58 0 0 1 58 -96 V0 Z" fill="#000" opacity=".6" />
      <circle cx="-13" cy="-72" r="4.500" fill={m.flame} />
      <circle cx="7" cy="-72" r="4.500" fill={m.flame} />
      <path d="M-36 0 V-142 M-12 0 V-153 M12 0 V-153 M36 0 V-142 M-58 -46 H58 M-58 -100 H58" stroke={m.pierShade} strokeWidth="8" />
      <path d="M-58 0 V-96 A58 58 0 0 1 58 -96 V0" fill="none" stroke={m.pier} strokeWidth="13" />
    </g>
  );
}

/** The way through an arch: pointed in a hall, round in a tower, low and wide in a vault. */
const OPENING = [
  `M84 ${TALL} V360 Q84 170 ${WALL} 60 Q${WALL * 2 - 84} 170 ${WALL * 2 - 84} 360 V${TALL}`,
  `M84 ${TALL} V430 A356 356 0 0 1 ${WALL * 2 - 84} 430 V${TALL}`,
  `M84 ${TALL} V400 C84 190 ${WALL * 2 - 84} 190 ${WALL * 2 - 84} 400 V${TALL}`,
];

function ArchPaint({ id, m, room, deep }: { id: Biome["id"]; m: Stuff; room: number; deep: string }) {
  const w = WALL * 2;
  const way = OPENING[room]!;
  return (
    <>
      {/* the air gets darker with every arch between here and there */}
      <path d={`${way} Z`} fill={deep} opacity=".2" />
      <path fillRule="evenodd" d={`M0 0 H${w} V${TALL} H0 Z ${way} Z`} fill={m.pier} />
      <path d={way} fill="none" stroke={m.pierLight} strokeWidth="16" />
      <path d={way} fill="none" stroke={m.pierShade} strokeWidth="6" />
      <g fill={m.pierShade}>
        <path d={`M0 ${TALL} V${TALL - 60} H98 V${TALL} Z M${w} ${TALL} V${TALL - 60} H${w - 98} V${TALL} Z`} />
        <path d={`M0 372 H100 V398 H0 Z M${w} 372 H${w - 100} V398 H${w} Z`} />
        {[0, 1, 2, 3, 4].map((r) => (
          <path key={r} d={`M0 ${462 + r * 64} H78 v5 H0 Z M${w} ${462 + r * 64} H${w - 78} v5 H${w} Z`} opacity=".6" />
        ))}
      </g>
      <circle cx={WALL} cy={[34, 44, 176][room]} r="46" fill={m.pierShade} stroke={m.pierLight} strokeWidth="8" />
      <Mark id={id} x={WALL} y={[34, 44, 176][room]!} size={52} color={m.clothEdge} />
      <Lamp id={id} m={m} x={48} y={TALL - 430} k={1.15} />
      <Lamp id={id} m={m} x={w - 48} y={TALL - 430} k={1.15} />
      <Hanging id={id} spots={[[150, 250, 1], [w - 170, 262, 0.9]]} />
    </>
  );
}

/** The wall the way ends at, with light coming through. */
function FarWall({ id, m, room }: { id: Biome["id"]; m: Stuff; room: number }) {
  return (
    <>
      <rect width={WALL * 2} height={TALL} fill={m.far} />
      {room === 2 ? (
        <>
          <path d={`M210 ${TALL - 20} V380 A230 230 0 0 1 670 380 V${TALL - 20} Z`} fill="url(#hall-sky)" stroke={m.pierLight} strokeWidth="26" />
          <path
            d={`${[280, 360, 440, 520, 600].map((x, i) => `M${x} ${TALL - 20} V${[220, 168, 152, 168, 220][i]}`).join(" ")} M210 420 H670 M210 600 H670`}
            stroke={m.pierShade}
            strokeWidth="18"
          />
        </>
      ) : (
        <>
          <Window id={id} m={m} x={440} y={640} w={240} h={560} round={room === 1} />
          <Window id={id} m={m} x={180} y={620} w={150} h={380} round={room === 1} />
          <Window id={id} m={m} x={700} y={620} w={150} h={380} round={room === 1} />
        </>
      )}
      <circle cx="440" cy="360" r="430" fill="url(#hall-glow)" />
      <rect y={TALL - 40} width={WALL * 2} height="40" fill={m.pierShade} />
    </>
  );
}
