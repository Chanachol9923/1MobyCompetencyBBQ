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
function Landmark({ id, shape, lit }: { id: Biome["id"]; shape: number; lit: boolean }): [ReactNode, [number, number]] {
  const s = shape % 6;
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
  if (id === "forge") {
    const win = (x: number, y: number, cols: number, rows: number) =>
      Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => <rect key={`${x}${y}${r}${c}`} x={x + c * 14} y={y + r * 16} width="8" height="10" rx="1.500" fill={lamp(lit)} />));
    if (s === 0)
      return [
        <g key="tower">
          <rect x="74" y="20" width="52" height="132" rx="4" fill="#3b6ea8" />
          <rect x="106" y="20" width="20" height="132" fill="#000" opacity=".1" />
          {win(80, 32, 3, 7)}
          <rect x="40" y="88" width="36" height="64" rx="3" fill="#7fa6c9" />
          {win(46, 98, 2, 3)}
          <rect x="124" y="104" width="38" height="48" rx="3" fill="#93b8d6" />
          {win(130, 112, 2, 2)}
        </g>,
        [100, 20],
      ];
    if (s === 1)
      return [
        <g key="hall">
          <rect x="44" y="92" width="112" height="60" rx="3" fill="#e9edf2" />
          <path d="M60 92 A40 40 0 0 1 140 92 Z" fill="#4f82b8" />
          <rect x="36" y="86" width="128" height="10" rx="3" fill="#b4bfcb" />
          {[56, 78, 100, 122, 144].map((x) => (
            <rect key={x} x={x - 4} y="100" width="8" height="46" rx="2" fill="#c5cfda" />
          ))}
          <rect x="90" y="122" width="20" height="30" rx="2" fill={lit ? "#ffe27a" : "#9aa7b5"} />
        </g>,
        [100, 52],
      ];
    return [
      <g key="clock">
        <rect x="80" y="44" width="40" height="108" rx="3" fill="#5a8fc4" />
        <path d="M74 46 L100 14 L126 46 Z" fill="#2f5f96" />
        <circle cx="100" cy="68" r="13" fill="#fff" />
        <path d="M100 60 V68 L106 72" stroke="#2f5f96" strokeWidth="2.500" strokeLinecap="round" fill="none" />
        {win(88, 92, 2, 3)}
        <rect x="40" y="110" width="40" height="42" rx="3" fill="#93b8d6" />
        <rect x="120" y="100" width="42" height="52" rx="3" fill="#7fa6c9" />
        {win(46, 118, 2, 2)}
        {win(126, 108, 2, 2)}
      </g>,
      [100, 14],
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
  if (id === "forge") {
    if (s === 3)
      return [
        <g key="wheel" transform="translate(100 82)">
          <path d="M-30 70 L0 0 L30 70" stroke="#5a8fc4" strokeWidth="7" strokeLinecap="round" fill="none" />
          <circle r="58" fill="none" stroke="#3b6ea8" strokeWidth="6" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            const x = Math.cos(a) * 58;
            const y = Math.sin(a) * 58;
            return (
              <g key={i}>
                <path d={`M0 0 L${x.toFixed(1)} ${y.toFixed(1)}`} stroke="#93b8d6" strokeWidth="3" />
                <rect x={x - 9} y={y - 7} width="18" height="14" rx="4" fill={["#e5533d", "#ffb020", "#14a05c", "#4a64c4"][i % 4]} />
              </g>
            );
          })}
          <circle r="9" fill="#2f5f96" />
          <rect x="-46" y="66" width="92" height="6" rx="3" fill="#b4bfcb" />
        </g>,
        [100, 8],
      ];
    if (s === 4)
      return [
        <g key="dome">
          <ellipse cx="100" cy="150" rx="86" ry="8" fill="#b4bfcb" />
          <path d="M18 150 C18 80 182 80 182 150 Z" fill="#e9edf2" />
          <path d="M18 150 C18 80 182 80 182 150" fill="none" stroke="#4f82b8" strokeWidth="6" />
          <path d="M60 150 C60 100 140 100 140 150 M100 92 V150 M34 124 H166" stroke="#93b8d6" strokeWidth="3" fill="none" />
          <rect x="84" y="128" width="32" height="22" rx="3" fill={lit ? "#ffe27a" : "#9aa7b5"} />
        </g>,
        [100, 88],
      ];
    return [
      <g key="mast">
        <path d="M72 152 L96 30 H104 L128 152" fill="none" stroke="#5a8fc4" strokeWidth="7" strokeLinejoin="round" />
        <path d="M84 112 H116 M90 80 H110 M94 56 H106" stroke="#5a8fc4" strokeWidth="5" />
        <rect x="86" y="62" width="28" height="16" rx="4" fill="#2f5f96" />
        <rect x="92" y="66" width="16" height="8" rx="2" fill={lamp(lit)} />
        <circle cx="100" cy="24" r="6" fill="#e5533d" />
        <rect x="36" y="112" width="34" height="40" rx="3" fill="#93b8d6" />
        <rect x="132" y="104" width="36" height="48" rx="3" fill="#7fa6c9" />
      </g>,
      [100, 24],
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
      <g transform={`translate(${flag[0]} ${flag[1]})`}>
        <FlagShape kind={kind} biome={biome} />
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
  const rock = id === "forge" ? ["#7fa6c9", "#5a8fc4"] : id === "forest" ? ["#5f9c6e", "#4a8259"] : ["#3f4f6e", "#2f3c57"];
  return (
    <svg viewBox="0 0 220 200" aria-hidden className={cn("block overflow-visible", className)}>
      <ellipse cx="110" cy="190" rx="96" ry="9" fill="#000" opacity=".14" />
      <path d="M10 188 L110 52 L210 188 Z" fill={rock[0]} />
      <path d="M110 52 L210 188 H140 Z" fill={rock[1]} />
      <path d="M82 90 L110 52 L138 90 L124 84 L110 96 L96 84 Z" fill="#fff" />
      <path d="M110 54 V8" stroke="#5b6b78" strokeWidth="4" strokeLinecap="round" />
      <path d="M112 8 L152 20 L112 32 Z" fill={asleep ? "#ffc21a" : "#ff6b4a"} />
      {asleep ? <path d="M120 20 l5 5 l9 -9" stroke="#5a3a00" strokeWidth="3.500" fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
    </svg>
  );
});
