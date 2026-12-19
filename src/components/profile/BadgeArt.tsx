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
const COUNT_AT: Record<Exclude<RibbonShape, "none">, number> = { band: 0, wide: 0, arc: 4, frown: -4, chevron: 12, double: 0, tails: 0 };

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
  const two = size >= 64 && !!design.t2;
  const iconY = (two ? 28 : 31) + design.y.icon;
  const textY = (two ? 60 : 66) + design.y.text;
  // two lines: the first is the title unless changed, the second only when written
  const words = size >= 64 ? (design.t1 ?? title ?? "").toUpperCase() : "";
  const second = size >= 64 ? (design.t2 ?? "").toUpperCase() : "";
  const long = words.length * 5.9 > 70;
  const showCount = !!label;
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
      <path
        d={shape}
        fill="none"
        stroke={b.rim}
        strokeOpacity={0.55}
        strokeWidth={1.4}
        vectorEffect="non-scaling-stroke"
        transform={`translate(${CX} ${CY}) scale(.84) translate(${-CX} ${-CY})`}
      />
      </g>
      <g data-part="icon">
        <circle cx={CX} cy={iconY} r={19} fill={tone.icon(design.c.icon)} opacity={0.16} />
        <Icon x={CX - 16} y={iconY - 16} width={32} height={32} color={tone.icon(design.c.icon)} strokeWidth={2.4} />
      </g>
      {words || second ? (
        <g data-part="text" fill={tone.text(design.c.text)} fontWeight={800} textAnchor="middle">
          {words ? (
            <text x={CX} y={textY} fontSize={9} letterSpacing={0.6} {...(long ? { textLength: 70, lengthAdjust: "spacingAndGlyphs" } : {})}>
              {words}
            </text>
          ) : null}
          {second ? (
            <text
              x={CX}
              y={textY + (words ? 10 : 0)}
              fontSize={7}
              letterSpacing={0.5}
              opacity={0.85}
              {...(second.length * 4.6 > 64 ? { textLength: 64, lengthAdjust: "spacingAndGlyphs" } : {})}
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
          {design.ribbon === "none" || design.ribbon === "tails" || design.ribbon === "chevron" || design.ribbon === "double" ? (
            <rect x={CX - 34} y={countY - 11} width={68} height={22} rx={11} fill={tone.ribbon(design.c.ribbon).fill} stroke="#fff" strokeWidth={2} />
          ) : null}
          <text
            x={CX}
            y={countY + 5}
            textAnchor="middle"
            fontSize={13}
            fontWeight={900}
            letterSpacing={0.3}
            fill={tone.ribbon(design.c.ribbon).ink}
          >
            {label}
          </text>
        </g>
      ) : null}
    </svg>
  );
}
