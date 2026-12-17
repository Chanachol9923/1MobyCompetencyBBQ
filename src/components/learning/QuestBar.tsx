"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import { Emblem, type Biome } from "@/components/idp/biomes";
import { GuardianArt } from "@/components/idp/KeepArt";
import { BackLink } from "@/components/ui/BackLink";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Quest } from "@/server/plan-world";
import { pick } from "./model";

/**
 * The line over a lesson: the way back, which course this is, and the fight it
 * is part of. `hits` are stops finished on this visit that the server's count
 * does not have yet, so the guardian feels each one at once; `struck` is how
 * many there were on this visit.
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
  const left = q ? Math.max(0, q.total - q.done - hits) : 0;
  if (quiet) {
    return (
      <div className="animate-board-in flex min-h-10 min-w-0 items-center gap-3">
        <BackLink land={biome.id} href={q ? `/idp/${q.key}` : "/lms"} className="shrink-0" />
        <span aria-hidden className="h-4 w-px shrink-0 bg-ink/20" />
        <p className="truncate text-sm font-medium text-muted">{title}</p>
      </div>
    );
  }
  return (
    <div
      className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-2.5 text-white"
      style={{ background: `linear-gradient(120deg, ${biome.main}, ${biome.edge} 60%, ${biome.deep})` }}
    >
      <BackLink land={biome.id} href={q ? `/idp/${q.key}` : "/lms"} className="shrink-0 !text-white hover:!text-white/80" />
      <span aria-hidden className="h-5 w-px shrink-0 bg-white/35" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-sm font-bold">{title}</p>
        <p className="flex items-center gap-1.5 text-xs text-white/85">
          <Emblem id={biome.id} size={13} className="shrink-0" />
          <span className="truncate">
            {pick(lang, biome.nameEn, biome.nameTh)}
            {q ? (
              <>
                {" · "}
                <Link href={`/idp/${q.key}`} data-travel={biome.id} className="underline-offset-2 hover:underline">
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
          <span key={struck} className={cn("relative block w-11", struck > 0 && left > 0 && "animate-guardian-hit")}>
            <GuardianArt id={biome.id} asleep={left === 0} className="w-full" />
            {struck > 0 ? (
              <b aria-hidden className="animate-hit-points absolute -top-2 left-1/2 text-lg text-[#ffe14d] [text-shadow:0_2px_0_rgb(0_0_0/.5)]">
                -1
              </b>
            ) : null}
          </span>
          <div className="w-[200px] max-sm:flex-1">
            <p className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate">{pick(lang, biome.guardianEn, biome.guardianTh)}</span>
              <b className="flex shrink-0 items-center gap-1 tabular-nums">
                <Heart size={11} fill={left ? "#ff7a70" : "none"} color={left ? "#ff7a70" : "#fff"} /> {left}/{q.total}
              </b>
            </p>
            <div
              role="meter"
              aria-label={tt("Guardian's strength", "พลังของผู้พิทักษ์")}
              aria-valuemin={0}
              aria-valuemax={q.total}
              aria-valuenow={left}
              className="mt-1 h-2.5 overflow-hidden rounded-full bg-black/35"
            >
              <i
                className="block h-full rounded-full bg-gradient-to-b from-[#ff7a70] to-[#d92f38] transition-[width] duration-700"
                style={{ width: `${(left / Math.max(1, q.total)) * 100}%` }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
