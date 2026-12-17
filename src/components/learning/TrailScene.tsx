import { MAP } from "./trail";

/**
 * The picture at the top of Learning, flat like a guidebook's map: the city at
 * the foot, a forest trail through the hills, and a path up to the flag on the
 * summit. The three kinds of walk in one view, and nothing to read in it, so
 * the words over it are what is read. The left stays calm for those words.
 */
export function TrailScene({ className }: { className?: string }) {
  const pine = (x: number, y: number, s = 1, k = 0) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-2.500" y="-4" width="5" height="12" rx="1.500" fill={MAP.trunk} />
      <path d="M0 -46 L17 -6 H-17 Z" fill={k ? MAP.treeDark : MAP.tree} />
      <path d="M0 -46 L17 -6 H0 Z" fill="#000" opacity=".08" />
    </g>
  );
  const round = (x: number, y: number, s = 1) => (
    <g key={`r${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-2.500" y="-6" width="5" height="14" rx="1.500" fill={MAP.trunk} />
      <circle cy="-20" r="16" fill="#5cb87a" />
      <circle cx="6" cy="-24" r="7" fill="#7fcc95" />
    </g>
  );
  return (
    <svg viewBox="0 0 1200 380" preserveAspectRatio="xMaxYMid slice" aria-hidden className={className}>
      <defs>
        <linearGradient id="trail-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfeafb" />
          <stop offset="1" stopColor="#eef8fd" />
        </linearGradient>
      </defs>
      <rect width="1200" height="380" fill="url(#trail-sky)" />
      <circle cx="1040" cy="78" r="34" fill="#fff4c2" />
      <circle cx="1040" cy="78" r="24" fill="#ffe27a" />
      {/* clouds */}
      <g fill="#fff">
        <path d="M640 80 a22 22 0 0 1 40 -10 a28 28 0 0 1 52 8 a18 18 0 0 1 4 34 H646 a18 18 0 0 1 -6 -32Z" />
        <path d="M880 140 a16 16 0 0 1 30 -8 a20 20 0 0 1 38 6 a13 13 0 0 1 2 24 H886 a13 13 0 0 1 -6 -22Z" opacity=".9" />
      </g>

      {/* far ranges */}
      <path d="M430 300 L560 170 L640 240 L740 130 L860 250 L930 190 L1060 300 Z" fill="#b9d8e8" />
      {/* the summit, with its snow and the flag the way goes to */}
      <path d="M760 320 L960 96 L1200 320 Z" fill="#8fb7cc" />
      <path d="M960 96 L1200 320 H1080 Z" fill="#7aa6bd" />
      <path d="M960 96 L1000 141 L985 151 L968 138 L950 155 L936 143 L926 134 Z" fill="#fff" />
      <path d="M960 98 V56" stroke="#5b6b78" strokeWidth="3.500" strokeLinecap="round" />
      <path d="M961 57 L992 66 L961 76 Z" fill={MAP.flag} />

      {/* the hills */}
      <path d="M380 330 C520 230 640 220 780 272 C880 230 1000 236 1200 300 V380 H380 Z" fill="#9fd39a" />
      <path d="M0 340 C140 290 300 296 440 330 C600 280 760 300 920 336 C1040 312 1120 318 1200 330 V380 H0 Z" fill="#7cc583" />

      {/* the city at the foot */}
      <g fill="#a9c7d8">
        <rect x="430" y="232" width="36" height="110" rx="3" />
        <rect x="472" y="196" width="44" height="146" rx="3" />
        <rect x="522" y="252" width="30" height="90" rx="3" />
        <rect x="558" y="214" width="40" height="128" rx="3" />
      </g>
      <g fill="#fff" opacity=".75">
        {[206, 228, 250, 272, 294].map((y) => [480, 494].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="8" height="10" rx="1.500" />))}
        {[226, 248, 270, 292].map((y) => [566, 580].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="8" height="10" rx="1.500" />))}
        {[244, 266, 288].map((y) => <rect key={y} x="444" y={y} width="8" height="10" rx="1.500" />)}
      </g>

      {/* the way: from the city, through the trees, up to the flag */}
      <path
        d="M520 380 C540 340 640 336 700 318 C770 298 760 268 820 252 C880 236 900 214 920 186 C934 166 950 140 958 104"
        fill="none"
        stroke={MAP.pathEdge}
        strokeWidth="20"
        strokeLinecap="round"
      />
      <path
        d="M520 380 C540 340 640 336 700 318 C770 298 760 268 820 252 C880 236 900 214 920 186 C934 166 950 140 958 104"
        fill="none"
        stroke={MAP.path}
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d="M520 380 C540 340 640 336 700 318 C770 298 760 268 820 252 C880 236 900 214 920 186 C934 166 950 140 958 104"
        fill="none"
        stroke={MAP.pathDash}
        strokeWidth="2.500"
        strokeDasharray="8 9"
        strokeLinecap="round"
      />
      {/* stops along it */}
      {[
        [700, 318, MAP.done],
        [820, 252, MAP.done],
        [920, 186, MAP.here],
      ].map(([x, y, c]) => (
        <g key={`${x}`}>
          <ellipse cx={x as number} cy={(y as number) + 9} rx="13" ry="4" fill="#000" opacity=".12" />
          <circle cx={x as number} cy={y as number} r="11" fill={c as string} stroke="#fff" strokeWidth="3.500" />
        </g>
      ))}

      {/* trees */}
      {pine(640, 300, 0.9)}
      {pine(668, 296, 1.1, 1)}
      {pine(760, 290, 1)}
      {pine(784, 296, 0.8, 1)}
      {pine(870, 266, 0.85, 1)}
      {pine(1110, 332, 1.2)}
      {pine(1140, 336, 0.9, 1)}
      {round(400, 350, 1)}
      {round(616, 346, 0.8)}
      {round(1010, 340, 1.1)}
    </svg>
  );
}
