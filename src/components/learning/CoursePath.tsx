"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clapperboard, ClipboardList, FileText, Lock, Trophy } from "lucide-react";
import type { Biome } from "@/components/idp/biomes";
import { HallDefs, STUFF, Window, type Stuff } from "@/components/idp/hall-parts";
import { GuardianArt } from "@/components/idp/KeepArt";
import { NodeArt } from "@/components/idp/NodeArt";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { PlayerChapter } from "@/server/learning";
import type { Quest } from "@/server/plan-world";
import { ChestArt } from "./journey/ChestArt";
import { STOP_ICON } from "./journey/JourneyTrail";
import { formatDuration, type DocumentCard, type ShortCard } from "./media-types";
import { Moby } from "./Moby";
import { pick } from "./model";

/** What is open on the course page. */
export type LessonItem = { kind: "chapter" | "document"; id: string } | { kind: "test" };

/** How a stop on the way stands, in one word and one colour. */
type Standing = "clear" | "here" | "todo" | "locked";

const ROW = 112;
/** one that is cleared takes less room; the rest of it shows when pointed at */
const ROW_CLEARED = 76;
/** from the foot of a row to where the path runs through it */
const FOOT = 20;
/** where the middle of a stop is, out of 100 across; left and right in turn */
const LEFT = 17;
const RIGHT = 83;

/**
 * The course as a stretch of the stronghold it belongs to: its pre-test,
 * chapters, chest and post-test on a path that goes from the bottom of the
 * panel to the gate of the next course at the top, like the passage in the IDP
 * (owner, 2026-12-17). Every stop says in words whether it is cleared or still
 * to clear, and pressing one opens it beside the panel.
 */
export function CoursePath({
  slug,
  biome,
  quest,
  chapters,
  shorts,
  documents,
  open,
  begun,
  isDone,
  toReview,
  doneCount,
  mobyAt,
  passed,
  playOn,
  onPlayOn,
  onOpen,
  onChest,
  onConquest,
}: {
  slug: string;
  biome: Biome;
  /** the stronghold of the plan it is part of, if it is */
  quest: Quest | null;
  chapters: PlayerChapter[];
  shorts: ShortCard[];
  documents: DocumentCard[];
  open: LessonItem;
  /** the pre-test is behind them */
  begun: boolean;
  isDone: (chapterId: string) => boolean;
  /** chapters and documents marked after a failed post-test */
  toReview: Set<string>;
  doneCount: number;
  /** a stop Moby goes to although another one is open: the chest */
  mobyAt?: string;
  passed: boolean;
  /** go on to the next chapter by itself */
  playOn: boolean;
  onPlayOn: (on: boolean) => void;
  onOpen: (item: LessonItem) => void;
  onChest: () => void;
  onConquest: () => void;
}) {
  const { tt, lang } = useT();
  const m = STUFF[biome.id];
  const tone = biome.tones[(quest?.at ?? 0) % biome.tones.length]!;
  const scroller = useRef<HTMLDivElement>(null);
  const extras = useRef<HTMLDivElement>(null);
  const isOpen = (kind: LessonItem["kind"], id?: string) => open.kind === kind && (kind === "test" || (open as { id: string }).id === id);
  const allDone = doneCount === chapters.length;
  const total = chapters.length + 2;
  const cleared = doneCount + Number(begun) + Number(passed);
  const at = !begun ? "pre" : open.kind === "test" ? "test" : open.id;

  type Row = { key: string; lit: boolean; small: boolean; node: (side: "left" | "right") => ReactNode };
  const rows: Row[] = [];
  const stop = ({ key, ...o }: {
    key: string;
    kind: keyof typeof STOP_ICON;
    title: string;
    note: string;
    done: boolean;
    active: boolean;
    locked: boolean;
    review?: boolean;
    onPress: () => void;
  }) =>
    rows.push({
      key,
      lit: o.done,
      small: o.done && !o.active,
      node: (side) => (
        <StopRow
          {...o}
          side={side}
          biome={biome}
          m={m}
          art={
            <NodeArt
              id={biome.id}
              m={m}
              tone={tone}
              state={o.done ? "done" : o.locked ? "locked" : o.active ? "current" : "open"}
              icon={STOP_ICON[o.kind]}
              near={o.active}
              className="w-[64px]"
            />
          }
        />
      ),
    });

  stop({
    key: "pre",
    kind: "PRE",
    title: tt("Pre-test", "แบบทดสอบก่อนเรียน"),
    note: tt("Where you start from", "วัดจุดเริ่มต้น"),
    done: begun,
    active: !begun,
    locked: false,
    onPress: () => begun && onOpen({ kind: "test" }),
  });
  chapters.forEach((c, i) =>
    stop({
      key: c.id,
      kind: c.kind,
      title: pick(lang, c.titleEn, c.titleTh),
      note: `${tt(`Chapter ${i + 1}`, `บทที่ ${i + 1}`)} · ${c.kind === "VIDEO" ? tt("Video", "วิดีโอ") : tt("Document", "เอกสาร")} ${tt(`${c.minutes} min`, `${c.minutes} นาที`)}`,
      done: isDone(c.id),
      active: begun && isOpen("chapter", c.id),
      locked: !begun,
      review: toReview.has(c.id),
      onPress: () => begun && onOpen({ kind: "chapter", id: c.id }),
    }),
  );
  const chest = quest?.chest;
  if (chest && chest.points) {
    const ready = chest.state === "ready" || (chest.state === "locked" && allDone && begun);
    rows.push({
      key: "chest",
      lit: chest.state === "opened" || allDone,
      small: chest.state === "opened",
      node: (side) => (
        <StopRow
          side={side}
          biome={biome}
          m={m}
          title={chest.state === "opened" ? tt("Chest opened", "เปิดหีบแล้ว") : tt("Chest", "หีบสมบัติ")}
          note={tt(`${chest.points} points`, `${chest.points} คะแนน`)}
          done={chest.state === "opened"}
          active={false}
          locked={!ready && chest.state !== "opened"}
          call={ready ? tt("Open it", "เปิดได้แล้ว") : undefined}
          onPress={() => ready && onChest()}
          art={<ChestArt open={chest.state === "opened"} dull={!ready && chest.state !== "opened"} className={cn("w-[74px]", ready && "animate-chest-call")} />}
        />
      ),
    });
  }
  stop({
    key: "test",
    kind: "POST",
    title: tt("Post-test", "แบบทดสอบหลังเรียน"),
    note: passed ? tt("Certificate earned", "ได้ใบรับรองแล้ว") : allDone ? tt("Ready to take", "พร้อมทำแล้ว") : tt("After every chapter", "เปิดเมื่อเรียนครบทุกบท"),
    done: passed,
    active: begun && open.kind === "test",
    locked: !allDone || !begun,
    onPress: () => begun && onOpen({ kind: "test" }),
  });

  const name = quest ? pick(lang, quest.nameEn, quest.nameTh) : null;
  const gate = rows.length % 2 ? LEFT : RIGHT;
  const list = useRef<HTMLOListElement>(null);
  const walker = useRef<HTMLLIElement>(null);
  const walking = useWalk({ scroller, list, walker, to: rows.findIndex((r) => r.key === (mobyAt ?? at)), count: rows.length });

  return (
    <nav
      aria-label={tt("Course content", "เนื้อหาคอร์ส")}
      className="relative isolate flex h-full min-h-0 flex-col overflow-hidden rounded-2xl text-white"
      style={{ background: m.floorDeep }}
    >
      <HallDefs m={m} />
      <div className="relative z-10 shrink-0 px-4 pb-3 pt-3.5 shadow-[0_6px_14px_rgb(0_0_0/.3)]" style={{ background: `linear-gradient(135deg, ${biome.main}, ${biome.edge})` }}>
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <b>{tt("Stops cleared", "ด่านที่เคลียร์แล้ว")}</b>
          <b className="tabular-nums">
            {cleared}/{total}
          </b>
        </div>
        {/* one piece for every stop, so what is left can be counted */}
        <div aria-hidden className="mt-2 flex gap-1">
          {[begun, ...chapters.map((c) => isDone(c.id)), passed].map((d, i) => (
            <i key={i} className="h-2 flex-1 rounded-full transition-colors duration-500" style={{ background: d ? "#ffd45c" : "rgb(255 255 255 / .25)" }} />
          ))}
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <PanelRoom m={m} />
        <div ref={scroller} className="scroll-thin absolute inset-0 overflow-y-auto overscroll-contain [scrollbar-color:rgb(255_255_255/.4)_transparent]">
          <ol ref={list} className="relative flex flex-col-reverse px-3 pb-2">
            {rows.map((r, i) => (
              <li key={r.key} className="relative transition-[height] duration-500 ease-in-out" style={{ height: r.small ? ROW_CLEARED : ROW }}>
                <Way m={m} from={i % 2 ? RIGHT : LEFT} to={i + 1 === rows.length ? gate : i % 2 ? LEFT : RIGHT} lit={r.lit} />
                {r.node(i % 2 ? "right" : "left")}
              </li>
            ))}
            <li className="relative pb-4 pt-5">
              <Gate quest={quest} biome={biome} m={m} right={gate === RIGHT} passed={passed} name={name} onConquest={onConquest} />
            </li>
            {/* Moby, who goes along the path from stop to stop; `useWalk` says where */}
            <li ref={walker} role="presentation" aria-hidden className="pointer-events-none absolute left-0 top-0 z-20 -ml-[21px] -mt-5 w-[42px] opacity-0">
              <span className="block transition-transform duration-300">
                <Moby land={biome.id} mood={mobyAt ? "happy" : walking ? "look" : "idle"} />
              </span>
            </li>
          </ol>

          {documents.length || shorts.length ? (
            <div ref={extras} className="relative space-y-4 px-3 pb-4 pt-3" style={{ background: `${biome.deep}d9` }}>
              {documents.length ? (
                <Extras title={tt("Documents of this course", "เอกสารของคอร์สนี้")}>
                  {documents.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      aria-current={isOpen("document", d.id)}
                      onClick={() => onOpen({ kind: "document", id: d.id })}
                      className={cn(EXTRA, isOpen("document", d.id) && "bg-white !text-ink")}
                    >
                      <Tick done={d.completed}>
                        <FileText size={14} />
                      </Tick>
                      <span className="line-clamp-2 min-w-0 flex-1 leading-snug">{pick(lang, d.titleEn, d.titleTh)}</span>
                      {toReview.has(d.id) ? <Review /> : <span className="shrink-0 text-xs opacity-80">{tt(`${d.pages} pages`, `${d.pages} หน้า`)}</span>}
                    </button>
                  ))}
                </Extras>
              ) : null}
              {shorts.length ? (
                <Extras title="Shorts">
                  {shorts.map((s) => (
                    <Link key={s.id} href={`/lms/shorts?course=${slug}&s=${s.id}`} className={EXTRA}>
                      <Tick done={s.completed}>
                        <Clapperboard size={14} />
                      </Tick>
                      <span className="line-clamp-2 min-w-0 flex-1 leading-snug">{pick(lang, s.titleEn, s.titleTh)}</span>
                      <span className="shrink-0 text-xs tabular-nums opacity-80">{formatDuration(s.durationSec)}</span>
                    </Link>
                  ))}
                </Extras>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="relative z-10 flex shrink-0 items-center gap-2 px-3 py-2 text-xs" style={{ background: biome.deep }}>
        {documents.length || shorts.length ? (
          <button
            type="button"
            onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 font-medium hover:bg-white/10"
          >
            <FileText size={14} />
            {[
              documents.length ? tt(`${documents.length} documents`, `เอกสาร ${documents.length}`) : null,
              shorts.length ? `Shorts ${shorts.length}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </button>
        ) : null}
        <button
          type="button"
          role="switch"
          aria-checked={playOn}
          onClick={() => onPlayOn(!playOn)}
          title={tt("After a chapter, the next one starts by itself", "เรียนจบบทแล้วไปบทถัดไปให้เอง")}
          className="ml-auto flex min-h-9 items-center gap-2 rounded-lg px-2 font-medium hover:bg-white/10"
        >
          {tt("Go on by itself", "เรียนต่ออัตโนมัติ")}
          <span aria-hidden className={cn("relative h-5 w-9 rounded-full transition-colors duration-200", playOn ? "bg-[#ffd45c]" : "bg-white/30")}>
            <i className={cn("absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow transition-transform duration-200", playOn && "translate-x-4")} />
          </span>
        </button>
      </div>
    </nav>
  );
}

/* -------------------------------------------------------------------- parts */

/** One stop: the thing itself on one side, what it is and how it stands on the other. */
function StopRow({
  side,
  biome,
  m,
  art,
  title,
  note,
  done,
  active,
  locked,
  review,
  call,
  onPress,
}: {
  side: "left" | "right";
  biome: Biome;
  m: Stuff;
  art: ReactNode;
  title: string;
  note: string;
  done: boolean;
  active: boolean;
  locked: boolean;
  review?: boolean;
  call?: string;
  onPress: () => void;
}) {
  const { tt } = useT();
  const standing: Standing = done ? "clear" : active ? "here" : locked ? "locked" : "todo";
  const says = {
    clear: tt("Cleared", "เคลียร์แล้ว"),
    here: tt("You are here", "กำลังเรียน"),
    todo: tt("To clear", "ต้องเคลียร์"),
    locked: tt("Locked", "ยังล็อก"),
  }[standing];
  const small = done && !active;
  return (
    <button
      type="button"
      aria-current={active}
      aria-disabled={locked || undefined}
      onClick={onPress}
      className={cn(
        "group absolute inset-0 flex items-center gap-1 rounded-2xl text-left outline-none hover:z-10 focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-white",
        side === "right" && "flex-row-reverse",
        locked && "cursor-default",
      )}
    >
      <span className={cn("relative grid w-[34%] shrink-0 origin-bottom place-items-center self-stretch transition-transform duration-500", small && "scale-[.74]")}>
        {/* the round of stone it stands on */}
        <span
          aria-hidden
          className="absolute bottom-1.5 h-8 w-[104px] rounded-[50%] border-[5px] transition-[border-color,box-shadow] duration-700"
          style={{ background: locked ? m.pierShade : m.pierLight, borderColor: done ? "#ffd45c" : active ? "#fff" : m.pierShade, boxShadow: active ? `0 0 26px 6px ${biome.bright}` : "0 4px 8px rgb(0 0 0 / .4)" }}
        />
        <span className={cn("relative mb-1.5 transition-transform duration-200", !locked && "group-hover:-translate-y-1 group-hover:scale-105")}>{art}</span>
      </span>
      <span className={cn("flex min-w-0 flex-1", side === "right" && "justify-end")}>
        {small ? (
          // cleared: its name and a check; the rest unfolds when pointed at
          <span className="block max-w-full rounded-xl bg-black/55 px-2.5 py-1.5 text-white transition-colors duration-200 group-hover:bg-black/85 group-focus-visible:bg-black/85">
            <span className="flex items-center gap-2">
              <span className="line-clamp-1 min-w-0 text-[13px] font-medium leading-snug group-hover:line-clamp-2 group-focus-visible:line-clamp-2">{title}</span>
              <ClearMark />
              {review ? <Review /> : null}
            </span>
            <span className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr]">
              <span className="block min-h-0 overflow-hidden text-xs text-white/85">
                <span className="block pt-0.5">
                  <b className="text-[#ffd45c]">{says}</b> · {note}
                </span>
              </span>
            </span>
          </span>
        ) : (
          <span
            className={cn(
              "block w-full rounded-xl px-3 py-2 transition-[background-color,color,box-shadow] duration-500",
              active ? "bg-white text-ink shadow-[0_6px_18px_rgb(0_0_0/.35)]" : locked ? "bg-black/45 text-white/80" : "bg-black/60 text-white group-hover:bg-black/75",
            )}
          >
            <span className="line-clamp-2 text-sm font-bold leading-snug">{title}</span>
            <span className={cn("mt-0.5 block truncate text-xs", active ? "text-muted" : "text-white/80")}>{note}</span>
            <span className="mt-1 flex flex-wrap items-center gap-1.5">
              {done ? <ClearMark label={says} /> : null}
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
                  call ? "bg-[#ffd45c] text-[#4a2c00]" : active ? "text-white" : standing === "locked" ? "bg-white/15" : "bg-white text-ink",
                )}
                style={active && !call ? { background: biome.main } : undefined}
              >
                {standing === "locked" && !call ? <Lock size={10} strokeWidth={3} /> : null}
                {call ?? (active && done ? tt("Open now", "เปิดอยู่") : says)}
              </span>
              {review ? <Review /> : null}
            </span>
          </span>
        )}
      </span>
    </button>
  );
}

/** Cleared, as a check on gold. */
function ClearMark({ label }: { label?: string }) {
  return (
    <span title={label} className="grid size-[18px] shrink-0 place-items-center rounded-full bg-[#ffd45c] text-[#4a2c00]">
      <Check size={11} strokeWidth={4} aria-hidden />
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}

function Review() {
  const { tt } = useT();
  return <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-white">{tt("Review", "ทบทวน")}</span>;
}

const EXTRA =
  "flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm font-medium text-white outline-none transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white";

function Extras({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="px-2.5 pb-1 text-xs font-bold text-white/80">{title}</h3>
      {children}
    </section>
  );
}

function Tick({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <span className={cn("grid size-7 shrink-0 place-items-center rounded-full", done ? "bg-[#ffd45c] text-[#4a2c00]" : "bg-white/20")}>
      {done ? <Check size={14} strokeWidth={3.4} /> : children}
    </span>
  );
}

/** The path from one stop up to the next. Its light runs up it when the stop is cleared. */
function Way({ m, from, to, lit }: { m: Stuff; from: number; to: number; lit: boolean }) {
  const d = `M${from} 101 C${from} 40 ${to} 62 ${to} -1`;
  const line = { d, fill: "none", vectorEffect: "non-scaling-stroke" as const };
  const box = "pointer-events-none absolute inset-x-0 bottom-5 h-full w-full overflow-visible";
  return (
    <>
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className={box}>
        <path {...line} stroke="#000" opacity=".35" strokeWidth="42" />
        <path {...line} stroke={m.pierShade} strokeWidth="35" />
        <path {...line} stroke={m.pier} strokeWidth="27" />
        <path {...line} stroke={m.pierLight} strokeWidth="4" strokeDasharray="9 11" opacity=".75" />
      </svg>
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className={cn(box, "transition-[clip-path] duration-[1400ms] ease-in-out")}
        style={{ clipPath: lit ? "inset(-30px)" : "inset(calc(100% + 30px) -30px -30px)" }}
      >
        <path {...line} stroke="#ffd45c" strokeWidth="35" />
        <path {...line} stroke={m.run} strokeWidth="27" />
        <path {...line} stroke="#fff" strokeWidth="4" strokeDasharray="9 11" opacity=".75" />
      </svg>
    </>
  );
}

const curve = (a: number, b: number, c: number, d: number, k: number) => {
  const j = 1 - k;
  return j * j * j * a + 3 * j * j * k * b + 3 * j * k * k * c + k * k * k * d;
};

/**
 * Moves Moby along the path to stop `to`, at a walking pace, with the panel
 * following it (owner, 2026-12-17: it used to jump). While nothing on the path
 * is open it stays where it was. Says whether it is on its way.
 */
function useWalk({
  scroller,
  list,
  walker,
  to,
  count,
}: {
  scroller: React.RefObject<HTMLDivElement | null>;
  list: React.RefObject<HTMLOListElement | null>;
  walker: React.RefObject<HTMLLIElement | null>;
  to: number;
  count: number;
}) {
  const at = useRef<number | null>(null);
  const moving = useRef(false);
  const [walking, setWalking] = useState(false);

  useLayoutEffect(() => {
    const el = scroller.current;
    const ol = list.current;
    const me = walker.current;
    if (!el || !ol || !me || !count) return;

    /** puts Moby at a point of the path, 2.5 being halfway from the third stop to the fourth; returns its height */
    const put = (t: number) => {
      const i = Math.max(0, Math.min(count - 1, Math.floor(t)));
      const k = t - i;
      const row = ol.children[i] as HTMLElement;
      const [a, b] = i % 2 ? [RIGHT, LEFT] : [LEFT, RIGHT];
      const x = curve(a, a, b, b, k);
      const foot = row.offsetTop + row.offsetHeight - FOOT - row.offsetHeight * (1 - curve(101, 40, 62, -1, k) / 100);
      // beside the thing on the stop, on the side of the words
      const aside = ((50 - x) / (50 - LEFT)) * 36;
      me.style.transform = `translate(${(row.offsetLeft + (row.offsetWidth * x) / 100 + aside).toFixed(1)}px, ${(foot - 66).toFixed(1)}px)`;
      me.style.opacity = "1";
      return foot - 36;
    };
    const middle = (y: number) => Math.max(0, Math.min(el.scrollHeight - el.clientHeight, y - el.clientHeight / 2));

    const goal = to < 0 ? (at.current ?? 0) : to;
    if (at.current === null || reducedMotion()) {
      at.current = goal;
      el.scrollTop = middle(put(goal));
    } else if (goal !== at.current) {
      const from = at.current;
      const ms = Math.min(3200, 850 + Math.abs(goal - from) * 520);
      const body = me.firstElementChild as HTMLElement;
      const top = el.scrollTop;
      let began = 0;
      let frame = 0;
      let follow = true;
      let x = NaN;
      const letGo = () => void (follow = false);
      el.addEventListener("wheel", letGo, { passive: true });
      el.addEventListener("touchmove", letGo, { passive: true });
      moving.current = true;
      setWalking(true);
      const step = (time: number) => {
        began ||= time;
        const k = Math.min(1, (time - began) / ms);
        const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
        const t = from + (goal - from) * e;
        at.current = t;
        const y = put(t);
        // it looks where it is going; drawn facing left
        const now = me.getBoundingClientRect().left;
        if (Math.abs(now - x) > 0.4) body.style.transform = now > x ? "scaleX(-1)" : "none";
        x = now;
        if (follow) el.scrollTop = top + (middle(y) - top) * Math.min(1, k * 1.6);
        if (k < 1) frame = requestAnimationFrame(step);
        else stop();
      };
      const stop = () => {
        cancelAnimationFrame(frame);
        el.removeEventListener("wheel", letGo);
        el.removeEventListener("touchmove", letGo);
        body.style.transform = "none";
        moving.current = false;
        setWalking(false);
      };
      frame = requestAnimationFrame(step);
      return stop;
    }
    // rows grow and shrink as stops are cleared: it stays on its own
    return undefined;
  }, [to, count, scroller, list, walker]);

  useEffect(() => {
    const ol = list.current;
    if (!ol) return;
    const watch = new ResizeObserver(() => {
      const me = walker.current;
      const i = at.current;
      if (moving.current || i === null || !me) return;
      const row = ol.children[Math.round(i)] as HTMLElement | undefined;
      if (!row) return;
      const x = Math.round(i) % 2 ? RIGHT : LEFT;
      const aside = ((50 - x) / (50 - LEFT)) * 36;
      me.style.transform = `translate(${(row.offsetLeft + (row.offsetWidth * x) / 100 + aside).toFixed(1)}px, ${(row.offsetTop + row.offsetHeight - FOOT - 66).toFixed(1)}px)`;
    });
    watch.observe(ol);
    return () => watch.disconnect();
  }, [list, walker]);

  return walking;
}

/** The room behind the path: flagstones between two pillars with their lamps. It does not scroll. */
function PanelRoom({ m }: { m: Stuff }) {
  return (
    <svg aria-hidden viewBox="0 0 380 640" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 size-full">
      <rect width="380" height="640" fill={m.floor} />
      <g stroke={m.joint} strokeWidth="2.500" opacity=".7">
        {Array.from({ length: 14 }, (_, r) => (
          <path key={r} d={`M0 ${r * 48} H380${[0, 1, 2, 3, 4].map((c) => ` M${c * 92 + (r % 2 ? 46 : 0)} ${r * 48} v48`).join("")}`} />
        ))}
      </g>
      <rect width="380" height="640" fill="url(#hall-edges)" />
      <circle cx="190" cy="-10" r="300" fill="url(#hall-glow)" opacity=".55" />
    </svg>
  );
}

/** The top of the path: the door to the next course, the guardian, or the end. */
function Gate({
  quest: q,
  biome,
  m,
  right,
  passed,
  name,
  onConquest,
}: {
  quest: Quest | null;
  biome: Biome;
  m: Stuff;
  right: boolean;
  passed: boolean;
  name: string | null;
  onConquest: () => void;
}) {
  const { tt, lang } = useT();
  const box = cn("flex items-center gap-3 rounded-2xl border-2 p-3 text-left", right && "flex-row-reverse");
  const won = q?.state === "cleared";

  if (q?.next) {
    const inside = (
      <>
        <svg viewBox="-52 -118 104 126" aria-hidden className="w-[72px] shrink-0">
          <Window id={biome.id} m={m} x={0} y={0} w={84} h={112} round />
          {passed ? null : <path d="M-40 0 V-70 A40 40 0 0 1 40 -70 V0 Z" fill={biome.deep} opacity=".72" />}
        </svg>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-xs text-white/85">
            {passed ? null : <Lock size={11} />} {tt("Next course", "คอร์สถัดไป")}
          </span>
          <span className="line-clamp-2 text-sm font-bold leading-snug">{pick(lang, q.next.titleEn, q.next.titleTh)}</span>
          <span className="mt-1 flex items-center gap-1 text-xs font-medium">
            {passed ? (
              <>
                {tt("Go in", "เข้าไปต่อ")} <ArrowRight size={13} />
              </>
            ) : (
              tt("Opens after the post-test", "เปิดเมื่อผ่านแบบทดสอบหลังเรียน")
            )}
          </span>
        </span>
      </>
    );
    return passed ? (
      <Link href={`/lms/${q.next.slug}`} data-travel={biome.id} className={cn(box, "transition-transform hover:-translate-y-0.5")} style={{ background: biome.main, borderColor: "#ffd45c" }}>
        {inside}
      </Link>
    ) : (
      <div className={cn(box, "border-white/25 bg-black/55")}>{inside}</div>
    );
  }

  if (q) {
    const left = q.total - q.done;
    return (
      <button
        type="button"
        onClick={won ? onConquest : undefined}
        disabled={!won}
        className={cn(box, "w-full disabled:cursor-default", won ? "border-[#ffd45c]" : "border-white/25 bg-black/55")}
        style={won ? { background: biome.main } : undefined}
      >
        <GuardianArt id={biome.id} asleep={won} className="w-[76px] shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-white/85">{name}</span>
          <span className="block text-sm font-bold leading-snug">{won ? tt("Conquered", "พิชิตแล้ว") : pick(lang, biome.guardianEn, biome.guardianTh)}</span>
          <span className="mt-1 flex items-center gap-1 text-xs font-medium">
            {won ? (
              <>
                {tt("See what is next", "ดูว่าไปไหนต่อ")} <ArrowRight size={13} />
              </>
            ) : (
              tt(`${left} ${left === 1 ? "stop" : "stops"} left to win`, `เคลียร์อีก ${left} ด่านเพื่อชนะ`)
            )}
          </span>
        </span>
      </button>
    );
  }

  return (
    <div className={cn(box, passed ? "border-[#ffd45c]" : "border-white/25 bg-black/55")} style={passed ? { background: biome.main } : undefined}>
      <span className={cn("grid size-14 shrink-0 place-items-center rounded-full", passed ? "bg-[#ffd45c] text-[#4a2c00]" : "bg-white/15")}>
        {passed ? <Trophy size={26} /> : <ClipboardList size={24} />}
      </span>
      <span className="text-sm font-bold leading-snug">{passed ? tt("Course cleared", "เคลียร์คอร์สนี้แล้ว") : tt("Pass the post-test to clear this course", "ผ่านแบบทดสอบหลังเรียนเพื่อเคลียร์คอร์สนี้")}</span>
    </div>
  );
}
