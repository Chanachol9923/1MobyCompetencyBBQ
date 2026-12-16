import { Check, Lock, Play, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { JourneyStop } from "@/server/journeys";
import type { Biome } from "./biomes";
import type { Stuff } from "./hall-parts";

type State = JourneyStop["state"];
type Tone = { face: string; edge: string; pale: string };

const CX = 80;
const CY = 76;

/** What a stop or a chest stands on, made of what the room is made of. Its top is at y 0. */
function Plinth({ id, m, w, awake }: { id: Biome["id"]; m: Stuff; w: number; awake: boolean }) {
  const s = w / 2;
  if (id === "forest") {
    // a stump with its roots in the floor
    return (
      <g>
        <path d={`M${-s * 0.82} 6 C${-s * 0.84} 40 ${-s * 0.9} 54 ${-s * 1.35} 72 H${s * 1.35} C${s * 0.9} 54 ${s * 0.84} 40 ${s * 0.82} 6 Z`} fill="#6b4a28" />
        <path d={`M${s * 0.24} 10 C${s * 0.26} 44 ${s * 0.4} 60 ${s * 0.6} 72 H${s * 1.35} C${s * 0.9} 54 ${s * 0.84} 40 ${s * 0.82} 6 Z`} fill="#4b3219" />
        <path d={`M${-s * 0.5} 22 v26 M${-s * 0.2} 30 v30 M${s * 0.06} 20 v22`} stroke="#4b3219" strokeWidth="4" strokeLinecap="round" />
        <ellipse cy="6" rx={s * 0.84} ry="12" fill={awake ? "#dcb981" : "#a98d63"} />
        <ellipse cy="6" rx={s * 0.5} ry="7" fill="none" stroke="#8d6a3c" strokeWidth="3" />
        <path d={`M${-s * 1.2} 70 q${s * 0.16} -16 ${s * 0.36} -4 q${s * 0.14} -10 ${s * 0.3} 4 Z M${s * 0.5} 71 q${s * 0.16} -14 ${s * 0.34} -3 q${s * 0.12} -10 ${s * 0.3} 3 Z`} fill="#3fa75c" />
      </g>
    );
  }
  if (id === "forge") {
    // an iron block, with the fire showing through when it is awake
    return (
      <g>
        <path d={`M${-s} 4 H${s} L${s * 0.78} 30 V50 L${s * 1.2} 72 H${-s * 1.2} L${-s * 0.78} 50 V30 Z`} fill="#6d5a56" />
        <path d={`M${s * 0.3} 4 H${s} L${s * 0.78} 30 V50 L${s * 1.2} 72 H${s * 0.5} L${s * 0.3} 50 Z`} fill="#4a3a38" />
        <rect x={-s} y="-2" width={s * 2} height="12" rx="3" fill="#a08a85" />
        <rect x={-s * 0.5} y="26" width={s} height="18" rx="5" fill={awake ? "#ff9a2e" : "#2a1b1a"} />
        <path d={`M${-s * 0.25} 26 v18 M0 26 v18 M${s * 0.25} 26 v18`} stroke="#4a3a38" strokeWidth="5" />
        {[-0.82, 0.82].map((k) => (
          <circle key={k} cx={s * k * 1.06} cy="62" r="3.500" fill="#c9b5af" />
        ))}
      </g>
    );
  }
  // a short marble column with snow on it
  return (
    <g>
      <path d={`M${-s * 0.68} 14 H${s * 0.68} V56 H${-s * 0.68} Z`} fill="#d9d9f6" />
      <path d={`M${s * 0.16} 14 H${s * 0.68} V56 H${s * 0.16} Z`} fill="#a3a2dc" />
      <path d={`M${-s * 0.4} 16 V56 M${-s * 0.12} 16 V56 M${s * 0.16} 16 V56 M${s * 0.42} 16 V56`} stroke="#8d8bd0" strokeWidth="3" />
      <rect x={-s} y="2" width={s * 2} height="13" rx="4" fill="#ececff" />
      <path d={`M${-s * 0.9} 56 H${s * 0.9} L${s * 1.12} 72 H${-s * 1.12} Z`} fill="#b9b8e8" />
      <path d={`M${-s} 4 C${-s * 0.7} -8 ${-s * 0.3} -2 0 -5 C${s * 0.4} -9 ${s * 0.8} -4 ${s} 4 V9 C${s * 0.7} 15 ${s * 0.5} 6 ${s * 0.2} 12 C${-s * 0.2} 17 ${-s * 0.5} 6 ${-s} 10 Z`} fill="#fff" />
      {awake ? <path d={`M${-s * 0.2} 24 L0 18 L${s * 0.2} 24 L0 50 Z`} fill="#8fd6ff" /> : null}
    </g>
  );
}

/** The rim around a stop's sign: leaves, a cog, or a cut crystal. */
function Rim({ id, tone, locked, near }: { id: Biome["id"]; tone: Tone; locked: boolean; near: boolean }) {
  const halo = near ? "#fff" : null;
  if (id === "forest") {
    return (
      <g>
        {Array.from({ length: 14 }, (_, i) => (
          <path
            key={i}
            d="M0 0 C-13 -10 -11 -26 0 -35 C11 -26 13 -10 0 0 Z"
            transform={`rotate(${i * (360 / 14)}) translate(0 -40)`}
            fill={locked ? (i % 2 ? "#5f6a4c" : "#4f5a40") : i % 2 ? "#4fbf6b" : "#2c8f4b"}
            stroke={halo ?? "none"}
            strokeWidth="3"
          />
        ))}
        <circle r="54" fill={locked ? "#6d5c41" : "#a9763a"} />
        <circle r="54" fill="none" stroke={locked ? "#52452f" : "#7b5224"} strokeWidth="5" />
        {locked ? null : (
          <g fill="#ffd75e">
            <circle cx="-42" cy="-42" r="6" />
            <circle cx="45" cy="-38" r="5" />
            <circle cx="40" cy="44" r="6" />
          </g>
        )}
      </g>
    );
  }
  if (id === "forge") {
    return (
      <g>
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d="M-13 -50 L-9 -72 H9 L13 -50 Z"
            transform={`rotate(${i * 36 + 18})`}
            fill={locked ? "#5a4946" : "#b59a92"}
            stroke={halo ?? "none"}
            strokeWidth="3"
          />
        ))}
        <circle r="58" fill={locked ? "#5a4946" : "#b59a92"} stroke={halo ?? "none"} strokeWidth="3" />
        <circle r="50" fill={locked ? "#3d2f2d" : "#6f5650"} />
        {[45, 135, 225, 315].map((a) => (
          <circle key={a} r="4" cy="-53.500" transform={`rotate(${a})`} fill={locked ? "#3d2f2d" : "#ffe0a3"} />
        ))}
      </g>
    );
  }
  const hex = (r: number) => Array.from({ length: 6 }, (_, i) => `${(r * Math.sin((i * Math.PI) / 3)).toFixed(1)} ${(-r * Math.cos((i * Math.PI) / 3)).toFixed(1)}`).join(" L");
  const [a, b, c] = locked ? ["#7a78b0", "#5d5b98", "#8f8dc2"] : ["#a9dcff", "#5f9df0", "#e6f5ff"];
  return (
    <g>
      {/* shards behind it */}
      <path d="M-70 34 L-58 -14 L-40 10 L-44 46 Z M70 34 L58 -14 L40 10 L44 46 Z M-46 -70 L-22 -52 L-44 -32 Z M46 -70 L22 -52 L44 -32 Z" fill={b} />
      <path d={`M${hex(71)} Z`} fill={a} stroke={halo ?? "none"} strokeWidth="4" strokeLinejoin="round" />
      <path d="M0 -71 L61.500 -35.500 L46 -26 L0 -53 L-46 -26 L-61.500 -35.500 Z" fill={c} />
      <path d="M0 71 L61.500 35.500 L46 26 L0 53 L-46 26 L-61.500 35.500 Z" fill={b} />
      <path d={`M${hex(53)} Z`} fill={locked ? "#4b4888" : tone.edge} />
    </g>
  );
}

/**
 * A stop as a thing of its room: a wooden sign in leaves on a stump, a cog on
 * an iron block, a cut crystal on a marble column. Asleep in the colours of the
 * walls while it is locked, lit in its course's colour once it can be pressed.
 */
export function NodeArt({
  id,
  m,
  tone,
  state,
  icon,
  near,
  lit,
  className,
}: {
  id: Biome["id"];
  m: Stuff;
  tone: Tone;
  state: State;
  icon: LucideIcon;
  near: boolean;
  /** seconds to wait before it lights up, when it was finished just now */
  lit?: number;
  className?: string;
}) {
  const locked = state === "locked";
  const face = locked ? (id === "forest" ? "#8a7651" : id === "forge" ? "#51403d" : "#65629f") : state === "open" ? tone.pale : tone.face;
  const ink = locked ? "#ffffffb0" : state === "open" ? tone.face : "#fff";
  const Icon = state === "done" ? Check : locked ? Lock : icon;
  const size = locked ? 34 : 48;
  const sign =
    id === "peaks" ? (
      <path d="M0 -44 L38 -22 V22 L0 44 L-38 22 V-22 Z" fill={face} stroke={face} strokeWidth="6" strokeLinejoin="round" />
    ) : (
      <circle r="43" fill={face} />
    );
  return (
    <svg viewBox="0 0 160 226" aria-hidden className={cn("block overflow-visible", className)}>
      <ellipse cx={CX} cy="221" rx="70" ry="9" fill="#000" opacity=".42" />
      <g transform={`translate(${CX} 148)`}>
        <Plinth id={id} m={m} w={84} awake={!locked} />
      </g>
      {/* the sign itself, which lifts a little off its stand when it is next */}
      <g className={state === "current" ? "hall-float" : undefined}>
        <g transform={`translate(${CX} ${CY})`}>
          <g className={lit === undefined ? undefined : "animate-coin-lit"} style={lit === undefined ? undefined : { animationDelay: `${lit}s`, transformOrigin: "0 0" }}>
            <Rim id={id} tone={tone} locked={locked} near={near} />
            {sign}
            <path d="M-30 -18 C-22 -36 14 -42 28 -26 C10 -32 -14 -28 -30 -18 Z" fill="#fff" opacity={locked ? 0.14 : 0.4} />
            <Icon
              x={-size / 2 + (Icon === Play ? 3 : 0)}
              y={-size / 2}
              width={size}
              height={size}
              color={ink}
              strokeWidth={state === "done" ? 3.8 : 2.5}
              fill={Icon === Play ? ink : "none"}
            />
          </g>
        </g>
      </g>
    </svg>
  );
}

/** The stand under a chest, the same make as the stops'. */
export function ChestStand({ id, m, awake, className }: { id: Biome["id"]; m: Stuff; awake: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 220 84" aria-hidden className={cn("block overflow-visible", className)}>
      <ellipse cx="110" cy="76" rx="104" ry="9" fill="#000" opacity=".42" />
      <g transform="translate(110 6)">
        <Plinth id={id} m={m} w={150} awake={awake} />
      </g>
    </svg>
  );
}

/** The round of stone a stop stands on, seen from straight above; the path runs from one to the next. */
export function Dais({ m, color, awake }: { m: Stuff; color: string; awake: boolean }) {
  return (
    <svg viewBox="-130 -130 260 260" width="260" height="260" className="absolute -left-[130px] -top-[130px] max-w-none">
      <circle r="128" fill={m.joint} opacity=".55" />
      <circle r="118" fill={awake ? m.runEdge : m.pierShade} />
      <circle r="106" fill={awake ? m.pierLight : m.pier} />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d="M0 -70 V-106" transform={`rotate(${i * 30})`} stroke={m.pierShade} strokeWidth="4" />
      ))}
      <circle r="70" fill={awake ? color : m.pierShade} />
      <circle r="58" fill="none" stroke={awake ? "#ffffff88" : m.pier} strokeWidth="5" strokeDasharray="16 10" />
    </svg>
  );
}
