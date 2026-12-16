import { Emblem, type Biome } from "./biomes";

/** What each land builds its rooms of, and what shines through the windows. */
export type Stuff = {
  far: string;
  wall: string;
  wallDeep: string;
  pier: string;
  pierShade: string;
  pierLight: string;
  floor: string;
  floorDeep: string;
  joint: string;
  /** the strip down the middle */
  run: string;
  runEdge: string;
  cloth: string;
  clothEdge: string;
  light: string;
  flame: string;
  skyTop: string;
  skyLow: string;
};

export const STUFF: Record<Biome["id"], Stuff> = {
  // a hall grown out of living wood and mossy stone
  forest: {
    far: "#2f6b48",
    wall: "#22523a",
    wallDeep: "#143726",
    pier: "#7a5a34",
    pierShade: "#543b20",
    pierLight: "#a07a48",
    floor: "#3c5a3a",
    floorDeep: "#1d3525",
    joint: "#1b3323",
    run: "#2e8a56",
    runEdge: "#e8bf52",
    cloth: "#16824a",
    clothEdge: "#e8bf52",
    light: "#f5ffb8",
    flame: "#c9ff7a",
    skyTop: "#8fe0b0",
    skyLow: "#fbffd2",
  },
  // a foundry: iron, soot and a run of molten metal
  forge: {
    far: "#5c261c",
    wall: "#451c17",
    wallDeep: "#29100f",
    pier: "#6a4d48",
    pierShade: "#422c2b",
    pierLight: "#93716a",
    floor: "#4a2a25",
    floorDeep: "#241110",
    joint: "#1f0e0d",
    run: "#ff8a1e",
    runEdge: "#8a3410",
    cloth: "#b8350c",
    clothEdge: "#ffb03a",
    light: "#ffb056",
    flame: "#ffc04a",
    skyTop: "#ff6a12",
    skyLow: "#ffe27a",
  },
  // a palace of pale stone and ice, open to the night
  peaks: {
    far: "#5a52b4",
    wall: "#453d98",
    wallDeep: "#29226a",
    pier: "#a9a9e2",
    pierShade: "#6f6dba",
    pierLight: "#dcdcfa",
    floor: "#6661b8",
    floorDeep: "#2d2770",
    joint: "#383187",
    run: "#8b3fa8",
    runEdge: "#ffd75e",
    cloth: "#6a37b8",
    clothEdge: "#ffd75e",
    light: "#c9dcff",
    flame: "#a8e4ff",
    skyTop: "#191450",
    skyLow: "#8f7be0",
  },
};

/* --------------------------------------------------------------- furniture */

export function Mark({ id, x, y, size, color, opacity }: { id: Biome["id"]; x: number; y: number; size: number; color: string; opacity?: number }) {
  return (
    <svg x={x - size / 2} y={y - size / 2} width={size} height={size} viewBox="0 0 24 24" color={color} opacity={opacity}>
      <Emblem id={id} size={24} />
    </svg>
  );
}

/** A long cloth with the land's sign, its top middle at 0,0. */
export function Banner({ id, m, x, y, k }: { id: Biome["id"]; m: Stuff; x: number; y: number; k: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <path d="M-34 0 H34" stroke={m.clothEdge} strokeWidth="6" strokeLinecap="round" />
      <path d="M-28 2 H28 V118 L0 142 L-28 118 Z" fill={m.cloth} />
      <path d="M-28 2 H-14 V130 L-28 118 Z" fill="#000" opacity=".16" />
      <path d="M-28 118 L0 142 L28 118" stroke={m.clothEdge} strokeWidth="5" fill="none" strokeLinejoin="round" />
      <Mark id={id} x={0} y={58} size={38} color={m.clothEdge} />
    </g>
  );
}

/** A light on the wall: a glowing cap, a brazier or a crystal. */
export function Lamp({ id, m, x, y, k }: { id: Biome["id"]; m: Stuff; x: number; y: number; k: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <circle r="92" fill="url(#hall-glow)" />
      <path d="M-16 24 H16 L9 36 H-9 Z M-3 36 H3 V62 H-3 Z" fill={m.pierShade} />
      {id === "forest" ? (
        <>
          <path d="M-5 24 C-4 12 -4 6 -5 2 H5 C4 6 4 12 5 24 Z" fill="#f3ecd0" />
          <path d="M-20 4 C-18 -18 18 -18 20 4 Z" fill={m.flame} />
          <path d="M-9 -5 h5 M4 -8 h5 M0 -1 h4" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".7" />
        </>
      ) : id === "forge" ? (
        <>
          <path d="M-15 24 C-24 6 -8 2 -8 -16 C4 -8 4 -24 2 -34 C18 -18 24 6 15 24 Z" fill="#ff7a1a" />
          <path d="M-8 24 C-12 12 -2 8 0 -8 C10 4 12 14 8 24 Z" fill="#ffe27a" />
        </>
      ) : (
        <>
          <path d="M0 -34 L13 -8 L7 24 H-7 L-13 -8 Z" fill={m.flame} />
          <path d="M0 -34 L4 -6 L0 24 H-7 L-13 -8 Z" fill="#fff" opacity=".55" />
        </>
      )}
    </g>
  );
}

export function Gear({ x, y, r, color, hub }: { x: number; y: number; r: number; color: string; hub: string }) {
  const around = 2 * Math.PI * r;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g>
        <circle r={r} fill="none" stroke={color} strokeWidth={r * 0.32} strokeDasharray={`${around / 24} ${around / 24}`} />
        <circle r={r * 0.82} fill={color} />
        <circle r={r * 0.54} fill={hub} />
        <path d={`M${-r * 0.7} 0 H${r * 0.7} M0 ${-r * 0.7} V${r * 0.7}`} stroke={color} strokeWidth={r * 0.17} />
        <circle r={r * 0.2} fill={color} />
      </g>
    </g>
  );
}

function Crystals({ x, y, k }: { x: number; y: number; k: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <path d="M-34 0 L-46 -44 L-32 -66 L-18 -40 L-16 0 Z" fill="#6fa6ee" />
      <path d="M14 0 L20 -38 L34 -56 L46 -32 L36 0 Z" fill="#7a92ea" />
      <path d="M-18 0 L-24 -72 L0 -108 L22 -70 L18 0 Z" fill="#9ad0ff" />
      <path d="M-18 0 L-24 -72 L0 -108 L-2 0 Z" fill="#d5eeff" />
    </g>
  );
}

function Caps({ x, y, k }: { x: number; y: number; k: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <circle cy="-40" r="80" fill="url(#hall-glow)" opacity=".5" />
      <path d="M-6 0 C-4 -18 -4 -32 -6 -44 H8 C6 -32 6 -18 8 0 Z" fill="#e9e2c6" />
      <path d="M-34 -40 C-30 -82 34 -82 36 -40 Z" fill="#39c7b0" />
      <path d="M-18 -50 h7 M2 -62 h9 M14 -48 h7" stroke="#d6fff4" strokeWidth="7" strokeLinecap="round" />
      <path d="M28 0 C30 -10 30 -16 28 -22 H37 C36 -16 36 -10 38 0 Z" fill="#e9e2c6" />
      <path d="M14 -20 C18 -44 48 -44 52 -20 Z" fill="#ff8f6b" />
    </g>
  );
}

/** Leaves hanging in a line from x,y. */
function Vine({ x, y, n, k = 1 }: { x: number; y: number; n: number; k?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <path d={`M0 0 Q10 ${n * 9} 0 ${n * 18}`} stroke="#2c7d45" strokeWidth="4" fill="none" />
      {Array.from({ length: n }, (_, i) => (
        <path
          key={i}
          d="M0 0 C10 -10 22 -6 24 6 C12 12 4 8 0 0 Z"
          transform={`translate(${Math.sin((i / n) * Math.PI) * 5} ${i * 18 + 8}) scale(${i % 2 ? -1 : 1} 1)`}
          fill={i % 3 ? "#3fa75c" : "#63c777"}
        />
      ))}
    </g>
  );
}

function Chain({ x, y, n, k = 1 }: { x: number; y: number; n: number; k?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`} fill="none" stroke="#8a6f69" strokeWidth="5">
      {Array.from({ length: n }, (_, i) =>
        i % 2 ? <path key={i} d={`M0 ${i * 17 - 2} v20`} /> : <ellipse key={i} cy={i * 17 + 8} rx="7" ry="12" />,
      )}
      <path d={`M0 ${n * 17} v10 a12 12 0 1 1 -12 12`} strokeWidth="7" />
    </g>
  );
}

function Icicles({ x, y, k = 1 }: { x: number; y: number; k?: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${k})`}
      d="M-60 0 L-52 40 L-42 0 L-30 72 L-18 0 L-8 34 L2 0 L14 88 L26 0 L36 46 L46 0 L54 26 L60 0 Z"
      fill="#d5eaff"
      opacity=".85"
    />
  );
}

/** What grows on or hangs from the ceiling of this land. */
export function Hanging({ id, spots }: { id: Biome["id"]; spots: [x: number, y: number, k: number][] }) {
  return (
    <>
      {spots.map(([x, y, k], i) =>
        id === "forest" ? (
          <Vine key={i} x={x} y={y} n={7 + (i % 3) * 3} k={k} />
        ) : id === "forge" ? (
          <Chain key={i} x={x} y={y} n={6 + (i % 3) * 2} k={k} />
        ) : (
          <Icicles key={i} x={x} y={y} k={k} />
        ),
      )}
    </>
  );
}

/** What stands on the floor against the walls. */
export function Standing({ id, m, spots }: { id: Biome["id"]; m: Stuff; spots: [x: number, y: number, k: number][] }) {
  return (
    <>
      {spots.map(([x, y, k], i) =>
        id === "forest" ? (
          <Caps key={i} x={x} y={y} k={k} />
        ) : id === "peaks" ? (
          <Crystals key={i} x={x} y={y} k={k} />
        ) : (
          // an anvil on its block
          <g key={i} transform={`translate(${x} ${y}) scale(${k})`}>
            <path d="M-26 0 L-22 -34 H22 L26 0 Z" fill={m.pierShade} />
            <path d="M-56 -78 H40 V-62 C20 -60 14 -52 14 -42 H24 V-34 H-24 V-42 H-14 C-14 -54 -30 -62 -56 -66 Z" fill="#a08a86" />
            <path d="M-56 -78 H40 V-72 H-56 Z" fill="#d8c6c1" />
          </g>
        ),
      )}
    </>
  );
}

/** A window with this land on the other side, its foot at y. */
export function Window({ id, m, x, y, w, h, round }: { id: Biome["id"]; m: Stuff; x: number; y: number; w: number; h: number; round?: boolean }) {
  const s = w / 2;
  const top = y - h;
  const d = round
    ? `M${x - s} ${y} V${top + s} A${s} ${s} 0 0 1 ${x + s} ${top + s} V${y} Z`
    : `M${x - s} ${y} V${top + w * 0.8} Q${x - s} ${top + w * 0.28} ${x} ${top} Q${x + s} ${top + w * 0.28} ${x + s} ${top + w * 0.8} V${y} Z`;
  return (
    <g>
      <path d={d} fill="url(#hall-sky)" stroke={m.pierLight} strokeWidth={Math.max(6, w * 0.1)} strokeLinejoin="round" />
      {id === "peaks"
        ? [
            [-0.22, 0.34],
            [0.2, 0.26],
            [0.06, 0.48],
            [-0.28, 0.6],
            [0.28, 0.56],
          ].map(([a, b], i) => <circle key={i} cx={x + a * w} cy={top + b * h} r={1.6 + (i % 2)} fill="#fff" />)
        : null}
      <path
        d={`M${x} ${top + 4} V${y} M${x - s} ${y - h * 0.34} H${x + s} M${x - s} ${y - h * 0.62} H${x + s}`}
        stroke={m.pier}
        strokeWidth={Math.max(3, w * 0.045)}
      />
      <path d={`M${x - s - 8} ${y} H${x + s + 8}`} stroke={m.pierLight} strokeWidth={Math.max(8, w * 0.12)} strokeLinecap="round" />
    </g>
  );
}

/** The shades every drawing of a room shares; put once on the page. */
export function HallDefs({ m }: { m: Stuff }) {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <defs>
        <radialGradient id="hall-glow">
          <stop offset="0" stopColor={m.light} stopOpacity=".75" />
          <stop offset=".35" stopColor={m.flame} stopOpacity=".28" />
          <stop offset="1" stopColor={m.flame} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hall-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={m.skyTop} />
          <stop offset="1" stopColor={m.skyLow} />
        </linearGradient>
        <linearGradient id="hall-side" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity=".55" />
          <stop offset=".45" stopColor="#000" stopOpacity="0" />
          <stop offset=".86" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".35" />
        </linearGradient>
        <linearGradient id="hall-edges">
          <stop offset="0" stopColor="#000" stopOpacity=".5" />
          <stop offset=".22" stopColor="#000" stopOpacity="0" />
          <stop offset=".78" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".5" />
        </linearGradient>
      </defs>
    </svg>
  );
}
