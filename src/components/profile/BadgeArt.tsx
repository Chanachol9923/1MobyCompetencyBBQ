"use client";

import { useId } from "react";
import { Trophy } from "lucide-react";
import { BADGE_ICONS } from "@/components/profile/BadgeMedal";
import { tone, type BadgeDesign, type BaseShape, type RibbonShape } from "@/lib/badge-design";

/** Drawing units: the badge is drawn in a 120 × 120 box, its middle here. */
const CX = 60;
const CY = 54;

const poly = (n: number, r: number, turn: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((turn + (360 / n) * i) * Math.PI) / 180;
    return `${(CX + r * Math.cos(a)).toFixed(1)},${(CY + r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

const ring = (points: number, r: (a: number) => number) =>
  "M" +
  Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2;
    return `${(CX + r(a) * Math.cos(a)).toFixed(1)},${(CY + r(a) * Math.sin(a)).toFixed(1)}`;
  }).join("L") +
  "Z";

/** Each base as one path, so it can be drawn three times: shadow, body, rim. */
const BASE_PATH: Record<BaseShape, string> = {
  circle: ring(72, () => 44),
  seal: ring(48, (a) => (Math.round((a / (Math.PI * 2)) * 48) % 2 ? 42 : 47)),
  scallop: ring(120, (a) => 44 + 2.6 * Math.cos(16 * a)),
  hexagon: `M${poly(6, 47, -90)}Z`,
  shield: "M60 8 L99 19 V52 C99 78 82 95 60 103 C38 95 21 78 21 52 V19 Z",
  diamond: `M${poly(4, 49, -90)}Z`,
  octagon: `M${poly(8, 46, -112.5)}Z`,
  square: "M36 12 H84 Q102 12 102 30 V78 Q102 96 84 96 H36 Q18 96 18 78 V30 Q18 12 36 12 Z",
  // long sharp points, a fine frill, and a frilled ring of stars round a disc
  starburst: ring(56, (a) => (Math.round((a / (Math.PI * 2)) * 56) % 2 ? 37.5 : 47)),
  rosette: ring(288, (a) => 43 + 3.6 * Math.abs(Math.sin(18 * a))),
  stars: ring(240, (a) => 45 + 2 * Math.cos(20 * a)),
};

/** Bases with a round middle: how far from the centre the words may reach, and the thin ring drawn inside. */
const ROUND: Partial<Record<BaseShape, { words: number; rim: number }>> = {
  starburst: { words: 38, rim: 33.5 },
  rosette: { words: 41, rim: 36.5 },
  stars: { words: 38, rim: 0 },
};

/** The ring of stars of the "stars" base: a pale band between the frill and the disc. */
const STARS = { ring: 41, disc: 33, at: 37 };
const star = (x: number, y: number, r: number) =>
  "M" +
  Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const d = i % 2 ? r * 0.45 : r;
    return `${(x + d * Math.cos(a)).toFixed(1)},${(y + d * Math.sin(a)).toFixed(1)}`;
  }).join("L") +
  "Z";
const STAR_PATH = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
  return star(CX + STARS.at * Math.cos(a), CY + STARS.at * Math.sin(a), 3.1);
}).join("");

/** Half the width of a base at height y (inside its outline). */
function halfWidth(base: BaseShape, y: number): number {
  const round = ROUND[base];
  if (round) return Math.sqrt(Math.max(0, round.words ** 2 - (y - CY) ** 2));
  if (base === "square") return y < 12 || y > 96 ? 0 : 42;
  if (base === "shield") {
    if (y < 19 || y > 100) return y < 19 ? 30 : 0;
    if (y <= 52) return 39;
    // the curve from (99,52) down to the tip (60,103)
    const t = (y - 52) / 51;
    return 39 * Math.sqrt(Math.max(0, 1 - t * t * 0.95)) * (1 - t * 0.35);
  }
  // the rest are closed outlines of points: find the widest crossing at y
  const pts = [...BASE_PATH[base].matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
  let half = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    if ((y1 - y) * (y2 - y) > 0 || y1 === y2) continue;
    const x = x1 + ((y - y1) / (y2 - y1)) * (x2 - x1);
    half = Math.max(half, Math.abs(x - CX));
  }
  return half;
}

/** Rough width of uppercase bold text, wide enough to be safe. */
const textWidth = (s: string, size: number, spacing: number) =>
  [...s].reduce((w, ch) => w + (ch === " " ? 0.32 : /[MW]/.test(ch) ? 0.9 : /[I1]/.test(ch) ? 0.34 : 0.7) * size + spacing, 0);

/**
 * How to draw a line so it stays inside the base: its size, and a squeeze
 * when it is still a little too long. Measured at the top and the foot of the
 * letters, inside the rim.
 */
function fit(base: BaseShape, text: string, y: number, size: number, spacing: number) {
  const room = 2 * Math.min(halfWidth(base, y - size * 0.75), halfWidth(base, y + 1)) * 0.84 - 6;
  const want = textWidth(text, size, spacing);
  if (want <= room) return { size, length: undefined };
  // shrink first, down to 70%, then squeeze what is left
  const scaled = Math.max(size * 0.7, size * (room / want));
  const after = textWidth(text, scaled, spacing);
  return { size: scaled, length: after > room ? Math.max(10, room) : undefined };
}

/** Where the count sits on each ribbon, from the ribbon's own line. */
const COUNT_AT: Record<Exclude<RibbonShape, "none">, number> = { band: 0, wide: 0, arc: 4, frown: -4, chevron: 12, double: 0, tails: 0, banner: 15, splay: 18, flags: 18, over: 18, lanyard: 18 };

/** Ribbons that leave the foot of the badge free: the cycle sits there, in a pill that stays put. */
const AT_FOOT: ReadonlySet<RibbonShape> = new Set(["none", "splay", "flags", "over", "lanyard"]);

function Ribbon({ shape, y, color, behind }: { shape: RibbonShape; y: number; color: number; behind: boolean }) {
  const t = tone.ribbon(color);
  if (shape === "none") return null;
  if (shape === "tails") {
    // the tails hang behind the base; the knot is drawn over it
    return behind ? (
      <g fill={t.shade}>
        <path d={`M45 ${y} H57 L53 ${y + 32} L47 ${y + 26} L39 ${y + 30} Z`} />
        <path d={`M63 ${y} H75 L81 ${y + 30} L73 ${y + 26} L67 ${y + 32} Z`} fill={t.fill} />
      </g>
    ) : (
      <circle cx={CX} cy={y} r={14} fill={t.fill} stroke={t.shade} strokeWidth={2} />
    );
  }
  if (shape === "banner")
    // one broad flag hanging off the foot, with room for the cycle
    return behind ? null : (
      <g>
        <path d={`M24 ${y + 4} H30 V${y - 2} Z M96 ${y + 4} H90 V${y - 2} Z`} fill={t.shade} />
        <path d={`M24 ${y + 4} H96 V${y + 35} L60 ${y + 27} L24 ${y + 35} Z`} fill={t.fill} />
      </g>
    );
  if (shape === "splay")
    // a pair of tails spread out from under the base, as on a rosette
    return behind ? (
      <g fill={t.fill}>
        <path d={`M28 ${y - 8} L56 ${y + 4} L43 ${y + 35} L34 ${y + 25} L17 ${y + 27} Z`} />
        <path d={`M92 ${y - 8} L64 ${y + 4} L77 ${y + 35} L86 ${y + 25} L103 ${y + 27} Z`} />
        <path d={`M34 ${y - 6} L56 ${y + 4} L52 ${y + 13} L31 ${y + 4} Z M86 ${y - 6} L64 ${y + 4} L68 ${y + 13} L89 ${y + 4} Z`} fill={t.shade} />
      </g>
    ) : null;
  if (shape === "flags")
    // a ribbon passing behind the middle: only its two ends show
    return behind ? (
      <g fill={t.fill}>
        <path d={`M-1 ${y - 43} H60 V${y - 19} H-1 L8 ${y - 31} Z`} />
        <path d={`M121 ${y - 43} H60 V${y - 19} H121 L112 ${y - 31} Z`} />
      </g>
    ) : null;
  if (shape === "over")
    // arched over the top, folded back behind at both ends
    return behind ? (
      <g fill={t.shade}>
        <path d={`M2 ${y - 52} L24 ${y - 60} V${y - 40} L4 ${y - 33} L9 ${y - 44} Z`} />
        <path d={`M118 ${y - 52} L96 ${y - 60} V${y - 40} L116 ${y - 33} L111 ${y - 44} Z`} />
      </g>
    ) : (
      <path d={`M11 ${y - 57} Q60 ${y - 108} 109 ${y - 57} L103 ${y - 41} Q60 ${y - 84} 17 ${y - 41} Z`} fill={t.fill} />
    );
  if (shape === "lanyard")
    // the strap of a medal, coming down from both corners to a ring at the top
    return behind ? (
      <g>
        <path d={`M6 ${y - 90} H34 L66 ${y - 54} L50 ${y - 44} Z`} fill={t.fill} />
        <path d={`M114 ${y - 90} H86 L54 ${y - 54} L70 ${y - 44} Z`} fill={t.fill} />
        <path d={`M16 ${y - 90} H24 L58 ${y - 49} L52 ${y - 46} Z M104 ${y - 90} H96 L62 ${y - 49} L68 ${y - 46} Z`} fill={t.shade} />
      </g>
    ) : (
      <circle cx={CX} cy={y - 75} r={5} fill="none" stroke={t.fill} strokeWidth={3} />
    );
  if (behind) {
    // folded ends behind the band
    if (shape === "chevron" || shape === "wide" || shape === "double") return null;
    const dy = shape === "arc" ? -6 : shape === "frown" ? 10 : 4;
    return (
      <g fill={t.shade}>
        <path d={`M1 ${y + dy - 9} H22 V${y + dy + 11} H1 L8 ${y + dy + 1} Z`} />
        <path d={`M119 ${y + dy - 9} H98 V${y + dy + 11} H119 L112 ${y + dy + 1} Z`} />
      </g>
    );
  }
  if (shape === "wide")
    // one long banner past the base, its ends cut in a V
    return <path d={`M-2 ${y - 11} H122 L114 ${y} L122 ${y + 11} H-2 L6 ${y} Z`} fill={t.fill} />;
  if (shape === "frown")
    return <path d={`M12 ${y + 2} Q60 ${y - 16} 108 ${y + 2} V${y + 22} Q60 ${y + 4} 12 ${y + 22} Z`} transform="translate(0 -8)" fill={t.fill} />;
  if (shape === "double")
    return (
      <g fill={t.fill}>
        <rect x={10} y={y - 12} width={100} height={7} rx={2} />
        <rect x={10} y={y + 5} width={100} height={7} rx={2} />
      </g>
    );
  if (shape === "band") return <rect x={12} y={y - 11} width={96} height={22} rx={2} fill={t.fill} />;
  if (shape === "arc")
    return <path d={`M12 ${y - 14} Q60 ${y + 4} 108 ${y - 14} V${y + 6} Q60 ${y + 24} 12 ${y + 6} Z`} fill={t.fill} />;
  return (
    <path
      d={`M6 ${y - 26} L60 ${y + 4} L114 ${y - 26} V${y - 8} L60 ${y + 24} L6 ${y - 8} Z`}
      fill={t.fill}
    />
  );
}

/**
 * A badge drawn from its design. `title` is written on it when there is room;
 * `label` (the cycle it was earned in) sits across the middle of the ribbon,
 * or in a small pill at its foot when it has none.
 */
export function BadgeArt({
  design,
  title,
  label,
  size = 96,
  className,
  muted = false,
}: {
  design: BadgeDesign;
  title?: string;
  /** the cycle it was earned in ("Q2 2026"), written across the middle of the ribbon */
  label?: string;
  size?: number;
  className?: string;
  /** greyed, for a badge not earned yet */
  muted?: boolean;
}) {
  const id = useId();
  const b = tone.base(design.c.base);
  const Icon = BADGE_ICONS[design.icon] ?? Trophy;
  const ry = 84 + design.y.ribbon;
  // a second line lifts the icon and the text a little, clear of the ribbon
  const two = size >= 36 && !!design.t2;
  // the ring of stars leaves a smaller middle, so its icon is smaller and sits lower
  const inner = design.base === "stars";
  const pic = inner ? 26 : 32;
  // ...and a ribbon over the top moves both down, clear of it
  const under = design.ribbon === "over" ? 9 : 0;
  const iconY = (two ? 28 : 31) + (inner ? 10 : under) + design.y.icon;
  const textY = (two ? 60 : 66) + (inner ? 2 : under) + design.y.text;
  // two lines: the first is the title unless changed, the second only when written
  const words = size >= 36 ? (design.t1 ?? title ?? "").toUpperCase() : "";
  const second = size >= 36 ? (design.t2 ?? "").toUpperCase() : "";
  const line1 = fit(design.base, words, textY, 9, 0.6);
  const line2 = fit(design.base, second, textY + (words ? 10 : 0), 7, 0.5);
  const showCount = !!label;
  const countY = design.ribbon === "none" || AT_FOOT.has(design.ribbon) ? (design.ribbon === "splay" ? 93 : 102) : ry + COUNT_AT[design.ribbon];
  const shape = BASE_PATH[design.base];

  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      aria-hidden
      className={className}
      style={muted ? { filter: "grayscale(1)", opacity: 0.45 } : undefined}
    >
      <defs>
        <clipPath id={`${id}-in`}>
          <path d={shape} />
        </clipPath>
      </defs>
      <g data-part="ribbon">
        <Ribbon shape={design.ribbon} y={ry} color={design.c.ribbon} behind />
      </g>
      <g data-part="base">
      {/* a soft step under the base, then the base, then a thin rim inside it */}
      <path d={shape} fill={b.deep} transform="translate(0 3.5)" />
      <path d={shape} fill={b.fill} />
      <g clipPath={`url(#${id}-in)`}>
        <ellipse cx={CX} cy={CY - 40} rx={60} ry={34} fill="#fff" opacity={0.06} />
      </g>
      {inner ? (
        <>
          <circle cx={CX} cy={CY} r={STARS.ring} fill={b.rim} />
          <path d={STAR_PATH} fill={b.deep} />
          <circle cx={CX} cy={CY} r={STARS.disc} fill={b.fill} />
        </>
      ) : ROUND[design.base] ? (
        <circle cx={CX} cy={CY} r={ROUND[design.base]!.rim} fill="none" stroke={b.rim} strokeOpacity={0.7} strokeWidth={1.8} />
      ) : (
        <path
          d={shape}
          fill="none"
          stroke={b.rim}
          strokeOpacity={0.55}
          strokeWidth={1.4}
          vectorEffect="non-scaling-stroke"
          transform={`translate(${CX} ${CY}) scale(.84) translate(${-CX} ${-CY})`}
        />
      )}
      </g>
      <g data-part="icon">
        <circle cx={CX} cy={iconY} r={inner ? 16 : 19} fill={tone.icon(design.c.icon)} opacity={0.16} />
        <Icon x={CX - pic / 2} y={iconY - pic / 2} width={pic} height={pic} color={tone.icon(design.c.icon)} strokeWidth={2.4} />
      </g>
      {words || second ? (
        <g data-part="text" fill={tone.text(design.c.text)} fontWeight={800} textAnchor="middle">
          {words ? (
            <text x={CX} y={textY} fontSize={line1.size} letterSpacing={0.6} {...(line1.length ? { textLength: line1.length, lengthAdjust: "spacingAndGlyphs" } : {})}>
              {words}
            </text>
          ) : null}
          {second ? (
            <text
              x={CX}
              y={textY + (words ? 10 : 0)}
              fontSize={line2.size}
              letterSpacing={0.5}
              opacity={0.85}
              {...(line2.length ? { textLength: line2.length, lengthAdjust: "spacingAndGlyphs" } : {})}
            >
              {second}
            </text>
          ) : null}
        </g>
      ) : null}
      <g data-part="ribbon">
        <Ribbon shape={design.ribbon} y={ry} color={design.c.ribbon} behind={false} />
      </g>
      {showCount ? (
        <g key={label} data-part="ribbon" className="badge-count-roll">
          {/* a ribbon too narrow for the words carries them on a small pill */}
          {AT_FOOT.has(design.ribbon) || design.ribbon === "tails" || design.ribbon === "chevron" || design.ribbon === "double" ? (
            <rect x={CX - 41} y={countY - 11} width={82} height={22} rx={11} fill={tone.ribbon(design.c.ribbon).fill} stroke="#fff" strokeWidth={2} />
          ) : null}
          <text
            x={CX}
            y={countY + 5}
            textAnchor="middle"
            fontSize={13}
            fontWeight={900}
            letterSpacing={0.3}
            {...(textWidth(label!, 13, 0.3) > 62 ? { textLength: 62, lengthAdjust: "spacingAndGlyphs" } : {})}
            fill={tone.ribbon(design.c.ribbon).ink}
          >
            {label}
          </text>
        </g>
      ) : null}
    </svg>
  );
}
