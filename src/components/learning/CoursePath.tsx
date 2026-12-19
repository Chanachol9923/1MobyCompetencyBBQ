"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clapperboard, ClipboardList, FileText, Flag, Gift, Lock, Play, type LucideIcon } from "lucide-react";
import type { Biome } from "@/components/idp/biomes";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { PlayerChapter } from "@/server/learning";
import type { Quest } from "@/server/plan-world";
import { ChestArt } from "./journey/ChestArt";
import { STOP_ICON } from "./journey/JourneyTrail";
import { formatDuration, type DocumentCard, type ShortCard } from "./media-types";
import { Moby } from "./Moby";
import { Summit } from "./QuestBar";
import { pick } from "./model";
import { MAP, mapOf } from "./trail";

/** What is open on the course page. */
export type LessonItem =
  /** `item` is the piece of the chapter; the one they stopped at when left out */
  { kind: "chapter"; id: string; item?: string } | { kind: "document"; id: string } | { kind: "test"; /** pressed from the pre-test's stop: looking back at its result */ pre?: boolean };

/** How a stop on the way stands, in one word and one colour. */
type Standing = "clear" | "here" | "todo" | "locked";

const ROW = 92;
/** one that is cleared is drawn smaller */
const ROW_CLEARED = 76;
/** the room one piece of a chapter's content takes on the path below the chapter */
const DOT = 44;
/** from the foot of a row to where the path runs through it */
const FOOT = 20;
/** where the middle of a stop is, out of 100 across; left and right in turn */
const LEFT = 17;
const RIGHT = 83;

/**
 * The course as a stretch of a walk: its pre-test, chapters, chest and
 * post-test are stops on a trail drawn like a flat guidebook map, from the
 * bottom of the panel up to the next course, or the summit flag, at the top
 * (owner, 2026-12-17; light and plain since 2026-12-18). Every stop says in
 * words whether it is cleared or still to clear, and pressing one opens it
 * beside the panel.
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
  isItemDone,
  isLocked,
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
  isItemDone: (itemId: string) => boolean;
  /** the chapters before it are not finished yet */
  isLocked: (chapterId: string) => boolean;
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
  const scroller = useRef<HTMLDivElement>(null);
  const extras = useRef<HTMLDivElement>(null);
  const isOpen = (kind: LessonItem["kind"], id?: string) => open.kind === kind && (kind === "test" || (open as { id: string }).id === id);
  const allDone = doneCount === chapters.length;
  const total = chapters.length + 2;
  const cleared = doneCount + Number(begun) + Number(passed);
  // the pre-test's result is looked at from its own stop, so Moby goes there
  const lookingBack = open.kind === "test" && open.pre === true;
  const at = !begun || lookingBack ? "pre" : open.kind === "test" ? "test" : open.id;
  // A post-test that is not open yet (chapters left) is only being looked at:
  // the person is still at the next thing to watch or read, and Moby stays there.
  const resumeChapter = open.kind === "test" && !lookingBack && begun && !allDone ? chapters.find((x) => !isDone(x.id) && !isLocked(x.id)) : undefined;
  const resume = resumeChapter ? (resumeChapter.items.find((it) => !isItemDone(it.id)) ?? resumeChapter.items[0])?.id ?? null : null;

  /** one video or file of a chapter: a small dot on the path after the chapter's stop */
  type Dot = { id: string; label: string; name: string; done: boolean; on: boolean; locked: boolean; single: boolean; onPress: () => void };
  type Row = {
    key: string;
    lit: boolean;
    small: boolean;
    /** this chapter's content, on the way from its stop up to the next one */
    dots?: Dot[];
    node: (side: "left" | "right") => ReactNode;
  };
  const rows: Row[] = [];
  const stop = ({ key, ...o }: {
    key: string;
    kind: keyof typeof STOP_ICON;
    /** what the stop is, always shown over its name: "Chapter 2", "Test" */
    kicker?: string;
    /** a chapter's number, on its mark */
    number?: number;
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
          art={<StopDot state={o.done ? "done" : o.locked ? "locked" : o.active ? "here" : "open"} icon={STOP_ICON[o.kind]} color={biome.main} summit={o.kind === "POST"} number={o.number} />}
        />
      ),
    });

  stop({
    key: "pre",
    kind: "PRE",
    kicker: tt("Test", "แบบทดสอบ"),
    title: tt("Pre-test", "แบบทดสอบก่อนเรียน"),
    note: tt("Where you start from", "วัดจุดเริ่มต้น"),
    done: begun,
    active: !begun || lookingBack,
    locked: false,
    onPress: () => begun && onOpen({ kind: "test", pre: true }),
  });
  chapters.forEach((c, i) => {
    const here = begun && (isOpen("chapter", c.id) || resumeChapter?.id === c.id);
    const shut = !begun || isLocked(c.id);
    const videos = c.items.filter((it) => it.kind === "VIDEO").length;
    const what =
      c.items.length > 1
        ? tt(`${c.items.length} items`, `เนื้อหา ${c.items.length} ชิ้น`)
        : videos
          ? tt("Video", "วิดีโอ")
          : tt("Document", "เอกสาร");
    stop({
      key: c.id,
      kind: videos ? "VIDEO" : "PDF",
      kicker: `${tt(`Chapter ${i + 1}`, `บทที่ ${i + 1}`)}${c.items.length > 1 ? ` · ${tt(`${c.items.length} parts`, `${c.items.length} ชิ้น`)}` : ""}`,
      number: i + 1,
      title: pick(lang, c.titleEn, c.titleTh),
      note:
        begun && shut
          ? tt("finish the chapter before it first", "เรียนบทก่อนหน้าให้จบก่อน")
          : `${tt(`Chapter ${i + 1}`, `บทที่ ${i + 1}`)} · ${what} ${tt(`${c.minutes} min`, `${c.minutes} นาที`)}`,
      done: isDone(c.id),
      active: here,
      locked: shut,
      review: toReview.has(c.id),
      onPress: () => begun && onOpen({ kind: "chapter", id: c.id }),
    });
    // its videos and files follow it on the path, 1.1 first, before the next stop
    // (owner, 2026-12-19: a big stop is a chapter, a small dot one piece of its
    // content; drawn before the chapter they looked like clips outside any chapter)
    const own = rows[rows.length - 1];
    if (own)
      own.dots = c.items.map((it, k) => ({
        id: it.id,
        label: c.items.length > 1 ? `${i + 1}.${k + 1}` : `${i + 1}`,
        name: pick(lang, it.titleEn, it.titleTh),
        done: isItemDone(it.id),
        on: here && (open.kind === "chapter" ? (open.item ?? c.items[0]?.id) === it.id : it.id === resume),
        locked: shut,
        single: c.items.length === 1,
        onPress: () => begun && !shut && onOpen({ kind: "chapter", id: c.id, item: it.id }),
      }));
  });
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
          title={chest.state === "opened" ? tt("Chest opened", "เปิดหีบแล้ว") : tt("Chest", "หีบสมบัติ")}
          note={tt(`${chest.points} points`, `${chest.points} คะแนน`)}
          done={chest.state === "opened"}
          active={false}
          locked={!ready && chest.state !== "opened"}
          call={ready ? tt("Open it", "เปิดได้แล้ว") : undefined}
          onPress={() => ready && onChest()}
          art={<ChestArt open={chest.state === "opened"} dull={!ready && chest.state !== "opened"} className={cn("w-[62px]", ready && "animate-chest-call")} />}
        />
      ),
    });
  }
  stop({
    key: "test",
    kind: "POST",
    kicker: tt("Test", "แบบทดสอบ"),
    title: tt("Post-test", "แบบทดสอบหลังเรียน"),
    note: passed ? tt("Certificate earned", "ได้ใบรับรองแล้ว") : allDone ? tt("Ready to take", "พร้อมทำแล้ว") : tt("After every chapter", "เปิดเมื่อเรียนครบทุกบท"),
    done: passed,
    active: begun && allDone && open.kind === "test" && !lookingBack,
    locked: !allDone || !begun,
    onPress: () => begun && onOpen({ kind: "test" }),
  });

  const name = quest ? pick(lang, quest.nameEn, quest.nameTh) : null;
  const gate = rows.length % 2 ? LEFT : RIGHT;
  const list = useRef<HTMLOListElement>(null);
  const walker = useRef<HTMLLIElement>(null);
  // Moby stands where the person is: at the dot of the video or file open now,
  // else at the stop (a test, the chest); between dots it walks the path
  /** where on the path the k-th dot of row i lies (i + how far towards the next stop) */
  const dotParam = (i: number, k: number) => {
    const r = rows[i]!;
    const base = r.small ? ROW_CLEARED : ROW;
    const height = base + r.dots!.length * DOT;
    return i + wayParam((height - base - DOT * (k + 0.5) + 6 + FOOT) / height);
  };
  const dotAt = (() => {
    if (mobyAt) return -1;
    const mine = (d: Dot) => d.on;
    if (!resume && open.kind !== "chapter") return -1;
    const i = rows.findIndex((r) => r.dots?.some(mine));
    if (i < 0) return -1;
    return dotParam(i, rows[i]!.dots!.findIndex(mine));
  })();
  // every place Moby can stand: the stops and the dots between them
  const nodes = rows.flatMap((r, i) => [i, ...(r.dots ?? []).map((_, k) => dotParam(i, k))]);
  const walking = useWalk({ scroller, list, walker, to: dotAt >= 0 ? dotAt : rows.findIndex((r) => r.key === (mobyAt ?? at)), count: rows.length, nodes });

  return (
    <nav
      aria-label={tt("Course content", "เนื้อหาคอร์ส")}
      className="keep-light relative isolate flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-line text-ink"
      style={{ background: mapOf(biome.id).ground }}
    >
      <div className="relative z-10 shrink-0 border-b border-line bg-white px-4 pb-3 pt-3.5">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <b>{tt("Stops cleared", "ด่านที่เคลียร์แล้ว")}</b>
          <b className="tabular-nums" style={{ color: biome.main }}>
            {cleared}/{total}
          </b>
        </div>
        {/* one piece for every stop, so what is left can be counted */}
        <div aria-hidden className="mt-2 flex gap-1">
          {[begun, ...chapters.map((c) => isDone(c.id)), passed].map((d, i) => (
            <i key={i} className="h-2 flex-1 rounded-full transition-colors duration-500" style={{ background: d ? biome.main : "#e3e8ee" }} />
          ))}
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <PanelMap land={biome.id} />
        <div ref={scroller} className="scroll-thin absolute inset-0 overflow-y-auto overscroll-contain [scrollbar-color:rgb(0_0_0/.2)_transparent]">
          <ol ref={list} className="relative flex flex-col-reverse px-3 pb-2">
            {rows.map((r, i) => {
              const base = r.small ? ROW_CLEARED : ROW;
              const height = base + (r.dots?.length ?? 0) * DOT;
              const from = i % 2 ? RIGHT : LEFT;
              const to = i + 1 === rows.length ? gate : i % 2 ? LEFT : RIGHT;
              return (
              <li key={r.key} className="relative transition-[height] duration-500 ease-in-out" style={{ height }}>
                <Way land={biome.id} color={biome.main} from={from} to={to} lit={r.lit} />
                {r.dots?.map((d, k) => {
                  // up the path from the stop: the first piece lowest
                  const y = height - base - DOT * (k + 0.5) + 6;
                  return <ContentDot key={d.id} dot={d} x={onWay(from, to, (y + FOOT) / height)} y={y} color={biome.main} />;
                })}
                <div className="absolute inset-x-0 bottom-0" style={{ height: r.small ? ROW_CLEARED : ROW }}>
                  {r.node(i % 2 ? "right" : "left")}
                </div>
              </li>
              );
            })}
            <li className="relative pb-4 pt-5">
              <Gate quest={quest} biome={biome} right={gate === RIGHT} passed={passed} name={name} onConquest={onConquest} />
            </li>
            {/* Moby, who goes along the path from stop to stop; `useWalk` says where */}
            <li ref={walker} role="presentation" aria-hidden className="pointer-events-none absolute left-0 top-0 z-20 -ml-[21px] -mt-5 w-[42px] opacity-0">
              <span className="block transition-transform duration-300">
                <Moby land={biome.id} mood={mobyAt ? "happy" : walking ? "look" : "idle"} />
              </span>
            </li>
          </ol>

          {documents.length || shorts.length ? (
            <div ref={extras} className="relative space-y-4 border-t border-line bg-white/90 px-3 pb-4 pt-3">
              {documents.length ? (
                <Extras title={tt("Documents of this course", "เอกสารของคอร์สนี้")}>
                  {documents.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      aria-current={isOpen("document", d.id)}
                      onClick={() => onOpen({ kind: "document", id: d.id })}
                      className={cn(EXTRA, isOpen("document", d.id) && "bg-ink/[.06] font-bold")}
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

      <div className="relative z-10 flex shrink-0 items-center gap-2 border-t border-line bg-white px-3 py-2 text-xs text-muted">
        {documents.length || shorts.length ? (
          <button
            type="button"
            onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 font-medium hover:bg-ink/5"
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
          className="ml-auto flex min-h-9 items-center gap-2 rounded-lg px-2 font-medium hover:bg-ink/5"
        >
          {tt("Go on by itself", "เรียนต่ออัตโนมัติ")}
          <span aria-hidden className={cn("relative h-5 w-9 rounded-full transition-colors duration-200", !playOn && "bg-[#cfd6de]")} style={playOn ? { background: biome.main } : undefined}>
            <i className={cn("absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow transition-transform duration-200", playOn && "translate-x-4")} />
          </span>
        </button>
      </div>
    </nav>
  );
}

/* -------------------------------------------------------------------- parts */

/** Across, out of 100, where the path drawn by `Way` is at a height (0 its top, 1 its foot). */
function onWay(from: number, to: number, height: number) {
  return bez(wayParam(height), from, from, to, to);
}

const bez = (t: number, a: number, b: number, c: number, d: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

/** How far along the path drawn by `Way` (0 at its stop, 1 at the next) a height is (0 its top, 1 its foot). */
function wayParam(height: number) {
  const target = height * 100;
  // the path's own curve: (from, 101) (from, 40) (to, 62) (to, -1); its height falls as t grows
  let lo = 0;
  let hi = 1;
  for (let n = 0; n < 24; n++) {
    const mid = (lo + hi) / 2;
    if (bez(mid, 101, 40, 62, -1) > target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** One video or file of a chapter, as a small dot on the path; its name shows when pointed at. */
function ContentDot({
  dot,
  x,
  y,
  color,
}: {
  dot: { id: string; label: string; name: string; done: boolean; on: boolean; locked: boolean; single: boolean; onPress: () => void };
  x: number;
  y: number;
  color: string;
}) {
  const { tt } = useT();
  const state = dot.done ? tt("done", "เรียนแล้ว") : dot.locked ? tt("locked", "ยังล็อก") : dot.on ? tt("open now", "กำลังเปิดอยู่") : tt("to do", "ยังไม่ได้เรียน");
  const right = x > 50;
  return (
    <button
      type="button"
      aria-current={dot.on ? "step" : undefined}
      aria-disabled={dot.locked || undefined}
      aria-label={`${dot.label} ${dot.name}, ${state}`}
      onClick={dot.onPress}
      className={cn("group absolute z-[5] -translate-x-1/2 -translate-y-1/2 rounded-full outline-none", dot.locked && "cursor-default")}
      style={{ left: `${x}%`, top: y }}
    >
      <span
        className={cn(
          "grid size-7 place-items-center rounded-full border-[3px] border-white text-[10px] font-bold tabular-nums shadow-[0_2px_5px_rgb(16_24_40/.22)] transition-transform duration-200",
          !dot.locked && "group-hover:scale-110 group-focus-visible:scale-110",
          dot.on && "size-8 ring-3 ring-white/70",
          dot.done || dot.on ? "text-white" : dot.locked ? "bg-[#e3e8ee] text-[#8592a0]" : "bg-white",
        )}
        style={dot.done ? { background: MAP.done } : dot.on ? { background: color } : dot.locked ? undefined : { color, boxShadow: `inset 0 0 0 2px ${color}, 0 2px 5px rgb(16 24 40 / .22)` }}
      >
        {dot.done ? <Check size={13} strokeWidth={3.6} /> : dot.locked ? <Lock size={11} strokeWidth={3} /> : dot.label}
      </span>
      {/* its name, beside it, when pointed at, or open in a chapter of several (one alone shares the chapter's name) */}
      <span
        className={cn(
          "pointer-events-none absolute top-1/2 max-w-[150px] -translate-y-1/2 truncate rounded-lg bg-white px-2 py-1 text-[11px] font-medium text-ink shadow-[0_2px_8px_rgb(16_24_40/.16)] transition-opacity duration-150",
          right ? "right-[calc(100%+6px)]" : "left-[calc(100%+6px)]",
          "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
        )}
      >
        {dot.name}
      </span>
    </button>
  );
}

/** One stop: the thing itself on one side, what it is and how it stands on the other. */
function StopRow({
  side,
  biome,
  art,
  kicker,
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
  art: ReactNode;
  kicker?: string;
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
        "group absolute inset-0 flex items-center gap-1 rounded-2xl text-left outline-none hover:z-10 focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ink/40",
        side === "right" && "flex-row-reverse",
        locked && "cursor-default",
      )}
    >
      <span className={cn("relative grid w-[34%] shrink-0 origin-bottom place-items-center self-stretch transition-transform duration-500", small && "scale-[.74]")}>
        {/* its shadow on the ground */}
        <span aria-hidden className="absolute bottom-3 h-3 w-14 rounded-[50%] bg-[#2b5a3a]/15" />
        <span className={cn("relative mb-3 transition-transform duration-200", !locked && "group-hover:-translate-y-1 group-hover:scale-105")}>{art}</span>
      </span>
      <span className={cn("flex min-w-0 flex-1", side === "right" && "justify-end")}>
        {/* the same small sign for every stop: its name and a mark, shown only when
            pointed at or focused (owner, 2026-12-19: always shown it was too busy) */}
        <span
          className={cn(
            "block max-w-full rounded-xl px-2.5 py-1.5 opacity-0 transition-[opacity,background-color,color,box-shadow] duration-200 group-hover:opacity-100 group-focus-visible:opacity-100",
            active ? "bg-white shadow-[0_6px_18px_rgb(16_24_40/.16)] ring-2" : "bg-white/85 shadow-[0_1px_3px_rgb(16_24_40/.08)] group-hover:bg-white group-focus-visible:bg-white",
          )}
          style={active ? ({ "--tw-ring-color": biome.main } as React.CSSProperties) : undefined}
        >
          {kicker ? (
            <span className="block text-[10px] font-bold uppercase leading-tight tracking-wide" style={{ color: locked ? "#8592a0" : biome.main }}>
              {kicker}
            </span>
          ) : null}
          <span className="flex items-center gap-2">
            <span className={cn("line-clamp-2 min-w-0 text-[13px] font-medium leading-snug", locked && "text-muted")}>{title}</span>
            <Mark standing={call ? "ready" : standing} here={biome.main} />
            {review ? <Review /> : null}
          </span>
          <span className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr]">
            <span className="block min-h-0 overflow-hidden text-xs text-muted">
              <span className="block pt-0.5">
                <b className="text-ink">{call ?? says}</b> · {note}
              </span>
            </span>
          </span>
        </span>
      </span>
    </button>
  );
}

/** How a stop stands, always as one small round mark; the words for it are on the sign. */
function Mark({ standing, here }: { standing: Standing | "ready"; here: string }) {
  const round = "grid size-[18px] shrink-0 place-items-center rounded-full";
  if (standing === "todo") return <span aria-hidden className={cn(round, "border-2 border-[#b7c2cd]")} />;
  if (standing === "locked")
    return (
      <span aria-hidden className={cn(round, "bg-[#e6eaef] text-muted")}>
        <Lock size={10} strokeWidth={3} />
      </span>
    );
  if (standing === "here")
    return (
      <span aria-hidden className={cn(round, "text-white")} style={{ background: here }}>
        <Play size={9} fill="currentColor" className="translate-x-px" />
      </span>
    );
  return (
    <span aria-hidden className={cn(round, "text-white")} style={{ background: standing === "ready" ? MAP.here : MAP.done }}>
      {standing === "ready" ? <Gift size={11} strokeWidth={2.5} /> : <Check size={11} strokeWidth={4} />}
    </span>
  );
}

function Review() {
  const { tt } = useT();
  return <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-white">{tt("Review", "ทบทวน")}</span>;
}

const EXTRA =
  "flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm font-medium text-ink outline-none transition-colors hover:bg-ink/5 focus-visible:ring-2 focus-visible:ring-ink/40";

function Extras({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="px-2.5 pb-1 text-xs font-bold text-muted">{title}</h3>
      {children}
    </section>
  );
}

function Tick({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <span className={cn("grid size-7 shrink-0 place-items-center rounded-full", done ? "text-white" : "bg-[#e9eef3] text-muted")} style={done ? { background: MAP.done } : undefined}>
      {done ? <Check size={14} strokeWidth={3.4} /> : children}
    </span>
  );
}

/** The trail from one stop up to the next: a pale path with a dashed line, green once the stop is cleared. */
function Way({ land, color, from, to, lit }: { land: Biome["id"]; color: string; from: number; to: number; lit: boolean }) {
  const MAP = mapOf(land);
  const d = `M${from} 101 C${from} 40 ${to} 62 ${to} -1`;
  const line = { d, fill: "none", vectorEffect: "non-scaling-stroke" as const };
  const box = "pointer-events-none absolute inset-x-0 bottom-5 h-full w-full overflow-visible";
  return (
    <>
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className={box}>
        <path {...line} stroke={MAP.pathEdge} strokeWidth="22" />
        <path {...line} stroke={MAP.path} strokeWidth="17" />
        <path {...line} stroke={MAP.pathDash} strokeWidth="2.500" strokeDasharray="7 8" strokeLinecap="round" />
      </svg>
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className={cn(box, "transition-[clip-path] duration-[1400ms] ease-in-out")}
        style={{ clipPath: lit ? "inset(-30px)" : "inset(calc(100% + 30px) -30px -30px)" }}
      >
        <path {...line} stroke={color} strokeWidth="4" strokeDasharray="7 8" strokeLinecap="round" />
      </svg>
    </>
  );
}

/** A stop on the trail, round and flat: a tick once cleared, a padlock while shut, a flag at the top. */
function StopDot({ state, icon, color, summit, number }: { state: "done" | "here" | "open" | "locked"; icon: LucideIcon; color: string; summit?: boolean; number?: number }) {
  const Icon = state === "done" ? Check : state === "locked" ? Lock : summit ? Flag : icon;
  const fill = state === "done" ? MAP.done : state === "here" ? MAP.here : state === "open" ? "#fff" : "#e3e8ee";
  const ink = state === "open" ? color : state === "locked" ? "#8592a0" : "#fff";
  return (
    <span className="relative grid size-[52px] place-items-center">
      {state === "here" ? <span aria-hidden className="absolute inset-[-7px] animate-pulse rounded-full motion-reduce:animate-none" style={{ background: `${MAP.here}40` }} /> : null}
      <span
        className="relative grid size-full place-items-center rounded-full border-4 border-white shadow-[0_3px_8px_rgb(16_24_40/.18)]"
        style={{ background: fill, color: ink, boxShadow: state === "open" ? `inset 0 0 0 2px ${color}, 0 3px 8px rgb(16 24 40 / .18)` : undefined }}
      >
        <Icon size={state === "done" ? 22 : 19} strokeWidth={state === "done" ? 3.4 : 2.4} fill={Icon === Play ? "currentColor" : "none"} className={Icon === Play ? "translate-x-px" : undefined} />
      </span>
      {/* a chapter's number, on a tab at its top, so a big stop reads as a chapter */}
      {number ? (
        <span
          aria-hidden
          className="absolute -right-4 -top-3 grid h-7 place-items-center whitespace-nowrap rounded-full border-2 border-white px-2 text-[13px] font-bold leading-none tabular-nums text-white shadow-[0_2px_5px_rgb(16_24_40/.2)]"
          style={{ background: state === "locked" ? "#8592a0" : color }}
        >
          Ch.{number}
        </span>
      ) : null}
    </span>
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
  nodes,
}: {
  scroller: React.RefObject<HTMLDivElement | null>;
  list: React.RefObject<HTMLOListElement | null>;
  walker: React.RefObject<HTMLLIElement | null>;
  to: number;
  count: number;
  /** the stops and the dots, in order along the path */
  nodes: number[];
}) {
  const at = useRef<number | null>(null);
  const places = useRef(nodes);
  places.current = nodes;
  const placeAt = useRef<((t: number) => number) | null>(null);
  const moving = useRef(false);
  const [walking, setWalking] = useState(false);

  useLayoutEffect(() => {
    const el = scroller.current;
    const ol = list.current;
    const me = walker.current;
    if (!el || !ol || !me || !count) return;

    /** puts Moby at a point of the path, 2.5 being halfway from the third stop to the fourth; returns its height */
    const put = (t: number, hop = 0) => {
      if (!ol.children.length) return 0;
      const i = Math.max(0, Math.min(count - 1, Math.floor(t)));
      const k = t - i;
      const row = ol.children[i] as HTMLElement;
      const [a, b] = i % 2 ? [RIGHT, LEFT] : [LEFT, RIGHT];
      const x = curve(a, a, b, b, k);
      const foot = row.offsetTop + row.offsetHeight - FOOT - row.offsetHeight * (1 - curve(101, 40, 62, -1, k) / 100);
      // beside the thing on a stop, on the side of the words; on the way between
      // stops (at a small dot of content) lower, just beside the dot
      const onStop = Math.max(0, 1 - k / 0.2);
      const aside = onStop * ((50 - x) / (50 - LEFT)) * 36 + (1 - onStop) * 24;
      const lift = 30 + onStop * 36 + hop;
      me.style.transform = `translate(${(row.offsetLeft + (row.offsetWidth * x) / 100 + aside).toFixed(1)}px, ${(foot - lift).toFixed(1)}px)`;
      me.style.opacity = "1";
      return foot - 36;
    };
    placeAt.current = put;
    const middle = (y: number) => Math.max(0, Math.min(el.scrollHeight - el.clientHeight, y - el.clientHeight / 2));

    const goal = to < 0 ? (at.current ?? 0) : to;
    if (at.current === null || reducedMotion()) {
      at.current = goal;
      el.scrollTop = middle(put(goal));
    } else if (goal !== at.current) {
      const from = at.current;
      // inside one chapter (its stop and its dots) Moby hops, one short jump to
      // each dot on the way (owner, 2026-12-19); further it walks the path
      const inside = Math.floor(from + 1e-6) === Math.floor(goal + 1e-6);
      const lo = Math.min(from, goal);
      const hi = Math.max(from, goal);
      const between = places.current.filter((n) => n > lo + 1e-4 && n < hi - 1e-4);
      const hops = inside ? [...(goal > from ? between : between.reverse()), goal] : [];
      const HOP_MS = 420;
      const ms = inside ? hops.length * HOP_MS : Math.min(3200, 850 + Math.abs(goal - from) * 520);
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
        let t: number;
        let hop = 0;
        if (inside) {
          // which jump, and how far through it
          const n = Math.min(hops.length - 1, Math.floor(k * hops.length));
          const j = k >= 1 ? 1 : k * hops.length - n;
          const a = n ? hops[n - 1]! : from;
          const b = hops[n]!;
          const e = 1 - (1 - j) ** 2;
          t = a + (b - a) * e;
          hop = Math.sin(Math.PI * j) * 16;
        } else {
          const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
          t = from + (goal - from) * e;
        }
        at.current = t;
        const y = put(t, hop);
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
      // where it stands, a stop or a dot between two, laid out again
      placeAt.current?.(i);
    });
    watch.observe(ol);
    return () => watch.disconnect();
  }, [list, walker]);

  return walking;
}

/** The ground behind the trail: a light green map with its contour lines and a few trees. It does not scroll. */
function PanelMap({ land }: { land: Biome["id"] }) {
  const MAP = mapOf(land);
  const tree = (x: number, y: number, s = 1) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-2" y="-3" width="4" height="9" rx="1.500" fill={MAP.trunk} />
      <circle cy="-14" r="12" fill={MAP.tree} opacity=".55" />
    </g>
  );
  return (
    <svg aria-hidden viewBox="0 0 380 640" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 size-full">
      <rect width="380" height="640" fill={MAP.ground} />
      <g fill="none" stroke={MAP.contour} strokeWidth="2">
        <path d="M-20 120 C80 90 140 150 240 118 S380 90 420 110" />
        <path d="M-20 300 C60 270 160 330 250 296 S360 270 420 292" />
        <path d="M-20 480 C90 450 170 510 260 478 S370 452 420 470" />
        <ellipse cx="320" cy="210" rx="44" ry="22" />
        <ellipse cx="60" cy="400" rx="40" ry="20" />
      </g>
      <g opacity=".9">
        {tree(190, 60)}
        {tree(204, 70, 0.7)}
        {tree(176, 250, 0.8)}
        {tree(196, 420)}
        {tree(184, 590, 0.8)}
        {tree(200, 600, 0.6)}
      </g>
    </svg>
  );
}

/** The top of the way: the next course, the summit of the competency, or the end. */
function Gate({
  quest: q,
  biome,
  right,
  passed,
  name,
  onConquest,
}: {
  quest: Quest | null;
  biome: Biome;
  right: boolean;
  passed: boolean;
  name: string | null;
  onConquest: () => void;
}) {
  const { tt, lang } = useT();
  const box = cn("flex items-center gap-3 rounded-2xl border bg-white p-3 text-left shadow-[0_4px_14px_rgb(16_24_40/.1)]", right && "flex-row-reverse");
  const won = q?.state === "cleared";
  const peak = (up: boolean) => (
    <span className="grid size-14 shrink-0 place-items-center rounded-full" style={{ background: up ? `${biome.main}1a` : "#eef1f4" }}>
      <Summit reached={up} color={biome.main} className="w-10" />
    </span>
  );

  if (q?.next) {
    const inside = (
      <>
        <span className="grid size-14 shrink-0 place-items-center rounded-full text-white" style={{ background: passed ? biome.main : "#c3ccd5" }}>
          {passed ? <ArrowRight size={24} /> : <Lock size={20} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">{tt("Next course", "คอร์สถัดไป")}</span>
          <span className="line-clamp-2 text-sm font-bold leading-snug">{pick(lang, q.next.titleEn, q.next.titleTh)}</span>
          <span className="mt-1 flex items-center gap-1 text-xs font-medium" style={passed ? { color: biome.main } : undefined}>
            {passed ? (
              <>
                {tt("Go on", "ไปต่อ")} <ArrowRight size={13} />
              </>
            ) : (
              <span className="text-muted">{tt("Opens after the post-test", "เปิดเมื่อผ่านแบบทดสอบหลังเรียน")}</span>
            )}
          </span>
        </span>
      </>
    );
    return passed ? (
      <Link href={`/lms/${q.next.slug}`} data-travel={biome.id} className={cn(box, "transition-transform hover:-translate-y-0.5")} style={{ borderColor: biome.main }}>
        {inside}
      </Link>
    ) : (
      <div className={cn(box, "border-line")}>{inside}</div>
    );
  }

  if (q) {
    const left = q.total - q.done;
    return (
      <button
        type="button"
        onClick={won ? onConquest : undefined}
        disabled={!won}
        className={cn(box, "w-full disabled:cursor-default", !won && "border-line")}
        style={won ? { borderColor: biome.main } : undefined}
      >
        {peak(won)}
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">{name}</span>
          <span className="block text-sm font-bold leading-snug">{won ? tt("Summit reached", "ถึงยอดแล้ว") : tt("The summit", "ยอดเขา")}</span>
          <span className="mt-1 flex items-center gap-1 text-xs font-medium" style={won ? { color: biome.main } : undefined}>
            {won ? (
              <>
                {tt("See what is next", "ดูว่าไปไหนต่อ")} <ArrowRight size={13} />
              </>
            ) : (
              <span className="text-muted">{tt(`${left} ${left === 1 ? "stop" : "stops"} to the top`, `อีก ${left} จุดถึงยอด`)}</span>
            )}
          </span>
        </span>
      </button>
    );
  }

  return (
    <div className={cn(box, passed ? "" : "border-line")} style={passed ? { borderColor: biome.main } : undefined}>
      {passed ? peak(true) : (
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-[#eef1f4] text-muted">
          <ClipboardList size={24} />
        </span>
      )}
      <span className="text-sm font-bold leading-snug">{passed ? tt("Course cleared", "เคลียร์คอร์สนี้แล้ว") : tt("Pass the post-test to clear this course", "ผ่านแบบทดสอบหลังเรียนเพื่อเคลียร์คอร์สนี้")}</span>
    </div>
  );
}
