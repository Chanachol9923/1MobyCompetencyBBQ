import { memo, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Biome } from "./biomes";
import { FlagShape, type FlagKind } from "./StatusFlag";

const lamp = (on: boolean) => (on ? "#ffe27a" : "#dfe5ec");

/** A tree of the island, its foot at 0,0. */
const Tree = ({ x, y, s = 1, round }: { x: number; y: number; s?: number; round?: boolean }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-2.500" y="-8" width="5" height="12" rx="1.500" fill="#7b5a3c" />
    {round ? (
      <>
        <circle cy="-22" r="16" fill="#4bb873" />
        <circle cx="5" cy="-26" r="7" fill="#78cf93" />
      </>
    ) : (
      <>
        <path d="M0 -50 L17 -6 H-17 Z" fill="#3caa68" />
        <path d="M0 -50 L17 -6 H0 Z" fill="#000" opacity=".09" />
      </>
    )}
  </g>
);

/** What stands for one competency on its island: three of each island's kind, by `shape`. */
/** Snow that sits on things: a soft white cap. */
const SNOW = "#ffffff";
const ICE = { face: "#bfe6fb", side: "#8fcbef", deep: "#5ea9d9", line: "#e9f7ff" };

/**
 * The ice island's landmarks (owner, 2026-12-18: the city became an ice
 * island): an igloo, an ice castle, a lighthouse on the floe, a cluster of
 * crystals, a cabin under snow and an arch of ice. Each returns where its flag stands.
 */
function Ice({ s, lit }: { s: number; lit: boolean }): [ReactNode, [number, number]] {
  const pine = (x: number, y: number, k = 1) => (
    <g key={`p${x}`} transform={`translate(${x} ${y}) scale(${k})`}>
      <rect x="-3" y="-8" width="6" height="12" fill="#7b5a3c" />
      <path d="M0 -62 L24 -6 H-24 Z" fill="#3e9a6a" />
      <path d="M0 -62 L12 -34 Q0 -30 -12 -34 Z M-16 -24 Q0 -18 16 -24 L20 -14 Q0 -8 -20 -14 Z" fill={SNOW} />
    </g>
  );
  if (s === 0)
    return [
      <g key="igloo">
        <path d="M36 152 A64 64 0 0 1 164 152 Z" fill={ICE.face} />
        <path d="M100 88 A64 64 0 0 1 164 152 H120 Z" fill={ICE.side} opacity=".6" />
        <g stroke={ICE.deep} strokeWidth="2.5" fill="none" opacity=".7">
          <path d="M44 128 H156 M56 106 H144 M74 92 H126" />
          <path d="M80 152 V128 M120 152 V128 M64 128 V106 M100 128 V106 M136 128 V106 M88 106 V92 M112 106 V92" />
        </g>
        <path d="M78 152 V134 A22 22 0 0 1 122 134 V152 Z" fill={ICE.deep} />
        <path d="M86 152 V136 A14 14 0 0 1 114 136 V152 Z" fill={lit ? "#ffd86b" : "#3d6f94"} />
        {pine(170, 156, 0.8)}
      </g>,
      [100, 86],
    ];
  if (s === 1)
    return [
      <g key="castle">
        {[[50, 70, 40], [150, 70, 40], [100, 40, 52]].map(([x, top, w]) => (
          <g key={x}>
            <rect x={x! - w! / 2} y={top} width={w} height={156 - top!} fill={ICE.face} />
            <rect x={x!} y={top} width={w! / 2} height={156 - top!} fill={ICE.side} opacity=".7" />
            <path d={`M${x! - w! / 2 - 4} ${top} L${x} ${top! - 34} L${x! + w! / 2 + 4} ${top} Z`} fill={ICE.deep} />
            <rect x={x! - 6} y={top! + 18} width="12" height="16" rx="6" fill={lamp(lit)} />
          </g>
        ))}
        <rect x="40" y="110" width="120" height="46" fill={ICE.face} />
        <path d="M86 156 V132 A14 14 0 0 1 114 132 V156 Z" fill={ICE.deep} />
        <path d="M40 110 h120 v6 h-120 Z" fill={SNOW} />
      </g>,
      [100, 6],
    ];
  if (s === 2)
    return [
      <g key="lighthouse">
        <path d="M30 156 L46 138 H154 L170 156 Z" fill={ICE.side} />
        <path d="M78 138 L86 40 H114 L122 138 Z" fill="#fff" />
        <path d="M80 112 L120 112 L121 124 L79 124 Z M83 76 L117 76 L118 88 L82 88 Z" fill="#e0533d" />
        <rect x="82" y="24" width="36" height="18" rx="3" fill={lit ? "#ffd86b" : "#cfe3f1"} />
        <path d="M78 24 L100 6 L122 24 Z" fill="#e0533d" />
        {lit ? <path d="M118 30 L176 16 V46 Z M82 30 L24 16 V46 Z" fill="#ffe98a" opacity=".45" /> : null}
      </g>,
      [100, 4],
    ];
  if (s === 3)
    return [
      <g key="crystals">
        {[[100, 150, 30, 120], [64, 152, 20, 78], [138, 152, 22, 90], [40, 154, 14, 46], [162, 154, 14, 52]].map(([x, y, w, h]) => (
          <g key={x}>
            <path d={`M${x! - w!} ${y} L${x! - w! * 0.6} ${y! - h!} L${x} ${y! - h! - 14} L${x! + w! * 0.6} ${y! - h!} L${x! + w!} ${y} Z`} fill={ICE.face} />
            <path d={`M${x} ${y! - h! - 14} L${x! + w! * 0.6} ${y! - h!} L${x! + w!} ${y} H${x} Z`} fill={ICE.side} />
            <path d={`M${x! - w! * 0.3} ${y! - 10} L${x! - w! * 0.2} ${y! - h! + 10}`} stroke={ICE.line} strokeWidth="3" strokeLinecap="round" />
          </g>
        ))}
        {lit ? <circle cx="100" cy="80" r="16" fill="#ffe98a" opacity=".5" /> : null}
      </g>,
      [100, 14],
    ];
  if (s === 4)
    return [
      <g key="cabin">
        <rect x="52" y="96" width="96" height="60" fill="#b9774a" />
        <rect x="100" y="96" width="48" height="60" fill="#9b6238" />
        <path d="M40 100 L100 50 L160 100 Z" fill="#8a5333" />
        <path d="M36 100 L100 46 L164 100 L156 106 L100 60 L44 106 Z" fill={SNOW} />
        <rect x="68" y="112" width="20" height="18" rx="2" fill={lamp(lit)} />
        <rect x="112" y="118" width="22" height="38" rx="2" fill="#6e4126" />
        <rect x="124" y="40" width="12" height="28" fill="#7b5a3c" />
        <path d="M122 40 h16 v-5 h-16 Z" fill={SNOW} />
        {pine(30, 156, 0.9)}
        {pine(176, 156, 0.75)}
      </g>,
      [100, 44],
    ];
  return [
    <g key="arch">
      <path d="M30 156 C30 60 170 60 170 156 H138 C138 100 62 100 62 156 Z" fill={ICE.face} />
      <path d="M100 68 C140 70 170 100 170 156 H138 C138 116 124 98 100 94 Z" fill={ICE.side} />
      <path d="M44 120 C52 90 76 78 96 76" stroke={ICE.line} strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M34 92 C60 60 140 60 166 92 C150 76 50 76 34 92 Z" fill={SNOW} />
      <ellipse cx="100" cy="154" rx="30" ry="6" fill={lit ? "#ffe98a" : ICE.deep} opacity=".5" />
    </g>,
    [100, 60],
  ];
}

const SAND = { face: "#f2c46b", side: "#d49a42", line: "#c58a38", stone: "#e8cf98", stoneSide: "#c9a865" };

/**
 * The desert island's landmarks (owner, 2026-12-18: Managerial became the
 * desert island): a pyramid, the sphinx, an oasis with palms, an obelisk,
 * a caravan tent and a temple of columns. Each returns where its flag stands.
 */
function Sand({ s, lit }: { s: number; lit: boolean }): [ReactNode, [number, number]] {
  const palm = (x: number, y: number, k = 1) => (
    <g key={`palm${x}`} transform={`translate(${x} ${y}) scale(${k})`}>
      <path d="M0 0 C2 -24 -2 -44 6 -66" stroke="#9b6a3a" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M6 -66 c-20 -6 -32 4 -38 12 M6 -66 c20 -8 32 0 38 8 M6 -66 c-6 -18 -22 -22 -32 -18 M6 -66 c10 -16 26 -16 32 -10" stroke="#3a9a4a" strokeWidth="8" fill="none" strokeLinecap="round" />
    </g>
  );
  if (s === 0)
    return [
      <g key="pyramid">
        <path d="M22 156 L100 46 L178 156 Z" fill={SAND.face} />
        <path d="M100 46 L178 156 H118 Z" fill={SAND.side} />
        <g stroke={SAND.line} strokeWidth="2.5" opacity=".55">
          <path d="M44 126 H112 M66 96 H108 M84 70 H104" />
        </g>
        <path d="M88 156 V138 A12 12 0 0 1 112 138 V156 Z" fill={lit ? "#ffd86b" : "#8a5a28"} />
      </g>,
      [100, 44],
    ];
  if (s === 1)
    return [
      <g key="sphinx">
        <path d="M20 156 C20 120 54 108 100 108 L140 108 L146 156 Z" fill="#e0b25e" />
        <path d="M140 132 H186 V156 H140 Z" fill="#d6a552" />
        <path d="M120 110 C120 52 180 52 180 110 Z" fill="#3c6fb8" />
        <path d="M130 110 C130 66 170 66 170 110 Z" fill="#e8bd68" />
        <g stroke="#f2d27c" strokeWidth="4"><path d="M122 86 H130 M170 86 H178 M121 98 H130 M170 98 H179" /></g>
        <circle cx="142" cy="86" r="3.5" fill="#5a3b18" />
        <circle cx="158" cy="86" r="3.5" fill="#5a3b18" />
        <rect x="140" y="98" width="20" height="5" rx="2.5" fill={lit ? "#ffd86b" : "#b07c3a"} />
      </g>,
      [150, 54],
    ];
  if (s === 2)
    return [
      <g key="oasis">
        <ellipse cx="100" cy="140" rx="74" ry="20" fill="#4fc3f7" />
        <ellipse cx="100" cy="136" rx="58" ry="12" fill="#8fdcfb" />
        {palm(52, 134, 1.2)}
        {palm(146, 132, 1)}
        {palm(100, 124, 1.45)}
        {lit ? <circle cx="100" cy="136" r="10" fill="#ffe98a" opacity=".6" /> : null}
      </g>,
      [110, 26],
    ];
  if (s === 3)
    return [
      <g key="obelisk">
        <rect x="62" y="140" width="76" height="16" fill={SAND.stoneSide} />
        <path d="M84 140 L90 40 H110 L116 140 Z" fill={SAND.stone} />
        <path d="M100 40 H110 L116 140 H100 Z" fill={SAND.stoneSide} />
        <path d="M90 40 L100 22 L110 40 Z" fill={lit ? "#ffd86b" : "#e0b25e"} />
        <g stroke={SAND.line} strokeWidth="2.5" opacity=".6"><path d="M95 60 H103 M94 78 H104 M95 96 H103 M94 114 H104" /></g>
        {palm(36, 156, 0.8)}
      </g>,
      [100, 20],
    ];
  if (s === 4)
    return [
      <g key="tent">
        <path d="M26 156 L100 66 L174 156 Z" fill="#e65a43" />
        <path d="M100 66 L174 156 H120 Z" fill="#b8402e" />
        <path d="M60 114 L140 114" stroke="#ffd27a" strokeWidth="6" />
        <path d="M86 156 L100 112 L114 156 Z" fill={lit ? "#ffd86b" : "#6e2a1e"} />
        <path d="M100 66 V44" stroke="#7b5a3c" strokeWidth="4" />
        {palm(186, 156, 0.75)}
      </g>,
      [100, 42],
    ];
  return [
    <g key="temple">
      <rect x="34" y="140" width="132" height="16" fill={SAND.stoneSide} />
      <rect x="40" y="132" width="120" height="10" fill={SAND.stone} />
      {[52, 80, 108, 136].map((x) => (
        <g key={x}>
          <rect x={x} y="70" width="14" height="62" fill={SAND.stone} />
          <rect x={x + 8} y="70" width="6" height="62" fill={SAND.stoneSide} />
        </g>
      ))}
      <rect x="40" y="58" width="120" height="14" fill={SAND.stone} />
      <path d="M36 58 L100 30 L164 58 Z" fill={SAND.face} />
      <circle cx="100" cy="48" r="7" fill={lit ? "#ffd86b" : SAND.side} />
    </g>,
    [100, 28],
  ];
}

function Landmark({ id, shape, lit }: { id: Biome["id"]; shape: number; lit: boolean }): [ReactNode, [number, number]] {
  const s = shape % 6;
  if (id === "forge") return Ice({ s, lit });
  if (id === "peaks") return Sand({ s, lit });
  if (s >= 3) return More({ id, s, lit });
  if (id === "forest") {
    if (s === 0)
      return [
        <g key="grove">
          <Tree x={64} y={150} s={1.5} />
          <Tree x={136} y={150} s={1.4} round />
          <Tree x={100} y={146} s={2} />
        </g>,
        [100, 46],
      ];
    if (s === 1)
      return [
        <g key="cabin">
          <rect x="52" y="96" width="96" height="56" rx="4" fill="#c98b52" />
          <path d="M40 100 L100 54 L160 100 Z" fill="#9b5b32" />
          <path d="M100 54 L160 100 H130 Z" fill="#000" opacity=".1" />
          <rect x="88" y="116" width="24" height="36" rx="3" fill="#7a4524" />
          <rect x="62" y="110" width="18" height="16" rx="2" fill={lamp(lit)} />
          <rect x="120" y="110" width="18" height="16" rx="2" fill={lamp(lit)} />
          <Tree x={30} y={152} s={1.1} />
          <Tree x={172} y={152} s={1} round />
        </g>,
        [100, 48],
      ];
    return [
      <g key="lookout">
        <path d="M74 152 L88 70 M126 152 L112 70 M80 118 H120 M84 92 H116" stroke="#9b5b32" strokeWidth="6" strokeLinecap="round" />
        <rect x="76" y="52" width="48" height="22" rx="3" fill="#c98b52" />
        <path d="M68 54 L100 30 L132 54 Z" fill="#2f8f55" />
        <rect x="88" y="58" width="24" height="10" rx="2" fill={lamp(lit)} />
        <Tree x={42} y={152} s={1.3} />
        <Tree x={160} y={152} s={1.2} round />
      </g>,
      [100, 30],
    ];
  }
  if (s === 0)
    return [
      <g key="peak">
        <path d="M22 152 L100 30 L178 152 Z" fill="#3f4f6e" />
        <path d="M100 30 L178 152 H120 Z" fill="#2f3c57" />
        <path d="M76 68 L100 30 L124 68 L110 62 L100 72 L90 62 Z" fill="#fff" />
      </g>,
      [100, 30],
    ];
  if (s === 1)
    return [
      <g key="hut">
        <path d="M30 152 L80 70 L130 152 Z" fill="#3f4f6e" />
        <path d="M66 92 L80 70 L94 92 L86 88 L80 96 L74 88 Z" fill="#fff" />
        <rect x="104" y="108" width="62" height="44" rx="3" fill="#c98b52" />
        <path d="M96 112 L135 82 L174 112 Z" fill="#e5533d" />
        <rect x="126" y="124" width="18" height="28" rx="2" fill="#7a4524" />
        <rect x="110" y="118" width="12" height="12" rx="2" fill={lamp(lit)} />
      </g>,
      [80, 70],
    ];
  return [
    <g key="camp">
      <path d="M40 152 L84 92 L128 152 Z" fill="#ffb020" />
      <path d="M84 92 L128 152 H96 Z" fill="#e08a00" />
      <path d="M78 152 L84 128 L90 152 Z" fill="#7a4524" />
      <path d="M120 152 L150 108 L180 152 Z" fill="#5560c9" />
      <path d="M150 108 L180 152 H160 Z" fill="#000" opacity=".12" />
      <g transform="translate(150 150)">
        <path d="M-10 0 L10 -4 M-10 -4 L10 0" stroke="#7b5a3c" strokeWidth="4" strokeLinecap="round" />
        {lit ? <path d="M0 -6 C-8 -14 -2 -22 0 -28 C4 -20 10 -14 0 -6 Z" fill="#ff8a2a" /> : null}
      </g>
      <path d="M22 152 L30 136 L44 134 L50 152 Z" fill="#b8bec6" />
    </g>,
    [84, 92],
  ];
}

/** The other three landmarks of each island, so six competencies never look alike. */
function More({ id, s, lit }: { id: Biome["id"]; s: number; lit: boolean }): [ReactNode, [number, number]] {
  if (id === "forest") {
    if (s === 3)
      return [
        <g key="treehouse">
          <rect x="92" y="70" width="16" height="82" rx="4" fill="#8a5a36" />
          <circle cx="100" cy="46" r="46" fill="#3caa68" />
          <circle cx="70" cy="62" r="24" fill="#4bb873" />
          <circle cx="132" cy="58" r="26" fill="#2c8a52" />
          <rect x="72" y="88" width="56" height="34" rx="3" fill="#c98b52" />
          <path d="M66 90 L100 70 L134 90 Z" fill="#9b5b32" />
          <rect x="94" y="100" width="12" height="14" rx="2" fill={lamp(lit)} />
          <path d="M120 122 L130 152 M126 122 L136 152 M122 132 H132 M124 142 H134" stroke="#7a4524" strokeWidth="3" strokeLinecap="round" />
        </g>,
        [100, 0],
      ];
    if (s === 4)
      return [
        <g key="falls">
          <path d="M30 152 L50 60 L90 40 L120 52 L160 44 L176 152 Z" fill="#8a9099" />
          <path d="M120 52 L160 44 L176 152 H130 Z" fill="#000" opacity=".1" />
          <path d="M92 50 H116 V150 H92 Z" fill="#9fdcf3" />
          <path d="M98 56 V146 M108 60 V148" stroke="#fff" strokeWidth="3" opacity=".8" strokeLinecap="round" />
          <ellipse cx="104" cy="152" rx="44" ry="10" fill="#7fd0ef" />
          <Tree x={46} y={64} s={0.9} />
          <Tree x={160} y={52} s={0.8} round />
        </g>,
        [62, 52],
      ];
    return [
      <g key="bridge">
        <path d="M20 152 C40 132 160 132 180 152" stroke="#7fd0ef" strokeWidth="18" fill="none" strokeLinecap="round" />
        <path d="M30 118 C70 136 130 136 170 118" stroke="#9b5b32" strokeWidth="9" fill="none" strokeLinecap="round" />
        {[46, 66, 86, 106, 126, 146].map((x) => (
          <path key={x} d={`M${x} ${x < 100 ? 124 + (x - 30) / 8 : 124 + (170 - x) / 8} V${x < 100 ? 104 + (x - 30) / 8 : 104 + (170 - x) / 8}`} stroke="#c98b52" strokeWidth="4" strokeLinecap="round" />
        ))}
        <path d="M30 98 C70 116 130 116 170 98" stroke="#c98b52" strokeWidth="3" fill="none" />
        <rect x="24" y="88" width="10" height="64" rx="3" fill="#7a4524" />
        <rect x="166" y="88" width="10" height="64" rx="3" fill="#7a4524" />
        <Tree x={14} y={152} s={1} />
        <Tree x={188} y={152} s={0.9} round />
      </g>,
      [171, 88],
    ];
  }
  if (s === 3)
    return [
      <g key="observatory">
        <path d="M24 152 L60 96 L140 96 L176 152 Z" fill="#8a96a8" />
        <path d="M140 96 L176 152 H140 Z" fill="#000" opacity=".1" />
        <rect x="70" y="70" width="60" height="30" fill="#eef1f6" />
        <path d="M66 72 C66 30 134 30 134 72 Z" fill="#fff" />
        <path d="M66 72 C66 30 134 30 134 72" fill="none" stroke="#c5cfda" strokeWidth="3" />
        <path d="M102 40 L126 22" stroke="#3f4f6e" strokeWidth="9" strokeLinecap="round" />
        <rect x="92" y="78" width="16" height="12" rx="2" fill={lamp(lit)} />
      </g>,
      [72, 48],
    ];
  if (s === 4)
    return [
      <g key="cable">
        <path d="M14 152 L56 70 L98 152 Z" fill="#3f4f6e" />
        <path d="M44 92 L56 70 L68 92 L60 88 L56 96 L52 88 Z" fill="#fff" />
        <path d="M112 152 L156 40 L196 152 Z" fill="#3f4f6e" />
        <path d="M144 70 L156 40 L168 70 L160 64 L156 74 L152 64 Z" fill="#fff" />
        <path d="M56 70 L156 40" stroke="#5b6b78" strokeWidth="2.500" />
        <path d="M104 56 V68" stroke="#5b6b78" strokeWidth="2.500" />
        <rect x="90" y="66" width="28" height="22" rx="5" fill="#e5533d" />
        <rect x="95" y="71" width="18" height="8" rx="2" fill={lamp(lit)} />
      </g>,
      [156, 40],
    ];
  return [
    <g key="lake">
      <path d="M20 130 L64 54 L104 130 Z" fill="#3f4f6e" />
      <path d="M52 76 L64 54 L76 76 L68 72 L64 80 L60 72 Z" fill="#fff" />
      <path d="M86 130 L130 40 L178 130 Z" fill="#2f3c57" />
      <path d="M116 68 L130 40 L144 68 L136 62 L130 72 L124 62 Z" fill="#fff" />
      <ellipse cx="100" cy="144" rx="84" ry="14" fill="#7fd0ef" />
      <path d="M70 142 h20 M112 146 h24" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <Tree x={22} y={152} s={0.8} />
      <Tree x={180} y={152} s={0.7} />
    </g>,
    [130, 40],
  ];
}

/**
 * A competency on its island: a landmark of that island's kind (a grove, a
 * cabin, a lookout; a tower, a hall, a clock; a peak, a hut, a camp), with the
 * flag that says how it stands.
 */
export const KeepArt = memo(function KeepArt({
  biome,
  shape,
  open,
  flag: kind,
  className,
}: {
  biome: Biome;
  shape: number;
  /** there is a way in: its lights are on */
  open: boolean;
  /** how it stands, on top */
  flag: FlagKind;
  className?: string;
}) {
  const [body, flag] = Landmark({ id: biome.id, shape, lit: open || kind === "held" });
  return (
    <svg viewBox="0 -38 200 212" aria-hidden className={cn("block overflow-visible", className)}>
      <ellipse cx="100" cy="156" rx="88" ry="12" fill="#000" opacity=".12" />
      {body}
      {/* big, and bouncing: neighbours take turns, by the shape of the landmark (owner, 2026-12-18) */}
      <g transform={`translate(${flag[0]} ${flag[1]})`}>
        {/* a green flag is done and stands still; the rest bounce */}
        <g className={kind === "cleared" || kind === "held" ? undefined : "flag-bob"} style={{ animationDelay: shape % 2 ? "-0.8s" : "0s" }}>
          <g transform="scale(1.9)">
            <FlagShape kind={kind} biome={biome} />
          </g>
        </g>
      </g>
    </svg>
  );
});

/**
 * The top of a competency's trail: a summit with its flag, the same for every
 * island. `asleep` (the name is from the first drawing) is reached: the flag is
 * up and gold.
 */
export const GuardianArt = memo(function GuardianArt({ id, asleep, className }: { id: Biome["id"]; asleep: boolean; className?: string }) {
  const rock = id === "forge" ? ["#7fa6c9", "#5a8fc4"] : id === "forest" ? ["#5f9c6e", "#4a8259"] : ["#f2c46b", "#d49a42"];
  return (
    <svg viewBox="0 0 220 200" aria-hidden className={cn("block overflow-visible", className)}>
      <ellipse cx="110" cy="190" rx="96" ry="9" fill="#000" opacity=".14" />
      <path d="M10 188 L110 52 L210 188 Z" fill={rock[0]} />
      <path d="M110 52 L210 188 H140 Z" fill={rock[1]} />
      {/* snow on a summit; the desert's is a pyramid, with stone courses instead */}
      {id === "peaks" ? (
        <g stroke="#c58a38" strokeWidth="3" opacity=".55">
          <path d="M40 148 H124 M66 112 H120 M88 82 H116" />
        </g>
      ) : (
        <path d="M82 90 L110 52 L138 90 L124 84 L110 96 L96 84 Z" fill="#fff" />
      )}
      <path d="M110 54 V8" stroke="#5b6b78" strokeWidth="4" strokeLinecap="round" />
      <path d="M112 8 L152 20 L112 32 Z" fill={asleep ? "#ffc21a" : "#ff6b4a"} />
      {asleep ? <path d="M120 20 l5 5 l9 -9" stroke="#5a3a00" strokeWidth="3.500" fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
    </svg>
  );
});
