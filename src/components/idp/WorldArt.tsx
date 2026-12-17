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
function outline(cx: number, cy: number, rx: number, ry: number, seed: number, n = 26, least = 0.8) {
  const r = seeded(seed);
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = least + r() * (1 - least);
    const step = i % 3 === 0 ? 1 - (1 - least) * 0.35 : 1;
    pts.push(`${(cx + Math.cos(a) * rx * k * step).toFixed(1)} ${(cy + Math.sin(a) * ry * k * step).toFixed(1)}`);
  }
  return `M${pts.join(" L")} Z`;
}

const LAND: Record<Biome["id"], { top: string; dark: string; seed: number }> = {
  forest: { top: "#86d957", dark: "#5fbf3c", seed: 11 },
  forge: { top: "#f2fbff", dark: "#d4ecfa", seed: 23 },
  peaks: { top: "#f6dc9a", dark: "#eccb7c", seed: 37 },
};

/** Earth under the grass: a thick cliff in bands, then the sea's light round the foot. */
function Cliff({ d, depth = 64, ice, sand }: { d: string; depth?: number; ice?: boolean; sand?: boolean }) {
  const c = ice ? ["#3f86c2", "#5ea9d9", "#8fcbef", "#d9f0fc"] : sand ? ["#8e4a2b", "#b8673a", "#d9934f", "#f0cf86"] : ["#6e3a22", "#9b5530", "#c0713f", "#e2c27c"];
  return (
    <>
      <path d={d} fill={DEEP.glow} opacity=".35" transform={`translate(0 ${depth + 10}) translate(600 400) scale(1.05) translate(-600 -400)`} />
      <path d={d} fill={c[0]} transform={`translate(0 ${depth})`} />
      <path d={d} fill={c[1]} transform={`translate(0 ${depth * 0.66})`} />
      <path d={d} fill={c[2]} transform={`translate(0 ${depth * 0.33})`} />
      <path d={d} fill={c[3]} transform="translate(0 8)" />
    </>
  );
}

/** One side of competencies as its island, terrain and all. */
export function ZoneIsland({ id }: { id: Biome["id"] }) {
  const clip = useId();
  const land = LAND[id];
  const d = outline(600, 380, 585, 335, land.seed, 26, 0.92);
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
    // the ice island: cracked floes, a frozen lake, ice crystals and pines under snow
    terrain = (
      <>
        <ellipse cx="380" cy="520" rx="150" ry="62" fill="#9fdcf5" />
        <ellipse cx="380" cy="512" rx="126" ry="46" fill="#c6ecfb" />
        <g stroke="#b5dcf2" strokeWidth="5" fill="none" strokeLinecap="round">
          <path d="M160 260 L260 300 L300 380 M700 180 L760 260 L880 280 M820 520 L900 600 M560 640 L640 600 L700 660" />
        </g>
        {spots.map(([x, y, k], i) =>
          i % 3 === 0 ? (
            <g key={i} transform={`translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(0.7 + k * 0.6).toFixed(2)})`}>
              <ellipse cy="4" rx="26" ry="7" fill="#000" opacity=".1" />
              <path d="M-16 4 L-10 -40 L0 -54 L10 -40 L16 4 Z" fill="#bfe6fb" />
              <path d="M0 -54 L10 -40 L16 4 H0 Z" fill="#8fcbef" />
            </g>
          ) : (
            <g key={i} transform={`translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(0.8 + k * 0.5).toFixed(2)})`}>
              <ellipse cy="20" rx="22" ry="7" fill="#000" opacity=".12" />
              <rect x="-3" y="6" width="6" height="14" fill="#7b5a3c" />
              <path d="M0 -40 L22 10 H-22 Z" fill="#3e9a6a" />
              <path d="M0 -40 L11 -16 Q0 -12 -11 -16 Z M-14 -4 Q0 2 14 -4 L18 6 Q0 12 -18 6 Z" fill="#fff" />
            </g>
          ),
        )}
      </>
    );
  } else {
    // the desert island: dunes, an oasis, palms and small far pyramids; the landmarks stand among them
    const pyr = (x: number, y: number, k: number) => (
      <g key={`py${x}`} transform={`translate(${x} ${y}) scale(${k})`}>
        <ellipse cx="14" cy="4" rx="60" ry="9" fill="#000" opacity=".1" />
        <path d="M-50 0 L0 -68 L50 0 Z" fill="#f2c46b" />
        <path d="M0 -68 L50 0 H10 Z" fill="#d49a42" />
      </g>
    );
    terrain = (
      <>
        <g fill="#eccb7c">
          <path d="M120 300 C200 250 280 252 360 300 Z M700 200 C780 160 860 164 940 210 Z M560 620 C650 570 760 572 840 624 Z M180 560 C240 526 300 528 350 560 Z" />
        </g>
        <ellipse cx="900" cy="470" rx="120" ry="44" fill="#4fc3f7" />
        <ellipse cx="900" cy="464" rx="98" ry="30" fill="#8fdcfb" />
        {pyr(230, 250, 1.3)}
        {pyr(1000, 300, 0.8)}
        {/* fewer things, of mixed sizes: a few big palms, small cacti between */}
        {spots.filter((_, i) => i % 4 === 0).map(([x, y, k], i) =>
          i % 3 === 0 ? (
            <g key={i} transform={`translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(0.7 + k * 0.5).toFixed(2)})`}>
              <ellipse cy="2" rx="16" ry="5" fill="#000" opacity=".1" />
              <path d="M-4 0 V-30 M-4 -18 H-14 V-26 M-4 -12 H6 V-22" stroke="#4f9a4a" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          ) : (
            <g key={i} transform={`translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(0.7 + k * 0.7).toFixed(2)})`}>
              <ellipse cy="2" rx="22" ry="6" fill="#000" opacity=".1" />
              <path d="M0 0 C2 -20 -2 -36 5 -54" stroke="#9b6a3a" strokeWidth="6" fill="none" strokeLinecap="round" />
              <path d="M5 -54 c-16 -5 -26 3 -30 10 M5 -54 c16 -6 26 0 30 6 M5 -54 c-5 -14 -18 -18 -26 -14 M5 -54 c8 -13 21 -13 26 -8" stroke="#3a9a4a" strokeWidth="7" fill="none" strokeLinecap="round" />
            </g>
          ),
        )}
      </>
    );
  }

  return (
    <g>
      <Cliff d={d} ice={id === "forge"} sand={id === "peaks"} />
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

/** A desert island far off: dunes, two pyramids, a sphinx and an oasis. Scenery only. */
export function Desert({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const d = outline(0, 0, 260, 110, 77, 20);
  const pyramid = (px: number, py: number, k: number) => (
    <g transform={`translate(${px} ${py}) scale(${k})`}>
      <ellipse cx="18" cy="4" rx="80" ry="12" fill="#000" opacity=".12" />
      <path d="M-70 0 L0 -96 L70 0 Z" fill="#f2c46b" />
      <path d="M0 -96 L70 0 H14 Z" fill="#d49a42" />
      <g stroke="#c58a38" strokeWidth="2" opacity=".5">
        <path d="M-52 -24 H-8 M-36 -48 H-6 M-20 -72 H-4" />
      </g>
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d={d} fill={DEEP.glow} opacity=".35" transform="translate(0 46) scale(1.06)" />
      <path d={d} fill="#8e4a2b" transform="translate(0 38)" />
      <path d={d} fill="#b8673a" transform="translate(0 24)" />
      <path d={d} fill="#d9934f" transform="translate(0 10)" />
      <path d={d} fill="#f6dc9a" />
      {/* dunes */}
      <path d="M-220 10 C-160 -26 -110 -24 -60 6 Z M70 30 C130 -6 190 -4 230 24 Z" fill="#eccb7c" />
      {/* the oasis */}
      <ellipse cx="150" cy="-30" rx="42" ry="16" fill="#4fc3f7" />
      <ellipse cx="150" cy="-33" rx="32" ry="10" fill="#8fdcfb" />
      <path d="M186 -34 C190 -60 184 -76 178 -88 M178 -88 c-16 -4 -26 2 -32 8 M178 -88 c16 -6 26 0 32 6 M178 -88 c-6 -14 -18 -18 -26 -16" stroke="#3a9a4a" strokeWidth="6" fill="none" strokeLinecap="round" />
      {pyramid(-20, -30, 1.35)}
      {pyramid(-120, 20, 1.8)}
      {/* the sphinx, lying on its paws and facing the sea */}
      <g transform="translate(70 20)">
        <ellipse cx="0" cy="6" rx="64" ry="9" fill="#000" opacity=".12" />
        <path d="M-56 4 C-56 -20 -30 -30 0 -30 L30 -30 L34 4 Z" fill="#e0b25e" />
        <path d="M30 -10 H62 V4 H30 Z" fill="#d6a552" />
        <path d="M18 -30 C18 -66 54 -66 54 -30 Z" fill="#3c6fb8" />
        <path d="M24 -30 C24 -58 48 -58 48 -30 Z" fill="#e8bd68" />
        <g stroke="#f2d27c" strokeWidth="3">
          <path d="M20 -44 H24 M48 -44 H52 M19 -36 H24 M48 -36 H53" />
        </g>
        <circle cx="31" cy="-44" r="2.5" fill="#5a3b18" />
        <circle cx="41" cy="-44" r="2.5" fill="#5a3b18" />
        <path d="M-56 -6 C-70 -10 -76 -2 -70 4" stroke="#d6a552" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    </g>
  );
}

/** A sea turtle swimming just under the surface, with its shadow and ripples. */
export function Turtle({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) rotate(-18)`}>
      <ellipse cx="10" cy="18" rx="70" ry="30" fill="#0b2a4f" opacity=".28" />
      <g fill="none" stroke="#bfe6ff" strokeWidth="3" opacity=".7" strokeLinecap="round">
        <path d="M-96 -6 C-80 -30 -60 -40 -40 -44" />
        <path d="M-104 16 C-92 0 -80 -8 -66 -12" />
      </g>
      {/* flippers, then the shell, then the head */}
      <path d="M-30 -24 C-60 -60 -20 -66 -6 -30 Z M-30 24 C-60 60 -20 66 -6 30 Z" fill="#5fae6a" />
      <path d="M30 -20 C50 -48 70 -36 40 -12 Z M30 20 C50 48 70 36 40 12 Z" fill="#5fae6a" />
      <ellipse cx="68" cy="0" rx="20" ry="15" fill="#7cc487" />
      <circle cx="76" cy="-5" r="3" fill="#1b2a1f" />
      <ellipse cx="0" cy="0" rx="50" ry="38" fill="#3f8a4c" />
      <ellipse cx="-4" cy="-4" rx="44" ry="32" fill="#5aa760" />
      <g fill="#7fc47f" stroke="#3f8a4c" strokeWidth="3">
        <path d="M-10 -18 L8 -18 L16 0 L8 18 L-10 18 L-18 0 Z" />
        <path d="M-30 -24 L-16 -20 L-20 -4 L-36 -8 Z" />
        <path d="M-30 24 L-16 20 L-20 4 L-36 8 Z" />
        <path d="M24 -22 L12 -20 L18 -4 L32 -8 Z" />
        <path d="M24 22 L12 20 L18 4 L32 8 Z" />
      </g>
      <ellipse cx="-14" cy="-16" rx="16" ry="7" fill="#fff" opacity=".25" />
    </g>
  );
}

/** A small round island for a handful of courses, without paths: open grass and a few trees round the edge. */
export function SmallIsland({ tone }: { tone: "meadow" | "garden" }) {
  const d = outline(300, 190, 280, 150, tone === "meadow" ? 61 : 83, 18);
  const top = tone === "meadow" ? "#a7e06b" : "#86d6a0";
  const trees: [number, number][] = [[70, 150], [100, 260], [520, 140], [540, 230], [300, 60], [180, 70], [430, 300]];
  return (
    <g>
      <Cliff d={d} depth={44} />
      <path d={d} fill={top} />
      <path d={outline(300, 200, 190, 90, 5, 12)} fill="#000" opacity=".05" />
      {trees.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${0.8 + (i % 3) * 0.15})`}>
          <ellipse cy="20" rx="24" ry="7" fill="#000" opacity=".14" />
          <rect x="-4" y="4" width="8" height="16" rx="3" fill="#7b5a3c" />
          {tone === "meadow" ? (
            <path d="M-24 8 C-28 -28 -10 -42 0 -42 C10 -42 28 -28 24 8 Z" fill="#3fae49" />
          ) : (
            <g>
              <circle cy="-14" r="24" fill="#3fae49" />
              {[[-10, -22], [8, -10], [10, -28]].map(([fx, fy]) => (
                <circle key={`${fx}`} cx={fx} cy={fy} r="5" fill={["#ff8fab", "#ffd166", "#fff"][(i + fx) % 3 === 0 ? 0 : 1]} />
              ))}
            </g>
          )}
        </g>
      ))}
    </g>
  );
}

/**
 * A big wooden ship: where the courses the manager assigned are carried
 * (owner, 2026-12-18). Drawn in a 600 x 380 box; its deck runs about from
 * 18% to 82% across, at 46% to 62% down, where the course pins stand.
 */
export function Ship() {
  const plank = "#8a5333";
  return (
    <g>
      <ellipse cx="300" cy="330" rx="280" ry="34" fill="#0b2a4f" opacity=".3" />
      <path d="M10 320 q30 -14 60 0 M520 322 q30 -14 60 0" stroke="#bfe6ff" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".7" />
      {/* masts and sails behind the deck */}
      <path d="M210 230 V40 M400 230 V70" stroke="#5b3a24" strokeWidth="10" strokeLinecap="round" />
      <path d="M120 60 Q210 40 300 60 L292 170 Q210 150 128 170 Z" fill="#f6eedd" />
      <path d="M210 52 Q258 56 300 60 L292 170 Q250 160 210 158 Z" fill="#e4d6b8" />
      <path d="M330 90 Q400 74 470 90 L462 180 Q400 166 338 180 Z" fill="#f6eedd" />
      <path d="M400 84 Q436 86 470 90 L462 180 Q430 172 400 170 Z" fill="#e4d6b8" />
      <circle cx="210" cy="110" r="22" fill="#1667a6" opacity=".85" />
      <path d="M210 40 L254 26 L210 14 Z" fill="#ff6b4a" />
      {/* the hull, planked, with a raised stern */}
      <path d="M30 210 H570 L540 300 Q300 330 70 300 Z" fill={plank} />
      <path d="M30 210 H570 L562 232 H38 Z" fill="#a8693d" />
      <g stroke="#6e3a22" strokeWidth="4" opacity=".7">
        <path d="M44 250 H556 M56 276 H546" />
      </g>
      <path d="M460 170 H580 V214 H460 Z" fill="#9b6238" />
      <path d="M460 170 H580 V180 H460 Z" fill="#c0844e" />
      {[90, 160, 230, 300, 370, 440, 510].map((x) => (
        <circle key={x} cx={x} cy="262" r="9" fill="#3a2414" />
      ))}
      {/* the deck itself, light planks */}
      <path d="M50 178 H470 V212 H40 Z" fill="#d9a066" />
      <g stroke="#b97f48" strokeWidth="2">
        <path d="M60 190 H470 M54 202 H470" />
      </g>
      <path d="M30 206 Q20 190 10 196" stroke="#5b3a24" strokeWidth="10" strokeLinecap="round" fill="none" />
    </g>
  );
}

/**
 * The island of courses a person took up of their own accord: a relaxed
 * beach in the manner of Hawaii (owner, 2026-12-18), with coconut palms, an
 * umbrella, a deckchair and a hammock. Drawn in a 600 x 380 box.
 */
export function BeachIsland() {
  const d = outline(300, 190, 285, 150, 83, 18, 0.9);
  const palm = (x: number, y: number, lean: number, k = 1) => (
    <g key={`${x}`} transform={`translate(${x} ${y}) scale(${k})`}>
      <ellipse cx={lean * 0.6} cy="4" rx="40" ry="9" fill="#000" opacity=".12" />
      <path d={`M0 0 C${lean * 0.2} -40 ${lean * 0.6} -80 ${lean} -120`} stroke="#9b6b3f" strokeWidth="9" fill="none" strokeLinecap="round" />
      <g transform={`translate(${lean} -120)`} strokeLinecap="round" fill="none">
        <path d="M0 0 c-30 -6 -54 6 -64 22 M0 0 c32 -8 56 4 66 20 M0 0 c-14 -26 -40 -32 -56 -28 M0 0 c16 -26 42 -30 58 -24 M0 0 c-4 -22 4 -40 12 -48" stroke="#2f9a4a" strokeWidth="13" />
        <circle cx="-6" cy="8" r="7" fill="#7a4a2c" />
        <circle cx="7" cy="9" r="7" fill="#6b3f24" />
      </g>
    </g>
  );
  return (
    <g>
      <Cliff d={d} depth={40} />
      <path d={d} fill="#f6df9e" />
      <path d={outline(330, 150, 170, 80, 19, 14, 0.85)} fill="#8fd36a" />
      {/* the water lapping at the beach */}
      <path d="M40 250 C120 300 220 320 300 322 C400 322 480 300 560 250" stroke="#bfe9ff" strokeWidth="8" fill="none" strokeLinecap="round" opacity=".8" />
      {/* a hammock between two palms */}
      <path d="M402 150 Q440 186 478 150" stroke="#ff8a5c" strokeWidth="9" fill="none" strokeLinecap="round" />
      {palm(400, 150, -18, 0.9)}
      {palm(480, 150, 22, 0.85)}
      {palm(120, 140, -24, 1.05)}
      {palm(250, 96, 14, 0.8)}
      {/* an umbrella and a deckchair on the sand */}
      <g transform="translate(150 262)">
        <ellipse cx="10" cy="4" rx="46" ry="9" fill="#000" opacity=".12" />
        <path d="M0 0 V-66" stroke="#7b5a3c" strokeWidth="4" />
        <path d="M-50 -60 Q0 -104 50 -60 Z" fill="#ff6b4a" />
        <path d="M-17 -60 Q0 -104 17 -60 Z" fill="#fff" />
        <path d="M18 -2 L52 -2 L64 -26" stroke="#2a8fc7" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g transform="translate(470 266)">
        <path d="M-26 0 L22 0 L34 -24" stroke="#ffb020" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="-34" cy="-6" r="8" fill="#ff8fab" />
      </g>
    </g>
  );
}

/** One arm of a kraken rising out of the sea beside the ship, curling at the tip; it sways from its base. */
function Arm({ x, y, s = 1, flip = false, delay = 0 }: { x: number; y: number; s?: number; flip?: boolean; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <g className="kraken-sway sea-svg-anim" style={{ animationDelay: `${delay}s` }}>
        <path d="M-16 0 C-22 -50 -2 -90 -18 -130 C-28 -156 -8 -176 12 -168 C26 -162 24 -144 10 -146 C-2 -148 0 -134 6 -124 C22 -92 14 -48 16 0 Z" fill="#d8443a" />
        <path d="M-4 0 C-8 -46 8 -88 -4 -124" stroke="#f07a6a" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".7" />
        {[-20, -44, -68, -92].map((cy, i) => (
          <circle key={i} cx={10 - i * 2} cy={cy} r={4.5 - i * 0.6} fill="#ffd2c8" />
        ))}
      </g>
      <ellipse cx="0" cy="2" rx="30" ry="7" fill="#fff" opacity=".55" />
    </g>
  );
}

/** A kraken's arms round the manager's ship: two in front, one behind (drawn first). */
export function KrakenArms({ behind = false }: { behind?: boolean }) {
  return behind ? (
    <Arm x={470} y={250} s={1.1} flip delay={-1.6} />
  ) : (
    <>
      <Arm x={120} y={335} s={1.35} delay={0} />
      <Arm x={560} y={325} s={1.2} flip delay={-2.4} />
    </>
  );
}
