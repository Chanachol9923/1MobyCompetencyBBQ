import { useId, type ReactNode } from "react";
import type { Biome } from "./biomes";

/*
 * The world seen from above, a flat travel poster (owner, 2026-12-18). The
 * islands, the ship, the beach, the islet, the floe, the turtle and the boat
 * are pictures drawn by nano banana (Gemini) after the owner's reference and
 * cut out of a magenta background (`public/idp/*.webp`); the sea, the sky, the
 * waves and the glow round each island are drawn here. A land fills a
 * 1200 x 760 box, the same box its landmarks are placed in (`places.ts`).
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

/** One side of competencies as its island, terrain and all, in the manner of a flat travel poster. */
/** The picture of each land, drawn by nano banana after the owner's poster (2026-12-18), cut out of its background. */
const ISLAND_ART: Record<Biome["id"], string> = { forest: "forest", forge: "ice", peaks: "desert" };

/** A picture from `public/idp/`, fitted whole into its box. */
function Art({ name, x, y, w, h }: { name: string; x: number; y: number; w: number; h: number }) {
  return <image href={`/idp/${name}.webp`} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid meet" />;
}

/**
 * One land, filling the 1200 x 760 box, all in the same minimal style; each
 * has a shoreline of its own (owner, 2026-12-18): Core round with a cove,
 * Functional cut straight like broken ice, Managerial a wide bean with a soft
 * dip in the front. Where the landmarks may
 * stand on each is in `places.ts` (`spotsOn`).
 */
export function ZoneIsland({ id }: { id: Biome["id"] }) {
  return (
    <g>
      <ellipse cx="600" cy="480" rx="600" ry="270" fill={DEEP.glow} opacity=".4" />
      <Art name={ISLAND_ART[id]} x={0} y={0} w={1200} h={760} />
    </g>
  );
}

/** A small island with its own slab, to fill the sea between the zones. */
export function Islet({ x, y, s = 1, kind = "green" }: { x: number; y: number; s?: number; kind?: "green" | "ice" }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="22" rx="84" ry="26" fill={DEEP.glow} opacity=".6" />
      <Art name={kind === "ice" ? "floe" : "islet"} x={-80} y={-70} w={160} h={110} />
    </g>
  );
}

/** A sea turtle swimming just under the surface, with its shadow and ripples. */
export function Turtle({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g fill="none" stroke="#bfe6ff" strokeWidth="3" opacity=".7" strokeLinecap="round">
        <path d="M-110 10 C-96 -10 -80 -16 -64 -18" />
        <path d="M-116 30 C-104 18 -92 12 -78 10" />
      </g>
      <Art name="turtle" x={-80} y={-55} w={160} h={110} />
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
      <ellipse cx="300" cy="300" rx="270" ry="40" fill={DEEP.far} opacity=".25" />
      <path d="M40 330 q26 -12 52 0 q26 12 52 0 M470 336 q26 -12 52 0 q20 10 40 2" stroke="#cfe2ff" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".8" />
      <Art name="ship" x={0} y={0} w={600} h={380} />
    </g>
  );
}

/**
 * The island of courses a person took up of their own accord: a small sand
 * island with palms and beach umbrellas. Drawn in a 600 x 380 box.
 */
export function BeachIsland() {
  return (
    <g>
      <ellipse cx="300" cy="250" rx="300" ry="120" fill={DEEP.glow} opacity=".55" />
      <Art name="beach" x={0} y={0} w={600} h={380} />
    </g>
  );
}
