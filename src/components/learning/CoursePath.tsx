"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clapperboard, ClipboardList, FileText, Lock, Trophy } from "lucide-react";
import type { Biome } from "@/components/idp/biomes";
import { HallDefs, STUFF, Window, type Stuff } from "@/components/idp/hall-parts";
import { GuardianArt } from "@/components/idp/KeepArt";
import { NodeArt } from "@/components/idp/NodeArt";
import { useT } from "@/lib/i18n";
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

  // the stop that is open stays in the middle of the panel
  const first = useRef(true);
  useEffect(() => {
    const el = scroller.current;
    const row = el?.querySelector<HTMLElement>(`[data-at="${CSS.escape(at)}"]`);
    if (!el || !row) return;
    const gap = row.getBoundingClientRect().top - el.getBoundingClientRect().top;
    el.scrollTo({ top: el.scrollTop + gap - el.clientHeight / 2 + row.offsetHeight / 2, behavior: first.current ? "instant" : "smooth" });
    first.current = false;
  }, [at]);

  type Row = { key: string; lit: boolean; node: (side: "left" | "right") => ReactNode };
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
          <ol className="flex flex-col-reverse px-3 pb-2">
            {rows.map((r, i) => (
              <li key={r.key} data-at={r.key} className="relative" style={{ height: ROW }}>
                <Way m={m} from={i % 2 ? RIGHT : LEFT} to={i + 1 === rows.length ? gate : i % 2 ? LEFT : RIGHT} lit={r.lit} />
                {r.node(i % 2 ? "right" : "left")}
              </li>
            ))}
            <li className="relative pb-4 pt-5">
              <Gate quest={quest} biome={biome} m={m} right={gate === RIGHT} passed={passed} name={name} onConquest={onConquest} />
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
  return (
    <button
      type="button"
      aria-current={active}
      aria-disabled={locked || undefined}
      onClick={onPress}
      className={cn(
        "group absolute inset-0 flex items-center gap-1 rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-white",
        side === "right" && "flex-row-reverse",
        locked && "cursor-default",
      )}
    >
      <span className="relative grid w-[34%] shrink-0 place-items-center self-stretch">
        {/* the round of stone it stands on */}
        <span
          aria-hidden
          className="absolute bottom-1.5 h-8 w-[104px] rounded-[50%] border-[5px]"
          style={{ background: locked ? m.pierShade : m.pierLight, borderColor: done ? "#ffd45c" : active ? "#fff" : m.pierShade, boxShadow: active ? `0 0 26px 6px ${biome.bright}` : "0 4px 8px rgb(0 0 0 / .4)" }}
        />
        <span className={cn("relative mb-1.5 transition-transform duration-200", !locked && "group-hover:-translate-y-1 group-hover:scale-105")}>{art}</span>
        {active ? <Moby land={biome.id} className={cn("absolute top-0 w-[42px]", side === "left" ? "-right-1" : "-left-1")} /> : null}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 rounded-xl px-3 py-2 transition-colors",
          active ? "bg-white text-ink shadow-[0_6px_18px_rgb(0_0_0/.35)]" : locked ? "bg-black/45 text-white/80" : "bg-black/60 text-white group-hover:bg-black/75",
        )}
      >
        <span className="line-clamp-2 text-sm font-bold leading-snug">{title}</span>
        <span className={cn("mt-0.5 block truncate text-xs", active ? "text-muted" : "text-white/80")}>{note}</span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
              call || standing === "clear" ? "bg-[#ffd45c] text-[#4a2c00]" : standing === "here" ? "text-white" : standing === "locked" ? "bg-white/15" : "bg-white text-ink",
            )}
            style={standing === "here" ? { background: biome.main } : undefined}
          >
            {standing === "clear" ? <Check size={11} strokeWidth={4} /> : standing === "locked" && !call ? <Lock size={10} strokeWidth={3} /> : null}
            {call ?? says}
          </span>
          {active && done ? <span className="text-[11px] font-medium text-muted">{tt("Open now", "เปิดอยู่")}</span> : null}
          {review ? <Review /> : null}
        </span>
      </span>
    </button>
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

/** The path from one stop up to the next. */
function Way({ m, from, to, lit }: { m: Stuff; from: number; to: number; lit: boolean }) {
  const d = `M${from} 101 C${from} 40 ${to} 62 ${to} -1`;
  const line = { d, fill: "none", vectorEffect: "non-scaling-stroke" as const };
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-5 h-full w-full overflow-visible">
      <path {...line} stroke="#000" opacity=".35" strokeWidth="42" />
      <path {...line} stroke={lit ? "#ffd45c" : m.pierShade} strokeWidth="35" />
      <path {...line} stroke={lit ? m.run : m.pier} strokeWidth="27" />
      <path {...line} stroke={lit ? "#fff" : m.pierLight} strokeWidth="4" strokeDasharray="9 11" opacity=".75" />
    </svg>
  );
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
