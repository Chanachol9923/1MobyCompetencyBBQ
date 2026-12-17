import { useId, type ReactNode } from "react";
import type { Biome } from "./biomes";

/*
 * The world seen from above, drawn like a game world map (owner, 2026-12-18):
 * a deep sea, and each side of competencies a chunky island of its own
 * terrain, cut out of the sea with a thick earth cliff and a jagged edge.
 * Everything is drawn in a 1200 x 760 box, the same box the landmarks are
 * placed in (`places.ts`), so they always stand on land.
 */

export const DEEP = { sea: "#2a6fc0", far: "#123766", wave: "#6aa8e6", glow: "#58b6f0" };

/** A small seeded random, so every island is drawn the same every time. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A faceted, stepped outline round a centre: straight cuts, like the cliffs of a game map. */
function outline(cx: number, cy: number, rx: number, ry: number, seed: number, n = 26) {
  const r = seeded(seed);
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.8 + r() * 0.2;
    const step = i % 3 === 0 ? 0.93 : 1;
    pts.push(`${(cx + Math.cos(a) * rx * k * step).toFixed(1)} ${(cy + Math.sin(a) * ry * k * step).toFixed(1)}`);
  }
  return `M${pts.join(" L")} Z`;
}

const LAND: Record<Biome["id"], { top: string; dark: string; seed: number }> = {
  forest: { top: "#86d957", dark: "#5fbf3c", seed: 11 },
  forge: { top: "#ece3cf", dark: "#d7cbb0", seed: 23 },
  peaks: { top: "#c9d3df", dark: "#a8b4c4", seed: 37 },
};

/** Earth under the grass: a thick cliff in bands, then the sea's light round the foot. */
function Cliff({ d, depth = 64 }: { d: string; depth?: number }) {
  return (
    <>
      <path d={d} fill={DEEP.glow} opacity=".35" transform={`translate(0 ${depth + 10}) translate(600 400) scale(1.05) translate(-600 -400)`} />
      <path d={d} fill="#6e3a22" transform={`translate(0 ${depth})`} />
      <path d={d} fill="#9b5530" transform={`translate(0 ${depth * 0.66})`} />
      <path d={d} fill="#c0713f" transform={`translate(0 ${depth * 0.33})`} />
      <path d={d} fill="#e2c27c" transform="translate(0 8)" />
    </>
  );
}

/** One side of competencies as its island, terrain and all. */
export function ZoneIsland({ id }: { id: Biome["id"] }) {
  const clip = useId();
  const land = LAND[id];
  const d = outline(600, 380, 560, 330, land.seed);
  const r = seeded(land.seed * 7);
  const inside = (x: number, y: number) => ((x - 600) / 470) ** 2 + ((y - 380) / 270) ** 2 < 1;
  const spots: [number, number, number][] = [];
  for (let i = 0; spots.length < 46 && i < 400; i++) {
    const x = 80 + r() * 1040;
    const y = 70 + r() * 620;
    if (inside(x, y)) spots.push([x, y, r()]);
  }
  spots.sort((a, b) => a[1] - b[1]);

  let terrain: ReactNode;
  if (id === "forest") {
    terrain = (
      <>
        <ellipse cx="860" cy="250" rx="110" ry="54" fill="#4fc3f7" />
        <ellipse cx="860" cy="244" rx="92" ry="40" fill="#7fd8fb" />
        <path d="M860 300 C820 380 900 430 840 520" stroke="#4fc3f7" strokeWidth="18" fill="none" strokeLinecap="round" />
        {spots.map(([x, y, k], i) => (
          <g key={i} transform={`translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(0.8 + k * 0.6).toFixed(2)})`}>
            <ellipse cy="22" rx="26" ry="8" fill="#000" opacity=".14" />
            <rect x="-4" y="6" width="8" height="16" rx="3" fill="#7b5a3c" />
            <path d="M-26 10 C-30 -30 -12 -46 0 -46 C12 -46 30 -30 26 10 Z" fill="#3fae49" />
            <path d="M-14 -4 C-16 -26 -6 -38 2 -38 C-4 -30 -6 -16 -4 -2 Z" fill="#8ee26b" />
          </g>
        ))}
      </>
    );
  } else if (id === "forge") {
    terrain = (
      <>
        <g stroke="#cbbd9d" strokeWidth="14" strokeLinecap="round" opacity=".8">
          <path d="M120 300 H1080 M120 480 H1080 M360 90 V680 M640 90 V680 M900 90 V680" />
        </g>
        {spots.map(([x, y, k], i) => {
          const w = 34 + k * 26;
          const h = 30 + ((i * 37) % 60);
          const c = ["#5a8fc4", "#7fa6c9", "#3b6ea8", "#e07a4a", "#93b8d6"][i % 5]!;
          return (
            <g key={i} transform={`translate(${x.toFixed(0)} ${y.toFixed(0)})`}>
              <ellipse cy="4" rx={w * 0.7} ry="8" fill="#000" opacity=".14" />
              <rect x={-w / 2} y={-h} width={w} height={h} rx="4" fill={c} />
              <rect x={-w / 2} y={-h} width={w} height="8" rx="3" fill="#fff" opacity=".35" />
              <rect x={w / 6} y={-h} width={w / 3} height={h} fill="#000" opacity=".1" />
            </g>
          );
        })}
        {[[220, 600], [980, 560], [520, 160]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="30" fill="#7fd06b" />
        ))}
      </>
    );
  } else {
    terrain = (
      <>
        {spots.map(([x, y, k], i) => {
          const s = 0.8 + k * 0.9;
          return (
            <g key={i} transform={`translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${s.toFixed(2)})`}>
              <ellipse cy="4" rx="40" ry="9" fill="#000" opacity=".14" />
              <path d="M-40 4 L-6 -58 L40 4 Z" fill="#8d97a8" />
              <path d="M-6 -58 L40 4 H6 Z" fill="#6f7a8d" />
              <path d="M-18 -36 L-6 -58 L8 -34 L0 -40 L-8 -30 Z" fill="#fff" />
            </g>
          );
        })}
        <ellipse cx="330" cy="560" rx="80" ry="36" fill="#9fdcf5" />
      </>
    );
  }

  return (
    <g>
      <Cliff d={d} />
      <path d={d} fill={land.top} />
      <clipPath id={clip}>
        <path d={d} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {/* darker hollows on the top, so it reads as ground and not a flat sheet */}
        <path d={outline(420, 300, 220, 120, land.seed + 3, 14)} fill={land.dark} opacity=".5" />
        <path d={outline(800, 520, 260, 110, land.seed + 5, 14)} fill={land.dark} opacity=".5" />
        {terrain}
      </g>
    </g>
  );
}

/** A small island with its own cliff, to fill the sea between the zones. */
export function Islet({ x, y, s = 1, kind = "green" }: { x: number; y: number; s?: number; kind?: "green" | "sand" | "ice" | "rock" }) {
  const d = outline(0, 0, 70, 40, Math.round(x + y), 12);
  const top = { green: "#86d957", sand: "#ecd59a", ice: "#e6f6ff", rock: "#5d6170" }[kind];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={d} fill={DEEP.glow} opacity=".3" transform="translate(0 30) scale(1.1)" />
      <path d={d} fill={kind === "ice" ? "#8fc9e8" : "#8e4a2b"} transform="translate(0 24)" />
      <path d={d} fill={kind === "ice" ? "#b9e2f5" : "#c0713f"} transform="translate(0 12)" />
      <path d={d} fill={top} />
      {kind === "green" ? (
        <g>
          <path d="M-20 4 C-24 -26 -8 -36 0 -36 C8 -36 24 -26 20 4 Z" fill="#3fae49" />
          <path d="M14 8 C12 -12 22 -20 28 -20 C34 -20 44 -12 40 8 Z" fill="#2f9a3e" />
        </g>
      ) : kind === "sand" ? (
        <path d="M0 0 C4 -24 0 -40 -6 -54 M-6 -54 c-18 -4 -30 2 -36 10 M-6 -54 c18 -6 30 0 36 8" stroke="#3a9a4a" strokeWidth="6" fill="none" strokeLinecap="round" />
      ) : kind === "rock" ? (
        <path d="M-30 4 L-6 -40 L26 4 Z" fill="#3e414c" />
      ) : null}
    </g>
  );
}

/** The volcano far off at the top of the world: scenery only, it is no side of competencies. */
export function Volcano({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const d = outline(0, 0, 220, 90, 91, 18);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={d} fill="#2b2d38" transform="translate(0 30)" />
      <path d={d} fill="#4a4d5c" />
      <path d="M-170 20 L-40 -150 L40 -150 L170 20 Z" fill="#5d6170" />
      <path d="M0 -150 L40 -150 L170 20 L60 20 Z" fill="#454856" />
      <path d="M-40 -150 Q0 -136 40 -150 Q0 -160 -40 -150 Z" fill="#ff7a2e" />
      <path d="M-10 -146 L-30 -70 L-60 10 M14 -146 L30 -90 L80 4 M0 -146 L4 -60" stroke="#ff6a1a" strokeWidth="7" fill="none" strokeLinecap="round" />
      <g fill="#8a8d99" opacity=".7">
        <circle cx="10" cy="-190" r="26" />
        <circle cx="40" cy="-220" r="34" />
        <circle cx="80" cy="-250" r="40" />
      </g>
    </g>
  );
}

/** A sea serpent swimming between the islands. */
export function Serpent({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-120 40 C-80 -10 -40 60 0 20 C30 -10 50 10 70 -10" stroke="#e05a3a" strokeWidth="16" fill="none" strokeLinecap="round" />
      <path d="M-120 40 C-80 -10 -40 60 0 20 C30 -10 50 10 70 -10" stroke="#ffc94a" strokeWidth="16" strokeDasharray="10 14" fill="none" strokeLinecap="round" />
      <circle cx="80" cy="-16" r="20" fill="#e05a3a" />
      <circle cx="86" cy="-20" r="6" fill="#fff" />
      <circle cx="88" cy="-20" r="3" fill="#1b1f2a" />
    </g>
  );
}

/** A few soft clouds drifting low over the sea. */
export function Clouds({ spots }: { spots: [number, number, number][] }) {
  return (
    <g fill="#fff">
      {spots.map(([x, y, s]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`} opacity=".9">
          <ellipse cy="16" rx="58" ry="10" fill="#0b2a4f" opacity=".18" />
          <ellipse rx="50" ry="18" />
          <circle cx="-18" cy="-8" r="18" />
          <circle cx="14" cy="-14" r="22" />
        </g>
      ))}
    </g>
  );
}
