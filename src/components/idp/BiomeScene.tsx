import { DEEP, ZoneIsland } from "./WorldArt";
import { memo, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Biome } from "./biomes";

/*
 * The islands of the plan, flat like a map in a guidebook (owner, 2026-12-18):
 * one island for each competency group, standing in a calm sea. What is drawn
 * stays around the shore and the far edge, so the middle is free for the
 * landmarks, which are the competencies.
 */

const W = 1200;
const H = 760;

export const SEA = { deep: "#8fd3ee", light: "#b9e6f6", shallow: "#d3f1f7", wave: "#ffffff" };

/** The land of the island: its top, the cliff under it, and the sand around. */
const SHAPE = {
  forest: "M150 150 C260 92 420 118 560 104 C720 88 860 112 1000 128 C1110 140 1150 230 1140 340 C1132 450 1160 560 1080 640 C990 720 820 694 660 702 C500 710 330 724 210 670 C96 620 60 520 72 400 C82 290 70 200 150 150 Z",
  forge: "M120 170 C200 110 360 120 520 112 L700 106 C860 100 1010 104 1090 160 C1160 214 1146 330 1150 430 C1154 540 1150 640 1060 690 C960 744 780 708 610 716 C440 724 280 730 170 680 C70 634 66 520 70 410 C74 300 50 222 120 170 Z",
  peaks: "M180 160 C290 80 470 112 610 96 C760 80 930 96 1040 150 C1140 200 1160 320 1130 430 C1104 530 1150 630 1060 684 C960 742 790 700 630 712 C470 724 300 736 190 680 C80 624 52 520 70 400 C88 290 90 220 180 160 Z",
};

const GROUND: Record<Biome["id"], { top: string; cliff: string; sand: string; patch: string }> = {
  forest: { top: "#74c983", cliff: "#3f9d63", sand: "#f6dd8b", patch: "#8fd69a" },
  forge: { top: "#e7ebf0", cliff: "#a5b2c1", sand: "#f2e3b5", patch: "#9fd8a6" },
  peaks: { top: "#a8cf9c", cliff: "#6f8f78", sand: "#ecdcae", patch: "#c3ddb6" },
};

function Sea() {
  return (
    <>
      <rect width={W} height={H} fill={SEA.deep} />
      <g stroke={SEA.wave} strokeWidth="4" strokeLinecap="round" fill="none" opacity=".75">
        {[
          [40, 60], [210, 40], [1010, 52], [1120, 92], [24, 340], [30, 610], [1150, 700], [980, 735], [300, 742], [620, 30],
        ].map(([x, y]) => (
          <path key={`${x}-${y}`} d={`M${x} ${y} q8 -7 16 0 q8 7 16 0`} />
        ))}
      </g>
    </>
  );
}

function Island({ id, children }: { id: Biome["id"]; children?: ReactNode }) {
  const g = GROUND[id];
  const d = SHAPE[id];
  return (
    <>
      {/* shallow water, sand, the cliff, then the top */}
      <path d={d} fill={SEA.light} transform="translate(600 400) scale(1.07) translate(-600 -400)" />
      <path d={d} fill={SEA.shallow} transform="translate(600 400) scale(1.035) translate(-600 -400)" />
      {/* the cliff: earth under the grass, in two bands, like an island cut out of the sea */}
      <path d={d} fill="#7a4a2c" transform="translate(0 44)" />
      <path d={d} fill="#a8693d" transform="translate(0 30)" />
      <path d={d} fill="#c98b52" transform="translate(0 16)" />
      <path d={d} fill={g.cliff} transform="translate(0 6)" />
      <path d={d} fill={g.top} />
      {children}
    </>
  );
}

const Pine = ({ x, y, s = 1, dark }: { x: number; y: number; s?: number; dark?: boolean }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-3" y="-6" width="6" height="16" rx="2" fill="#7b5a3c" />
    <path d="M0 -58 L22 -4 H-22 Z" fill={dark ? "#2c8a52" : "#3caa68"} />
    <path d="M0 -58 L22 -4 H0 Z" fill="#000" opacity=".09" />
  </g>
);
const Round = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-3" y="-8" width="6" height="18" rx="2" fill="#7b5a3c" />
    <circle cy="-26" r="21" fill="#4bb873" />
    <circle cx="7" cy="-31" r="9" fill="#78cf93" />
  </g>
);
const Rock = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-26 0 L-18 -22 L2 -30 L22 -18 L28 0 Z" fill="#b8bec6" />
    <path d="M2 -30 L22 -18 L28 0 H6 Z" fill="#9aa2ad" />
  </g>
);

function Forest() {
  const g = GROUND.forest;
  return (
    <Island id="forest">
      <ellipse cx="300" cy="300" rx="120" ry="40" fill={g.patch} />
      <ellipse cx="900" cy="560" rx="140" ry="44" fill={g.patch} />
      {/* a pond with its stream to the sea */}
      <ellipse cx="1030" cy="300" rx="64" ry="30" fill="#7fd0ef" />
      <path d="M1080 312 C1110 330 1120 360 1140 380" stroke="#7fd0ef" strokeWidth="12" fill="none" strokeLinecap="round" />
      {/* a wood all along the far edge */}
      {[180, 240, 300, 380, 460, 540, 620, 700, 780, 860, 940].map((x, i) => (
        <Pine key={x} x={x} y={i % 2 ? 182 : 168} s={i % 3 ? 1 : 1.2} dark={i % 2 === 0} />
      ))}
      {[210, 330, 500, 680, 820].map((x) => (
        <Round key={x} x={x + 20} y={214} s={0.9} />
      ))}
      <Pine x={120} y={400} s={1.1} />
      <Pine x={150} y={440} dark />
      <Round x={110} y={520} />
      <Pine x={1100} y={500} s={1.1} dark />
      <Round x={1080} y={580} />
      <Pine x={320} y={680} s={0.9} />
      <Round x={820} y={688} s={0.9} />
      <Pine x={560} y={692} s={0.8} dark />
      {/* the islet off the coast */}
      <ellipse cx="1120" cy="70" rx="56" ry="24" fill={g.cliff} />
      <ellipse cx="1120" cy="62" rx="56" ry="24" fill={g.top} />
      <Pine x={1110} y={66} s={0.8} />
      <Pine x={1136} y={70} s={0.6} dark />
    </Island>
  );
}

const Tower = ({ x, w, h, color, base = 230 }: { x: number; w: number; h: number; color: string; base?: number }) => (
  <g>
    <rect x={x} y={base - h} width={w} height={h} rx="4" fill={color} />
    <rect x={x + w * 0.62} y={base - h} width={w * 0.38} height={h} fill="#000" opacity=".08" />
    {Array.from({ length: Math.floor((h - 18) / 22) }, (_, r) =>
      Array.from({ length: Math.max(1, Math.floor((w - 10) / 16)) }, (_, c) => (
        <rect key={`${r}-${c}`} x={x + 7 + c * 16} y={base - h + 12 + r * 22} width="8" height="11" rx="1.500" fill="#fff" opacity=".7" />
      )),
    )}
  </g>
);

function City() {
  const g = GROUND.forge;
  return (
    <Island id="forge">
      {/* a park or two, and the streets between the blocks */}
      <rect x="160" y="300" width="170" height="90" rx="22" fill={g.patch} />
      <rect x="880" y="520" width="190" height="90" rx="22" fill={g.patch} />
      <g stroke="#cdd4dc" strokeWidth="14" strokeLinecap="round" fill="none">
        <path d="M110 460 H1110" />
        <path d="M400 250 V690" />
        <path d="M800 250 V690" />
      </g>
      <g stroke="#fff" strokeWidth="2.500" strokeDasharray="10 12" fill="none">
        <path d="M110 460 H1110" />
      </g>
      {/* the skyline all along the far edge */}
      {[
        [150, 54, 96, "#7fa6c9"], [212, 62, 150, "#4f82b8"], [282, 46, 112, "#93b8d6"], [336, 70, 186, "#3b6ea8"], [414, 52, 124, "#7fa6c9"],
        [474, 60, 166, "#5a8fc4"], [542, 44, 102, "#a3c3dd"], [594, 76, 210, "#2f5f96"], [678, 54, 138, "#6d9cc9"], [740, 62, 172, "#4f82b8"],
        [810, 48, 108, "#93b8d6"], [866, 66, 154, "#3b6ea8"], [940, 54, 120, "#7fa6c9"], [1002, 58, 92, "#5a8fc4"],
      ].map(([x, w, h, c]) => (
        <Tower key={x as number} x={x as number} w={w as number} h={h as number} color={c as string} />
      ))}
      <rect x="120" y="226" width="960" height="10" rx="5" fill="#b4bfcb" />
      {/* trees along the streets */}
      {[180, 250, 320, 960, 1030].map((x) => (
        <Round key={x} x={x} y={680} s={0.7} />
      ))}
      <Round x={200} y={350} s={0.8} />
      <Round x={290} y={360} s={0.7} />
      <Round x={940} y={570} s={0.8} />
      <Round x={1030} y={575} s={0.7} />
      {/* the harbour, with its boat */}
      <rect x="1100" y="610" width="70" height="14" rx="4" fill="#b4bfcb" />
      <g transform="translate(1110 690)">
        <path d="M-30 0 H40 L30 16 H-22 Z" fill="#e5533d" />
        <rect x="-10" y="-20" width="26" height="20" rx="3" fill="#fff" />
      </g>
    </Island>
  );
}

const Peak = ({ x, y, w, h, snow = 0.3 }: { x: number; y: number; w: number; h: number; snow?: number }) => (
  <g>
    <path d={`M${x - w / 2} ${y} L${x} ${y - h} L${x + w / 2} ${y} Z`} fill="#3f4f6e" />
    <path d={`M${x} ${y - h} L${x + w / 2} ${y} H${x + w * 0.1} Z`} fill="#2f3c57" />
    <path
      d={`M${x - (w / 2) * snow} ${y - h * (1 - snow)} L${x} ${y - h} L${x + (w / 2) * snow} ${y - h * (1 - snow)} L${x + (w / 2) * snow * 0.4} ${y - h * (1 - snow) + 10} L${x} ${y - h * (1 - snow)} L${x - (w / 2) * snow * 0.4} ${y - h * (1 - snow) + 12} Z`}
      fill="#fff"
    />
  </g>
);

function Mountains() {
  const g = GROUND.peaks;
  return (
    <Island id="peaks">
      <ellipse cx="260" cy="560" rx="130" ry="40" fill={g.patch} />
      <ellipse cx="960" cy="380" rx="120" ry="36" fill={g.patch} />
      {/* the range along the far edge, the highest in the middle */}
      <Peak x={230} y={250} w={220} h={130} />
      <Peak x={400} y={256} w={260} h={170} />
      <Peak x={600} y={262} w={320} h={226} snow={0.34} />
      <Peak x={800} y={256} w={260} h={164} />
      <Peak x={970} y={250} w={220} h={124} />
      <path d="M600 36 V12" stroke="#5b6b78" strokeWidth="4" strokeLinecap="round" />
      <path d="M602 12 L636 22 L602 32 Z" fill="#ff6b4a" />
      <Rock x={140} y={420} s={1.2} />
      <Rock x={1090} y={520} />
      <Rock x={700} y={690} s={0.9} />
      <Pine x={120} y={520} s={0.9} dark />
      <Pine x={150} y={560} s={0.8} />
      <Pine x={1080} y={600} s={1} dark />
      <Pine x={1110} y={640} s={0.8} />
      <Pine x={430} y={690} s={0.8} dark />
      {/* a tent and its fire at the foot */}
      <g transform="translate(1050 300)">
        <path d="M-30 0 L0 -40 L30 0 Z" fill="#ffb020" />
        <path d="M0 -40 L30 0 H8 Z" fill="#e08a00" />
      </g>
    </Island>
  );
}

const SCENES = { forest: Forest, forge: City, peaks: Mountains };

/** An island in its sea, filling whatever box it is put in. */
/** The island itself, without its sea, for a map of all of them. */
export function IslandArt({ id }: { id: Biome["id"] }) {
  const Scene = SCENES[id];
  return <Scene />;
}

/** Small islets dotted about a sea, so it reads as open water between islands. */
export function Islets({ spots }: { spots: [number, number, number][] }) {
  return (
    <g>
      {spots.map(([x, y, s]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
          <ellipse rx="40" ry="16" fill={SEA.light} />
          <ellipse cy="10" rx="30" ry="12" fill="#a8693d" />
          <ellipse rx="30" ry="12" fill="#74c983" />
          <Pine x={-6} y={2} s={0.55} />
          <Pine x={10} y={4} s={0.42} dark />
        </g>
      ))}
    </g>
  );
}

/** How much of the box the island fills in the island view; the landmarks are pulled in by as much (`WorldMap`). */
export const ISLAND_FIT = 0.86;

export const BiomeScene = memo(function BiomeScene({ id, className }: { id: Biome["id"]; className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden className={cn("absolute inset-0 h-full w-full", className)}>
      {/* the same island as seen from the sky (`SkyMap`), so flying down into it is one picture growing */}
      <rect width={W} height={H} fill={DEEP.sea} />
      <g stroke={DEEP.wave} strokeWidth="4" strokeLinecap="round" fill="none" opacity=".6">
        {[[40, 60], [1010, 40], [1130, 700], [30, 640], [600, 745]].map(([x, y]) => (
          <path key={`${x}-${y}`} d={`M${x} ${y} q10 -8 20 0 q10 8 20 0`} />
        ))}
      </g>
      {/* a little smaller than the box, so the whole island and a ring of sea show at any width */}
      <g transform={`translate(600 380) scale(${ISLAND_FIT}) translate(-600 -380)`}>
        <ZoneIsland id={id} />
      </g>
    </svg>
  );
});

/** Nothing hangs in the air of a calm map; kept so the places that put it there need not change. */
export function BiomeAir(_: { biome: Biome }) {
  return null;
}
