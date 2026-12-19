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
};

/** Where the count sits on each ribbon, from the ribbon's own line. */
const COUNT_AT: Record<Exclude<RibbonShape, "none">, number> = { band: 0, arc: 4, chevron: 12, tails: 0 };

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
  if (behind) {
    // folded ends behind the band
    if (shape === "chevron") return null;
    const dy = shape === "arc" ? -6 : 4;
    return (
      <g fill={t.shade}>
        <path d={`M1 ${y + dy - 9} H22 V${y + dy + 11} H1 L8 ${y + dy + 1} Z`} />
        <path d={`M119 ${y + dy - 9} H98 V${y + dy + 11} H119 L112 ${y + dy + 1} Z`} />
      </g>
    );
  }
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
 * `count` (earned more than once) sits in the middle of the ribbon, or in a
 * small round mark at its foot when it has none.
 */
export function BadgeArt({
  design,
  title,
  count,
  size = 96,
  className,
  muted = false,
}: {
  design: BadgeDesign;
  title?: string;
  count?: number;
  size?: number;
  className?: string;
  /** greyed, for a badge not earned yet */
  muted?: boolean;
}) {
  const id = useId();
  const b = tone.base(design.c.base);
  const Icon = BADGE_ICONS[design.icon] ?? Trophy;
  const ry = 84 + design.y.ribbon;
  const iconY = 31 + design.y.icon;
  const textY = 66 + design.y.text;
  const words = size >= 64 && title ? title.toUpperCase() : "";
  const long = words.length * 5.9 > 70;
  const showCount = count != null && count > 1;
  const countY = design.ribbon === "none" ? 102 : ry + COUNT_AT[design.ribbon];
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
      <Ribbon shape={design.ribbon} y={ry} color={design.c.ribbon} behind />
      {/* a soft step under the base, then the base, then a thin rim inside it */}
      <path d={shape} fill={b.deep} transform="translate(0 3.5)" />
      <path d={shape} fill={b.fill} />
      <g clipPath={`url(#${id}-in)`}>
        <ellipse cx={CX} cy={CY - 40} rx={60} ry={34} fill="#fff" opacity={0.06} />
      </g>
      <path
        d={shape}
        fill="none"
        stroke={b.rim}
        strokeOpacity={0.55}
        strokeWidth={1.4}
        vectorEffect="non-scaling-stroke"
        transform={`translate(${CX} ${CY}) scale(.84) translate(${-CX} ${-CY})`}
      />
      <Icon x={CX - 13} y={iconY - 13} width={26} height={26} color={tone.icon(design.c.icon)} strokeWidth={2} />
      {words ? (
        <text
          x={CX}
          y={textY}
          textAnchor="middle"
          fontSize={9}
          fontWeight={800}
          letterSpacing={0.6}
          fill={tone.text(design.c.text)}
          {...(long ? { textLength: 70, lengthAdjust: "spacingAndGlyphs" } : {})}
        >
          {words}
        </text>
      ) : null}
      <Ribbon shape={design.ribbon} y={ry} color={design.c.ribbon} behind={false} />
      {showCount ? (
        <g key={count} className="badge-count-roll">
          {design.ribbon === "none" ? (
            <circle cx={CX} cy={countY} r={14} fill={tone.ribbon(design.c.ribbon).fill} stroke="#fff" strokeWidth={2} />
          ) : null}
          <text x={CX} y={countY + 6.4} textAnchor="middle" fontSize={18} fontWeight={900} fill={tone.ribbon(design.c.ribbon).ink}>
            <tspan fontSize={11} dy={-1}>×</tspan>
            <tspan dy={1}>{count}</tspan>
          </text>
        </g>
      ) : null}
    </svg>
  );
}
