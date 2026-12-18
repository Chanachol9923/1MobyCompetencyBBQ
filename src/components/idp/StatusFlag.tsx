import { Check, Clock, Hourglass, Lock, Footprints, Trophy, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { Emblem, type Biome } from "./biomes";

export type FlagKind = "cleared" | "held" | "battle" | "ready" | "late" | "fog" | "sealed";

/** In the order the key under the map lists them. */
export const FLAG_KINDS: FlagKind[] = ["cleared", "held", "battle", "ready", "late", "fog", "sealed"];

/** Colour and sign together, so nobody has to tell them apart by colour alone. */
/** Colour and sign together, so nobody has to tell them apart by colour alone.
 *  The colours are the Learning overview's (owner, 2026-12-18): green done,
 *  amber in progress, red not started; overdue a deeper red with a clock. */
const FLAG: Record<FlagKind, { cloth: string | null; fold: string; ink: string; icon: LucideIcon | null; en: string; th: string }> = {
  cleared: { cloth: "#12a150", fold: "#0b7a3a", ink: "#fff", icon: Trophy, en: "Completed", th: "เรียนครบแล้ว" },
  held: { cloth: "#12a150", fold: "#0b7a3a", ink: "#fff", icon: Check, en: "No skill gap", th: "ไม่มีช่องว่างทักษะ" },
  battle: { cloth: "#f5a524", fold: "#c98200", ink: "#3d2800", icon: Footprints, en: "In progress", th: "กำลังเรียน" },
  ready: { cloth: "#e5484d", fold: "#b4262b", ink: "#fff", icon: null, en: "Not started", th: "ยังไม่เริ่ม" },
  late: { cloth: "#ae1d16", fold: "#7d120d", ink: "#fff", icon: Clock, en: "Overdue", th: "เลยกำหนด" },
  fog: { cloth: "#8a93a3", fold: "#687182", ink: "#fff", icon: Hourglass, en: "Waiting for assessment", th: "รอหัวหน้าประเมิน" },
  sealed: { cloth: "#4a4f5c", fold: "#31353f", ink: "#fff", icon: Lock, en: "No course assigned", th: "ยังไม่มีคอร์สที่มอบหมาย" },
};
export const flagLabel = (kind: FlagKind) => [FLAG[kind].en, FLAG[kind].th] as const;

export const flagOf = (k: Keep, late: boolean): FlagKind => (late && k.state !== "cleared" ? "late" : k.state);

/** A flag on its pole, the foot of the pole at 0,0. For inside another drawing. */
export function FlagShape({ kind, biome }: { kind: FlagKind; biome: Biome }) {
  const f = FLAG[kind];
  const cloth = f.cloth ?? biome.main;
  const Icon = f.icon;
  return (
    <g>
      <path d="M0 2 V-62" stroke="#6b4d2a" strokeWidth="4.500" strokeLinecap="round" />
      <circle cx="0" cy="-64" r="4" fill="#ffd75e" />
      <g className="keep-flag">
        <path d="M2 -60 C16 -67 28 -53 50 -60 L43 -44 L50 -27 C28 -20 16 -34 2 -27 Z" fill={cloth} />
        <path d="M2 -60 C6 -62 9 -62.500 12 -62 V-29 C9 -29.500 6 -29 2 -27 Z" fill={f.fold} />
        <svg x="15" y="-55" width="23" height="23" viewBox="0 0 24 24" overflow="visible">
          {Icon ? <Icon width={24} height={24} color={f.ink} strokeWidth={3} /> : <g color={f.ink}><Emblem id={biome.id} size={24} /></g>}
        </svg>
      </g>
    </g>
  );
}

/** The flag by itself, for the key and the list. */
export function StatusFlag({ kind, biome, className }: { kind: FlagKind; biome: Biome; className?: string }) {
  return (
    <svg viewBox="-6 -70 60 76" aria-hidden className={cn("block", className)}>
      <FlagShape kind={kind} biome={biome} />
    </svg>
  );
}
