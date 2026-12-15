"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Award, BookOpenCheck, Flame, Trophy, User } from "lucide-react";
import { BadgeMedal } from "@/components/profile/BadgeMedal";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { cn, formatNumber } from "@/lib/utils";
import { useCountUp } from "./useCountUp";
import { CycleTimer } from "./CycleTimer";
import type { LeaderRow, RankingCycle } from "./types";

/** the rankings the podium takes turns showing */
type PodiumMetric = "points" | "streak" | "courses" | "certs";
const PODIUM_METRICS: {
  key: PodiumMetric;
  icon: typeof Trophy;
  en: string;
  th: string;
  unitEn: string;
  unitTh: string;
}[] = [
  { key: "points", icon: Trophy, en: "Points", th: "คะแนนสะสม", unitEn: "pts", unitTh: "คะแนน" },
  { key: "streak", icon: Flame, en: "Learning streak", th: "ไฟการเรียนต่อเนื่อง", unitEn: "days", unitTh: "วัน" },
  { key: "courses", icon: BookOpenCheck, en: "Courses finished", th: "หลักสูตรที่เรียนจบ", unitEn: "courses", unitTh: "หลักสูตร" },
  { key: "certs", icon: Award, en: "Certificates", th: "ใบรับรอง", unitEn: "certs", unitTh: "ใบ" },
];
/** long enough to read all three and rest before the next ranking */
const PODIUM_MS = 9000;

/**
 * Top three by points, then by streak, courses and certificates, taking turns
 * under one big title that names the ranking. The three pedestals never move:
 * only who stands on them changes, the old one lifting off as the new one
 * steps up. Someone who keeps their place just sees their number change.
 * Pointing at it pauses the timer where it is; a bar below the title picks one.
 * A ranking nobody has scored in yet is skipped. Everything but the streak
 * counts the current assessment cycle only, and the timer says when it ends.
 */
export function RotatingPodium({ board, cycle }: { board: LeaderRow[]; cycle: RankingCycle | null }) {
  const { tt } = useT();
  const ranked = PODIUM_METRICS.map((m) => ({
    ...m,
    top: board
      .filter((r) => r[m.key] > 0)
      .sort((x, y) => y[m.key] - x[m.key] || y.points - x.points)
      .slice(0, 3),
  }));
  const scored = ranked.filter((m) => m.top.length > 0);
  // a new cycle starts with three empty places
  const tops = scored.length ? scored : ranked.slice(0, 1);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  // decided after mount: without motion there is no timer, only the bars
  const [auto, setAuto] = useState(false);
  useEffect(() => setAuto(!reducedMotion()), []);
  const count = tops.length;
  const at = index % count;
  const current = tops[at];

  return (
    <section className="relative mb-10" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
      {cycle ? <CycleTimer cycle={cycle} className="mb-2 justify-end xl:absolute xl:right-0 xl:top-0 xl:mb-0" /> : null}
      {/* one line at every width, so the podium below never moves */}
      <h2 className="overflow-hidden text-center text-[clamp(1.75rem,8vw,3.75rem)] font-black leading-[1.45] tracking-tight text-ink">
        <Swap swapKey={current.key} kind="title">
          <span className="whitespace-nowrap">{tt(current.en, current.th)}</span>
        </Swap>
      </h2>
      {count > 1 ? (
        <div role="tablist" aria-label={tt("Ranking", "จัดอันดับตาม")} className="mb-5 flex justify-center">
          {tops.map((m, i) => {
            const active = i === at;
            return (
              <button
                key={m.key}
                role="tab"
                type="button"
                aria-selected={active}
                aria-label={tt(m.en, m.th)}
                title={tt(m.en, m.th)}
                onClick={() => setIndex(i)}
                className="group grid h-8 place-items-center px-1 max-lg:h-11"
              >
                <span
                  className={cn(
                    "relative block h-1.5 overflow-hidden rounded-full transition-[width,background-color] duration-1000 ease-[cubic-bezier(.2,.8,.2,1)]",
                    active ? "w-10 bg-amber/30" : "w-4 bg-line-2/60 group-hover:bg-line-2",
                  )}
                >
                  {active ? (
                    // the bar filling up is the timer itself, so pausing one pauses both
                    <span
                      key={index}
                      aria-hidden
                      className="absolute inset-0 origin-left bg-amber"
                      onAnimationEnd={() => setIndex((at + 1) % count)}
                      style={
                        auto
                          ? {
                              animation: `podium-timer ${PODIUM_MS}ms linear both`,
                              animationPlayState: held ? "paused" : "running",
                            }
                          : undefined
                      }
                    />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        // the same room the bars take, so the podium stays where it is
        <div className="mb-5 h-8 max-lg:h-11" />
      )}
      <div className="flex items-end justify-center gap-3 sm:gap-6">
        {([2, 1, 3] as const).map((rank) => (
          <Pedestal
            key={rank}
            rank={rank}
            entry={current.top[rank - 1] ?? null}
            metric={current.key}
            icon={current.icon}
            youLabel={tt("You", "คุณ")}
            unit={tt(current.unitEn, current.unitTh)}
          />
        ))}
      </div>
    </section>
  );
}

/**
 * Cross-fades its content when `swapKey` changes: the old copy leaves on top of
 * the new one arriving, so the space they share never changes size.
 */
function Swap({
  swapKey,
  kind,
  delay = 0,
  children,
}: {
  swapKey: string;
  kind: "title" | "person";
  delay?: number;
  children: ReactNode;
}) {
  const [shown, setShown] = useState<{
    key: string;
    node: ReactNode;
    old: { key: string; node: ReactNode } | null;
    moved: boolean;
  }>({ key: swapKey, node: children, old: null, moved: false });
  if (shown.key !== swapKey) {
    setShown({ key: swapKey, node: children, old: { key: shown.key, node: shown.node }, moved: true });
  }
  useEffect(() => {
    const id = window.setTimeout(() => setShown((s) => (s.old ? { ...s, old: null } : s)), 800 + delay);
    return () => window.clearTimeout(id);
  }, [swapKey, delay]);
  const style = { animationDelay: `${delay}ms` };
  return (
    <span className="relative block w-full">
      {shown.old ? (
        <span
          key={`old-${shown.old.key}`}
          aria-hidden
          className={cn(
            "absolute inset-0 block",
            kind === "title" ? "animate-podium-title-out" : "animate-podium-person-out",
          )}
          style={style}
        >
          {shown.old.node}
        </span>
      ) : null}
      <span
        key={swapKey}
        className={cn("block", shown.moved && (kind === "title" ? "animate-podium-title" : "animate-podium-person"))}
        // steps in as the old copy is leaving, so the two are never both readable
        style={{ animationDelay: `${delay + 380}ms` }}
      >
        {children}
      </span>
    </span>
  );
}

const STYLES = {
  1: {
    card: "bg-gradient-to-b from-[#fbc25b] to-[#faa21b] h-[190px] sm:h-[210px] shadow-[0_0_40px_rgba(250,162,27,.45)]",
    badge: "bg-white text-amber border-amber",
    chip: "bg-[#e08d0c] text-white",
  },
  2: {
    card: "bg-gradient-to-b from-[#d9dcdf] to-[#b9bec4] h-[150px] sm:h-[170px]",
    badge: "bg-white text-muted border-line-2",
    chip: "bg-[#868c93] text-white",
  },
  3: {
    card: "bg-gradient-to-b from-[#d6a071] to-[#b8763f] h-[150px] sm:h-[170px]",
    badge: "bg-white text-[#b8763f] border-[#b8763f]",
    chip: "bg-[#a0642f] text-white",
  },
} as const;

function Pedestal({
  rank,
  entry,
  metric,
  icon: Icon,
  youLabel,
  unit,
}: {
  rank: 1 | 2 | 3;
  entry: LeaderRow | null;
  metric: PodiumMetric;
  icon: typeof Trophy;
  youLabel: string;
  unit: string;
}) {
  const styles = STYLES[rank];
  // third, second, then first: the winner is the last to arrive
  const delay = rank === 1 ? 320 : rank === 2 ? 160 : 0;

  return (
    <div
      className="animate-podium-rise flex w-[110px] flex-col items-center sm:w-[150px]"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span
        className={cn(
          "z-10 mb-[-16px] grid size-8 place-items-center rounded-full border-2 text-sm font-bold sm:size-10 sm:text-lg",
          styles.badge,
        )}
      >
        {rank}
      </span>
      <div
        className={cn(
          "relative flex w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl px-3 pb-3 pt-6",
          styles.card,
        )}
      >
        {rank === 1 ? <span key={metric} aria-hidden className="animate-podium-sheen" /> : null}
        <Swap swapKey={entry?.employeeId ?? "nobody"} kind="person" delay={delay}>
          <span className={cn("flex flex-col items-center gap-2", !entry && "opacity-50")}>
            <span className="relative grid size-12 place-items-center rounded-full bg-white/25 sm:size-16">
              <User size={30} className="text-white" fill="currentColor" />
              {entry?.badge ? (
                <BadgeMedal badge={entry.badge} size={26} className="absolute -bottom-1 -right-1.5" />
              ) : null}
            </span>
            <span className="w-full truncate text-center text-[11px] font-bold text-white sm:text-sm">
              {entry ? `${entry.name}${entry.isViewer ? ` (${youLabel})` : ""}` : "–"}
            </span>
          </span>
        </Swap>
        <Swap swapKey={`${metric}-${entry ? entry[metric] : "none"}`} kind="person" delay={delay + 90}>
          <span className="flex justify-center">
            <span
              className={cn(
                "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-medium sm:px-2 sm:text-xs",
                styles.chip,
                !entry && "opacity-0",
              )}
            >
              <Icon size={11} /> <Counting to={entry ? entry[metric] : 0} /> {unit}
            </span>
          </span>
        </Swap>
      </div>
    </div>
  );
}

/** A number counting up inside the room its final value takes. */
function Counting({ to }: { to: number }) {
  const n = useCountUp(to, 2000);
  return (
    <span className="relative tabular-nums">
      <span className="invisible">{formatNumber(to)}</span>
      <span aria-hidden className="absolute inset-0 text-right">
        {formatNumber(n)}
      </span>
      <span className="sr-only">{formatNumber(to)}</span>
    </span>
  );
}
