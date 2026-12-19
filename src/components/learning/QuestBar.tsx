"use client";

import Link from "next/link";
import type { Biome } from "@/components/idp/biomes";
import { BackLink } from "@/components/ui/BackLink";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Quest } from "@/server/plan-world";
import { pick } from "./model";
import { MAP, TrailIcon } from "./trail";

/**
 * The line over a lesson: the way back, which course this is, and how far up
 * the walk it belongs to the person is. `hits` are stops finished on this visit
 * that the server's count does not have yet, so the bar moves at once; `struck`
 * is how many there were on this visit.
 */
export function QuestBar({
  biome,
  quest: q,
  title,
  hits,
  struck,
  quiet,
}: {
  biome: Biome;
  quest: Quest | null;
  title: string;
  hits: number;
  struck: number;
  /** only the way back and the name, while something is being written */
  quiet?: boolean;
}) {
  const { tt, lang } = useT();
  // the way up counts courses: each is one stop on the trail (owner, 2026-12-19)
  void hits;
  const left = q ? Math.max(0, q.courses - q.coursesDone) : 0;
  if (quiet) {
    return (
      <div className="animate-board-in flex min-h-10 min-w-0 items-center gap-3">
        <BackLink land={biome.id} href={q ? `/idp/${q.key}` : "/lms"} className="shrink-0" />
        <span aria-hidden className="h-4 w-px shrink-0 bg-ink/20" />
        <p className="truncate text-sm font-medium text-muted">{title}</p>
      </div>
    );
  }
  const done = q ? q.courses - left : 0;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line bg-white px-4 py-2.5 shadow-[0_2px_10px_rgb(16_24_40/.06)]">
      <BackLink land={biome.id} href={q ? `/idp/${q.key}` : "/lms"} className="shrink-0" />
      <span aria-hidden className="h-5 w-px shrink-0 bg-line" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-sm font-bold text-ink">{title}</p>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <span className="grid size-4 shrink-0 place-items-center rounded-full text-white" style={{ background: biome.main }}>
            <TrailIcon id={biome.id} size={10} />
          </span>
          <span className="truncate">
            {pick(lang, biome.nameEn, biome.nameTh)}
            {q ? (
              <>
                {" · "}
                <Link href={`/idp/${q.key}`} data-travel={biome.id} className="font-medium text-ink underline-offset-2 hover:underline">
                  {pick(lang, q.nameEn, q.nameTh)}
                </Link>
                {q.courses > 1 ? ` · ${tt(`course ${q.at + 1} of ${q.courses}`, `คอร์สที่ ${q.at + 1} จาก ${q.courses}`)}` : ""}
              </>
            ) : null}
          </span>
        </p>
      </div>
      {q ? (
        <div className="flex shrink-0 items-center gap-2.5 max-sm:w-full">
          <span key={struck} className={cn("relative block w-9", struck > 0 && "animate-pop")}>
            <Summit reached={left === 0} color={biome.main} />
          </span>
          <div className="w-[200px] max-sm:flex-1">
            <p className="flex items-center justify-between gap-2 text-xs text-muted">
              <span className="truncate">{left ? tt(`${left} ${left === 1 ? "course" : "courses"} to the summit`, `อีก ${left} คอร์สถึงยอด`) : tt("Summit reached", "ถึงยอดแล้ว")}</span>
              <b className="shrink-0 tabular-nums text-ink">
                {done}/{q.courses}
              </b>
            </p>
            <div
              role="meter"
              aria-label={tt("Courses done on the way to the summit", "คอร์สที่เรียนจบแล้วบนทางขึ้นยอด")}
              aria-valuemin={0}
              aria-valuemax={q.courses}
              aria-valuenow={done}
              className="mt-1 h-2 overflow-hidden rounded-full bg-[#e6ebf1]"
            >
              <i className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${(done / Math.max(1, q.courses)) * 100}%`, background: biome.main }} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** A small mountain with a flag on its top; the flag is up once the summit is reached. */
export function Summit({ reached, color, className }: { reached: boolean; color: string; className?: string }) {
  return (
    <svg viewBox="0 0 40 34" aria-hidden className={cn("block w-full", className)}>
      <path d="M1 33 L15 12 L22 21 L27 15 L39 33 Z" fill="#cfdbe6" />
      <path d="M15 12 L19 18 L16.500 19 L14 17 L11.500 18 Z" fill="#fff" />
      <path d="M15 12 V2" stroke="#5b6b78" strokeWidth="1.600" strokeLinecap="round" />
      <path d="M15.500 2.500 L24 5 L15.500 7.500 Z" fill={reached ? MAP.flag : color} opacity={reached ? 1 : 0.35} />
    </svg>
  );
}
