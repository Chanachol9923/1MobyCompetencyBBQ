import { MAP } from "@/components/learning/trail";

/**
 * The picture behind the balance on Rewards (owner, 2026-12-20): drawn in the
 * same flat way as the course overview's `TrailScene` (sky, hills, the dashed
 * way with its stops), but the way ends at an open treasure chest full of gold
 * instead of a summit. Vector only, so it stays sharp at any width; the left
 * is kept calm for the numbers over it.
 */
export function RewardScene({ className }: { className?: string }) {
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
  const coin = (x: number, y: number, s = 1) => (
    <g key={`c${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse rx="13" ry="6" cy="3" fill="#d4901c" />
      <ellipse rx="13" ry="6" fill="#ffd45c" />
      <ellipse rx="7" ry="3" fill="#f5b82e" />
    </g>
  );
  const spark = (x: number, y: number, s = 1) => (
    <path key={`s${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`} d="M0 -12 C1.500 -3 3 -1.500 12 0 C3 1.500 1.500 3 0 12 C-1.500 3 -3 1.500 -12 0 C-3 -1.500 -1.500 -3 0 -12 Z" fill="#fff6c8" />
  );
  const way = "M500 380 C530 340 630 336 690 320 C760 300 760 276 820 262 C870 250 890 246 930 252";
  return (
    <svg viewBox="0 0 1200 380" preserveAspectRatio="xMaxYMid slice" aria-hidden className={className}>
      <defs>
        <linearGradient id="reward-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfeafb" />
          <stop offset="1" stopColor="#eef8fd" />
        </linearGradient>
        <radialGradient id="reward-glow">
          <stop offset="0" stopColor="#fff3b0" stopOpacity=".95" />
          <stop offset="1" stopColor="#fff3b0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="380" fill="url(#reward-sky)" />
      <circle cx="1120" cy="70" r="30" fill="#fff4c2" />
      <circle cx="1120" cy="70" r="21" fill="#ffe27a" />
      <g fill="#fff">
        <path d="M620 86 a22 22 0 0 1 40 -10 a28 28 0 0 1 52 8 a18 18 0 0 1 4 34 H626 a18 18 0 0 1 -6 -32Z" />
        <path d="M800 54 a16 16 0 0 1 30 -8 a20 20 0 0 1 38 6 a13 13 0 0 1 2 24 H806 a13 13 0 0 1 -6 -22Z" opacity=".9" />
      </g>

      {/* far hills and the knoll the chest sits on */}
      <path d="M420 300 C520 220 620 210 720 250 C800 200 900 190 1000 214 C1080 200 1150 210 1200 230 V380 H420 Z" fill="#b9d8e8" />
      <path d="M380 330 C520 250 640 240 780 282 C860 236 960 228 1060 250 C1120 262 1170 280 1200 300 V380 H380 Z" fill="#9fd39a" />
      <path d="M0 340 C140 290 300 296 440 330 C600 280 760 300 920 336 C1040 312 1120 318 1200 330 V380 H0 Z" fill="#7cc583" />

      {/* the way, with its stops, ending at the chest */}
      <path d={way} fill="none" stroke={MAP.pathEdge} strokeWidth="20" strokeLinecap="round" />
      <path d={way} fill="none" stroke={MAP.path} strokeWidth="14" strokeLinecap="round" />
      <path d={way} fill="none" stroke={MAP.pathDash} strokeWidth="2.500" strokeDasharray="8 9" strokeLinecap="round" />
      {[
        [690, 320, MAP.done],
        [820, 262, MAP.here],
      ].map(([x, y, c]) => (
        <g key={`${x}`}>
          <ellipse cx={x as number} cy={(y as number) + 9} rx="13" ry="4" fill="#000" opacity=".12" />
          <circle cx={x as number} cy={y as number} r="11" fill={c as string} stroke="#fff" strokeWidth="3.500" />
        </g>
      ))}

      {/* the chest: open, gold heaped inside, its glow and a few coins spilled */}
      <g transform="translate(1020 272) scale(.78)">
        <circle cy="-80" r="150" fill="url(#reward-glow)" />
        <ellipse cy="6" rx="112" ry="15" fill="#000" opacity=".13" />
        {/* the lid, thrown back: its inside faces us */}
        <path d="M-88 -92 L-76 -176 C-40 -196 40 -196 76 -176 L88 -92 Z" fill="#8a4a1c" />
        <path d="M-74 -100 L-64 -166 C-34 -182 34 -182 64 -166 L74 -100 Z" fill="#6e3913" />
        <path d="M-88 -92 L-76 -176 L-60 -184 L-72 -96 Z M88 -92 L76 -176 L60 -184 L72 -96 Z" fill="#e8a93a" />
        {/* the gold, above the rim */}
        <path d="M-84 -92 C-70 -126 -40 -134 -14 -128 C6 -146 40 -140 56 -124 C74 -126 84 -110 84 -92 Z" fill="#ffd45c" />
        <path d="M-60 -104 C-46 -118 -28 -120 -14 -114 M10 -124 C24 -130 40 -126 50 -116" stroke="#f5b82e" strokeWidth="5" fill="none" strokeLinecap="round" />
        {coin(-40, -122, 0.9)}
        {coin(18, -136, 0.9)}
        {coin(52, -112, 0.8)}
        {/* the box */}
        <rect x="-92" y="-94" width="184" height="96" rx="10" fill="#b8692a" />
        <rect x="-92" y="-94" width="184" height="18" rx="6" fill="#9b5520" />
        <path d="M-92 -44 H92" stroke="#9b5520" strokeWidth="4" />
        <rect x="-74" y="-94" width="16" height="96" fill="#e8a93a" />
        <rect x="58" y="-94" width="16" height="96" fill="#e8a93a" />
        <rect x="-74" y="-94" width="6" height="96" fill="#fff" opacity=".22" />
        <rect x="58" y="-94" width="6" height="96" fill="#fff" opacity=".22" />
        {/* the lock */}
        <rect x="-17" y="-82" width="34" height="38" rx="7" fill="#ffd45c" stroke="#d4901c" strokeWidth="3" />
        <circle cy="-68" r="5" fill="#7a3f17" />
        <path d="M-2.500 -66 H2.500 L4 -54 H-4 Z" fill="#7a3f17" />
        {/* spilled */}
        {coin(-120, 0, 0.9)}
        {coin(-98, 10, 0.7)}
        {coin(116, 4, 0.85)}
        {spark(-104, -168, 1)}
        {spark(108, -150, 0.8)}
        {spark(0, -214, 0.9)}
        {spark(-140, -96, 0.6)}
      </g>

      {/* trees */}
      {pine(640, 304, 0.9)}
      {pine(668, 298, 1.1, 1)}
      {pine(756, 290, 1)}
      {pine(780, 296, 0.8, 1)}
      {pine(1150, 330, 1.1)}
      {pine(1176, 336, 0.85, 1)}
      {round(400, 350, 1)}
      {round(600, 348, 0.8)}
      {round(880, 330, 0.9)}
    </svg>
  );
}
