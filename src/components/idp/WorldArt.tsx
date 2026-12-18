import { useId, type ReactNode } from "react";
import type { Biome } from "./biomes";

/*
 * The world seen from above, drawn like a game world map (owner, 2026-12-18):
 * a deep sea, and each side of competencies a chunky island of its own
 * terrain, cut out of the sea with a thick earth cliff and a jagged edge.
 * Everything is drawn in a 1200 x 760 box, the same box the landmarks are
 * placed in (`places.ts`), so they always stand on land.
 */

export const DEEP = { sea: "#2259c9", far: "#123a94", wave: "#5b8fe8", glow: "#3d74d8", sky: "#7cbcf0", skyHigh: "#4f9de6" };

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

/** A smooth, rounded outline round a centre: soft curves through a ring of points (owner, 2026-12-18: flat travel-poster islands). */
export function blob(cx: number, cy: number, rx: number, ry: number, seed: number, n = 12, wob = 0.08) {
  const r = seeded(seed);
  const p: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 - wob + r() * wob * 2;
    p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  const at = (i: number) => p[(i + n) % n]!;
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(at(0)[0])} ${f(at(0)[1])}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d} Z`;
}

/**
 * A slab of land seen from above at an angle: ripples in the sea round it, its
 * side in one shade darkening downwards, and the top over it, each a soft
 * gradient with no outline.
 */
export function Slab({
  d,
  c,
  depth,
  side,
  top,
  ripple = true,
}: {
  d: string;
  /** centre and half height of the outline, for the ripples and the side's shading */
  c: [number, number, number];
  depth: number;
  side: [string, string];
  top: [string, string];
  ripple?: boolean;
}) {
  const id = useId();
  const [cx, cy, ry] = c;
  const grow = (k: number, dy: number) => `translate(0 ${dy}) translate(${cx} ${cy}) scale(${k}) translate(${-cx} ${-cy})`;
  return (
    <>
      <defs>
        <linearGradient id={`${id}s`} gradientUnits="userSpaceOnUse" x1="0" y1={cy + ry * 0.2} x2="0" y2={cy + ry + depth}>
          <stop offset="0" stopColor={side[0]} />
          <stop offset="1" stopColor={side[1]} />
        </linearGradient>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2=".6" y2="1">
          <stop offset="0" stopColor={top[0]} />
          <stop offset="1" stopColor={top[1]} />
        </linearGradient>
      </defs>
      {ripple ? (
        <g fill="none" stroke="#8db8f2" strokeLinecap="round">
          <path d={d} strokeWidth="5" opacity=".5" strokeDasharray="160 70" transform={grow(1.05, depth)} />
          <path d={d} strokeWidth="4" opacity=".28" strokeDasharray="90 120" transform={grow(1.1, depth + 6)} />
        </g>
      ) : null}
      <path d={d} fill="#123a94" opacity=".3" transform={grow(1.01, depth + 10)} />
      {Array.from({ length: 6 }, (_, i) => (
        <path key={i} d={d} fill={`url(#${id}s)`} transform={`translate(0 ${(depth * (6 - i)) / 6})`} />
      ))}
      <path d={d} fill={`url(#${id}t)`} />
    </>
  );
}

/** A round leafy tree, flat: a canopy with its light side, a trunk and a soft shadow. */
function RoundTree({ x, y, k = 1, tone = ["#3c9a4c", "#62bd5b"] }: { x: number; y: number; k?: number; tone?: [string, string] }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <ellipse cx="6" cy="2" rx="22" ry="6" fill="#1d5a2c" opacity=".18" />
      <rect x="-3.5" y="-18" width="7" height="20" rx="3" fill="#7a5236" />
      <ellipse cy="-36" rx="20" ry="26" fill={tone[0]} />
      <path d="M-20 -36 C-20 -52 -10 -62 0 -62 C-6 -54 -9 -42 -8 -26 C-14 -28 -20 -31 -20 -36 Z" fill={tone[1]} />
    </g>
  );
}

/** A fir, flat, with snow on its tiers when it stands on the ice. */
function Fir({ x, y, k = 1, snow = false }: { x: number; y: number; k?: number; snow?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <ellipse cx="6" cy="2" rx="18" ry="5" fill="#1d4a5a" opacity=".16" />
      <rect x="-3" y="-12" width="6" height="14" fill="#6b4a32" />
      <path d="M0 -64 L18 -30 H10 L24 -8 H-24 L-10 -30 H-18 Z" fill="#2f8a52" />
      <path d="M0 -64 L18 -30 H10 L24 -8 H0 Z" fill="#257446" />
      {snow ? <path d="M0 -64 L9 -47 Q0 -43 -9 -47 Z M-14 -28 Q0 -22 14 -28 L17 -22 Q0 -15 -17 -22 Z" fill="#fff" /> : null}
    </g>
  );
}

/** A coconut palm, flat: a curved trunk and five leaves. */
export function Palm({ x, y, k = 1, lean = 1 }: { x: number; y: number; k?: number; lean?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k * lean} ${k})`}>
      <ellipse cx="10" cy="2" rx="26" ry="6" fill="#7a3d12" opacity=".16" />
      <path d="M0 0 C2 -30 6 -56 16 -82" stroke="#8a5a34" strokeWidth="7" fill="none" strokeLinecap="round" />
      <g transform="translate(16 -82)">
        {[-160, -118, -70, -28, 12].map((a, i) => (
          <path key={a} d="M0 0 Q26 -16 56 -2 Q28 -4 0 0 Z" fill={i % 2 ? "#2f9a55" : "#3fb062"} transform={`rotate(${a})`} />
        ))}
        <circle cx="-3" cy="4" r="4.5" fill="#7a4a2c" />
        <circle cx="5" cy="5" r="4.5" fill="#6b3f24" />
      </g>
    </g>
  );
}

/** One side of competencies as its island, terrain and all, in the manner of a flat travel poster. */
export function ZoneIsland({ id }: { id: Biome["id"] }) {
  const clip = useId();
  if (id === "forest") {
    const sand = blob(600, 362, 575, 318, 11);
    const grass = blob(600, 350, 545, 296, 11);
    return (
      <g>
        <Slab d={sand} c={[600, 362, 318]} depth={46} side={["#e9c98a", "#c99856"]} top={["#f8e2a8", "#efd08c"]} />
        <path d={grass} fill="#4faa48" transform="translate(0 8)" />
        <path d={grass} fill={`url(#${clip}g)`} />
        <defs>
          <linearGradient id={`${clip}g`} x1="0" y1="0" x2=".5" y2="1">
            <stop offset="0" stopColor="#86d35f" />
            <stop offset="1" stopColor="#58b24d" />
          </linearGradient>
          <clipPath id={clip}>
            <path d={grass} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clip})`}>
          {/* rolling hills at the back */}
          <path d="M200 330 Q380 70 620 170 Q820 70 1040 320 Z" fill="#3f9b48" />
          <path d="M240 330 Q420 150 600 230 Q780 160 960 330 Z" fill="#56b252" />
          <path d="M520 220 Q600 196 700 214" stroke="#79c860" strokeWidth="10" fill="none" strokeLinecap="round" opacity=".7" />
          {/* a pale path winding through */}
          <path d="M140 660 C320 600 470 640 600 560 S860 430 1060 400" stroke="#c4e69a" strokeWidth="20" fill="none" strokeLinecap="round" opacity=".85" />
        </g>
        {/* a cottage with its fence on the hill */}
        <g transform="translate(880 196)">
          <ellipse cx="8" cy="40" rx="62" ry="10" fill="#1d5a2c" opacity=".16" />
          <path d="M-40 0 H34 V38 H-40 Z" fill="#f5e6cc" />
          <path d="M34 0 L54 -8 V30 L34 38 Z" fill="#dcc7a4" />
          <path d="M-48 2 L-4 -30 L42 2 Z" fill="#cf5a3f" />
          <path d="M-4 -30 L42 2 L62 -6 L18 -38 Z" fill="#a94530" />
          <rect x="-12" y="14" width="14" height="24" fill="#8a5a34" />
          <rect x="12" y="10" width="14" height="12" fill="#7fb6e8" />
          <path d="M-110 36 H-60 M-110 26 H-60" stroke="#a8784c" strokeWidth="4" />
          {[-108, -94, -80, -66].map((fx) => (
            <rect key={fx} x={fx} y="18" width="5" height="24" fill="#8a5a34" />
          ))}
        </g>
        {/* a little bridge over the brook at the back */}
        <g transform="translate(360 268)">
          <path d="M-30 6 Q0 -18 30 6" stroke="#8a5a34" strokeWidth="9" fill="none" strokeLinecap="round" />
          <path d="M-30 -6 Q0 -30 30 -6" stroke="#a8784c" strokeWidth="4" fill="none" />
        </g>
        {[
          [150, 330, 1.1, 0], [250, 250, 1, 1], [330, 190, 1.2, 0], [440, 150, 1, 1], [690, 150, 1.1, 0], [770, 170, 0.9, 1],
          [1010, 240, 1.1, 0], [1090, 330, 1, 1], [110, 470, 1, 1], [1110, 480, 1.1, 0], [190, 610, 1.1, 0], [1040, 610, 1, 1],
          [360, 690, 0.9, 1], [800, 690, 1, 0], [960, 660, 0.9, 0],
        ].map(([x, y, k, fir], i) =>
          fir ? <Fir key={i} x={x!} y={y!} k={k} /> : <RoundTree key={i} x={x!} y={y!} k={k} tone={i % 3 ? ["#3c9a4c", "#62bd5b"] : ["#2f8a44", "#4fae52"]} />,
        )}
      </g>
    );
  }

  if (id === "forge") {
    const ice = blob(600, 362, 570, 314, 23, 14, 0.1);
    const floe = (x: number, y: number, k: number, seed: number) => (
      <g key={seed} transform={`translate(${x} ${y}) scale(${k})`}>
        <Slab d={blob(0, 0, 40, 20, seed, 8, 0.15)} c={[0, 0, 20]} depth={10} side={["#a9d6f4", "#5d9fd8"]} top={["#ffffff", "#e4f1fb"]} ripple={false} />
      </g>
    );
    return (
      <g>
        <Slab d={ice} c={[600, 362, 314]} depth={46} side={["#a3d2f2", "#4a8fd2"]} top={["#ffffff", "#deedf9"]} />
        {floe(150, 708, 1.1, 3)}
        {floe(1010, 720, 0.9, 5)}
        {floe(1110, 680, 0.6, 7)}
        <defs>
          <clipPath id={clip}>
            <path d={ice} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clip})`}>
          <path d="M420 520 L520 560 L560 640 M760 470 L860 520 L940 500 M260 420 L330 470" stroke="#cfe3f4" strokeWidth="5" fill="none" strokeLinecap="round" />
          <ellipse cx="380" cy="600" rx="120" ry="40" fill="#bfe1f7" />
          <ellipse cx="380" cy="594" rx="100" ry="28" fill="#d8eefb" />
        </g>
        {/* snowy mountains standing up at the back */}
        <g>
          <path d="M520 300 L660 110 L800 300 Z" fill="#7aa6de" />
          <path d="M660 110 L800 300 H690 Z" fill="#5b8bcf" />
          <path d="M660 110 L628 154 L648 148 L664 164 L684 142 L694 146 Z" fill="#fff" />
          <path d="M640 300 L830 30 L1020 300 Z" fill="#5f90d4" />
          <path d="M830 30 L1020 300 H880 Z" fill="#4373bd" />
          <path d="M830 30 L782 98 L812 90 L836 114 L862 88 L880 96 Z" fill="#fff" />
          <path d="M900 310 L1030 140 L1150 320 Z" fill="#7aa6de" />
          <path d="M1030 140 L1150 320 H1060 Z" fill="#5b8bcf" />
          <path d="M1030 140 L1002 178 L1022 172 L1036 188 L1054 168 L1062 172 Z" fill="#fff" />
        </g>
        {/* an igloo and a lighthouse on the shore */}
        <g transform="translate(330 250)">
          <ellipse cx="6" cy="4" rx="54" ry="10" fill="#4a7fb8" opacity=".18" />
          <path d="M-46 0 A46 42 0 0 1 46 0 Z" fill="#eef6fc" />
          <path d="M0 -42 A46 42 0 0 1 46 0 H10 Q8 -30 0 -42 Z" fill="#d3e7f6" />
          <path d="M-34 -14 H34 M-42 -2 H42 M-20 -34 H20" stroke="#c4dcef" strokeWidth="3" />
          <path d="M-14 0 V-12 A14 14 0 0 1 14 -12 V0 Z" fill="#6f9cc8" />
        </g>
        <g transform="translate(150 300)">
          <ellipse cx="8" cy="2" rx="30" ry="7" fill="#4a7fb8" opacity=".2" />
          <path d="M-16 0 L-11 -86 H11 L16 0 Z" fill="#fff" />
          <path d="M-14 -24 H14 L15 -10 H-15 Z M-12 -58 H12 L13 -44 H-13 Z" fill="#e0483c" />
          <rect x="-12" y="-104" width="24" height="18" rx="3" fill="#ffd36b" />
          <path d="M-16 -104 L0 -122 L16 -104 Z" fill="#e0483c" />
          <path d="M5 -86 L11 -86 L16 0 H8 Z" fill="#000" opacity=".08" />
        </g>
        {[
          [230, 230, 1, 1], [470, 210, 1.1, 1], [1100, 330, 1, 1], [100, 450, 1.1, 1], [1120, 500, 0.9, 1],
          [220, 620, 1, 1], [560, 690, 0.9, 1], [860, 660, 1.1, 1], [1000, 610, 0.9, 1],
        ].map(([x, y, k], i) => (
          <Fir key={i} x={x!} y={y!} k={k} snow />
        ))}
      </g>
    );
  }

  // the desert island: sweeping dunes, palms and tents round the edge
  const sand = blob(600, 362, 575, 316, 37, 12, 0.09);
  return (
    <g>
      <Slab d={sand} c={[600, 362, 316]} depth={46} side={["#f2a24e", "#c8622a"]} top={["#fcd884", "#f3b45a"]} />
      <defs>
        <clipPath id={clip}>
          <path d={sand} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <path d="M160 640 C260 560 420 560 540 650 Z" fill="#eea24c" opacity=".8" />
        <path d="M720 660 C840 580 1000 580 1120 640 Z" fill="#eea24c" opacity=".8" />
        <path d="M300 470 C400 430 520 440 600 480" stroke="#fde3a6" strokeWidth="6" fill="none" strokeLinecap="round" opacity=".8" />
        <path d="M720 520 C800 490 900 492 980 520" stroke="#fde3a6" strokeWidth="6" fill="none" strokeLinecap="round" opacity=".8" />
      </g>
      {/* the big dunes rising at the back, their shaded faces darker */}
      <g>
        <path d="M170 320 C300 150 440 90 580 190 C700 70 880 60 1050 320 Z" fill="#f2a24a" />
        <path d="M580 190 C700 70 880 60 1050 320 H880 C860 220 760 140 580 190 Z" fill="#e2853a" />
        <path d="M170 320 C300 150 440 90 580 190 C500 170 430 210 400 320 Z" fill="#f7b960" />
        <path d="M580 190 C700 70 880 60 1050 320" stroke="#ffd690" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M170 320 C300 150 440 90 580 190" stroke="#ffd690" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".8" />
      </g>
      {/* two tents */}
      {[[850, 280, "#f08a3c", "#c9612a"], [930, 300, "#e0503c", "#b33a2c"]].map(([x, y, a, b]) => (
        <g key={String(x)} transform={`translate(${x} ${y})`}>
          <ellipse cx="6" cy="2" rx="34" ry="7" fill="#8a3c12" opacity=".16" />
          <path d="M-30 0 L0 -40 L30 0 Z" fill={String(a)} />
          <path d="M0 -40 L30 0 H4 Z" fill={String(b)} />
          <path d="M-6 0 L0 -16 L6 0 Z" fill="#6b3a1c" />
        </g>
      ))}
      {[
        [140, 330, 1.1, 1], [230, 260, 0.9, -1], [1080, 300, 1, -1], [1130, 450, 0.9, 1], [120, 500, 1, 1],
        [190, 640, 1.1, 1], [1010, 650, 1, -1], [620, 700, 0.8, 1],
      ].map(([x, y, k, l], i) => (
        <Palm key={i} x={x!} y={y!} k={k} lean={l} />
      ))}
      <g fill="#d9883e">
        <path d="M480 640 l14 -8 l12 6 l-4 8 Z" />
        <path d="M860 600 l10 -6 l10 4 l-2 6 Z" />
      </g>
    </g>
  );
}

/** A small island with its own slab, to fill the sea between the zones. */
export function Islet({ x, y, s = 1, kind = "green" }: { x: number; y: number; s?: number; kind?: "green" | "sand" | "ice" | "rock" }) {
  const d = blob(0, 0, 66, 34, Math.round(x + y), 9, 0.12);
  const look = {
    green: { side: ["#e9c98a", "#c99856"], top: ["#8ad664", "#55b04c"] },
    sand: { side: ["#f2c27a", "#d29247"], top: ["#fbe3a8", "#f1cf86"] },
    ice: { side: ["#a3d2f2", "#4a8fd2"], top: ["#ffffff", "#deedf9"] },
    rock: { side: ["#7d8496", "#4c5263"], top: ["#9aa1b2", "#7b8294"] },
  }[kind] as { side: [string, string]; top: [string, string] };
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <Slab d={d} c={[0, 0, 34]} depth={18} side={look.side} top={look.top} />
      {kind === "green" ? <RoundTree x={10} y={6} k={0.8} /> : kind === "sand" ? <Palm x={-6} y={4} k={0.7} /> : null}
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
 * A white cruise ship: where the courses the manager assigned are carried
 * (owner, 2026-12-18). Drawn in a 600 x 380 box; its decks run about from
 * 18% to 82% across, at 46% to 62% down, where the course pins stand.
 */
export function Ship() {
  return (
    <g>
      <ellipse cx="300" cy="316" rx="290" ry="30" fill="#123a94" opacity=".3" />
      <path d="M8 306 q26 -12 52 0 q26 12 52 0 M500 312 q26 -12 52 0 q20 10 40 2" stroke="#cfe2ff" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".8" />
      {/* smoke drifting back from the funnels */}
      <g fill="#e9eef7" opacity=".9">
        <circle cx="196" cy="58" r="20" />
        <circle cx="168" cy="44" r="16" />
        <circle cx="142" cy="34" r="12" />
        <circle cx="268" cy="54" r="17" />
        <circle cx="244" cy="40" r="13" />
      </g>
      {/* masts and flags */}
      <path d="M80 200 V128 M500 150 V96" stroke="#8a6a52" strokeWidth="5" strokeLinecap="round" />
      <path d="M80 130 L112 140 L80 150 Z" fill="#e0483c" />
      <path d="M500 98 L528 106 L500 114 Z" fill="#2f8a6a" />
      {/* the hull: cream with a red waterline */}
      <path d="M30 214 H574 L536 292 Q300 316 70 292 Z" fill="#f6e8cf" />
      <path d="M574 214 L536 292 Q470 300 440 302 L470 214 Z" fill="#e8d4b0" />
      <path d="M58 274 Q300 296 548 270 L536 292 Q300 316 70 292 Z" fill="#d9483b" />
      {[90, 128, 166, 204, 242, 280, 318, 356, 394, 432, 470, 508].map((x) => (
        <circle key={x} cx={x} cy="246" r="5.5" fill="#35558c" />
      ))}
      {/* the decks, stepping back, with their windows and lifeboats */}
      <path d="M96 168 H486 L500 214 H82 Z" fill="#fff6e6" />
      <path d="M100 188 H484" stroke="#e7d7bb" strokeWidth="3" />
      {[118, 170, 222, 274, 326, 378].map((x) => (
        <rect key={x} x={x} y="194" width="34" height="12" rx="6" fill="#ef7a45" />
      ))}
      {Array.from({ length: 16 }, (_, i) => (
        <rect key={i} x={110 + i * 23} y="174" width="12" height="8" rx="2" fill="#4c7cc6" />
      ))}
      <path d="M150 128 H430 L446 168 H136 Z" fill="#fffaf0" />
      {Array.from({ length: 11 }, (_, i) => (
        <rect key={i} x={162 + i * 24} y="140" width="12" height="9" rx="2" fill="#4c7cc6" />
      ))}
      <path d="M380 100 H452 L466 128 H372 Z" fill="#fff" />
      <path d="M386 108 H454 L458 118 H384 Z" fill="#35558c" />
      {/* two funnels, red bands and dark tops */}
      {[200, 268].map((x) => (
        <g key={x}>
          <path d={`M${x - 18} 128 L${x - 14} 76 H${x + 14} L${x + 18} 128 Z`} fill="#f3e3c6" />
          <path d={`M${x - 15} 92 L${x - 14} 76 H${x + 14} L${x + 15} 92 Z`} fill="#d9483b" />
          <path d={`M${x - 14} 76 H${x + 14} L${x + 13} 70 H${x - 13} Z`} fill="#3a3f4c" />
        </g>
      ))}
    </g>
  );
}

/**
 * The island of courses a person took up of their own accord: a small sand
 * island with palms and beach umbrellas. Drawn in a 600 x 380 box.
 */
export function BeachIsland() {
  const d = blob(300, 200, 270, 128, 83, 10, 0.09);
  const shade = (x: number, y: number, a: string, b: string) => (
    <g key={x} transform={`translate(${x} ${y})`}>
      <ellipse cx="14" cy="2" rx="40" ry="8" fill="#a0601c" opacity=".16" />
      <path d="M0 0 L-6 -70" stroke="#8a6a52" strokeWidth="4" strokeLinecap="round" />
      <path d="M-52 -60 Q-8 -112 40 -78 Z" fill={a} />
      <path d="M-30 -70 Q-10 -106 12 -86 L-6 -70 Z" fill={b} />
    </g>
  );
  return (
    <g>
      <Slab d={d} c={[300, 200, 128]} depth={34} side={["#f2c27a", "#d29247"]} top={["#fde9b4", "#f3d28c"]} />
      <path d="M90 270 C200 316 400 316 510 268" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" opacity=".55" />
      <Palm x={150} y={150} k={1.25} lean={-1} />
      <Palm x={250} y={110} k={1.05} />
      <Palm x={430} y={130} k={1.2} />
      <Palm x={490} y={190} k={0.95} lean={-1} />
      {shade(130, 260, "#f08a3c", "#fff")}
      {shade(390, 250, "#e0483c", "#fff")}
    </g>
  );
}
