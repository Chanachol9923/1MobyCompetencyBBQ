import { memo } from "react";
import { cn } from "@/lib/utils";
import type { Biome } from "./biomes";

/* The painted land behind the map and the ways inside it. Everything is drawn
   from a seed and rounded, so the server and the browser paint the same. */

const W = 1200;
const H = 760;
const round = (n: number) => Math.round(n * 10) / 10;

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** A rolling line of hills, filled down to the bottom. */
function hills(y: number, height: number, seed: number, steps = 6) {
  const r = seeded(seed);
  const pts = Array.from({ length: steps + 1 }, (_, i) => [(W / steps) * i, y + (r() - 0.5) * height] as const);
  let d = `M0 ${H} L0 ${round(pts[0]![1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    const mid = (x0 + x1) / 2;
    d += ` C${round(mid)} ${round(y0)} ${round(mid)} ${round(y1)} ${round(x1)} ${round(y1)}`;
  }
  return `${d} L${W} ${H} Z`;
}

type Peak = { x: number; top: number; left: number; right: number; base: number };

/** A row of sharp mountains. */
function peaks(y: number, tall: number, seed: number, n: number): Peak[] {
  const r = seeded(seed);
  return Array.from({ length: n }, (_, i) => {
    const x = (W / (n - 1)) * i + (r() - 0.5) * 70;
    const h = tall * (0.55 + r() * 0.45);
    return { x: round(x), top: round(y - h), left: round(h * (0.75 + r() * 0.3)), right: round(h * (0.75 + r() * 0.3)), base: y };
  });
}

const PeakShape = ({ p, light, dark, cap }: { p: Peak; light: string; dark: string; cap?: string }) => {
  const h = p.base - p.top;
  return (
    <g>
      <path d={`M${p.x - p.left} ${p.base} L${p.x} ${p.top} L${p.x + p.right} ${p.base} Z`} fill={light} />
      <path
        d={`M${p.x} ${p.top} L${p.x + p.right} ${p.base} L${p.x + p.right * 0.18} ${p.base} L${round(p.x - p.left * 0.06)} ${round(p.top + h * 0.55)} L${round(p.x + p.right * 0.08)} ${round(p.top + h * 0.3)} Z`}
        fill={dark}
      />
      {cap ? (
        <path
          d={`M${p.x} ${p.top} L${round(p.x - p.left * 0.3)} ${round(p.top + h * 0.3)} L${round(p.x - p.left * 0.14)} ${round(p.top + h * 0.25)} L${round(p.x - p.left * 0.04)} ${round(p.top + h * 0.37)} L${round(p.x + p.right * 0.1)} ${round(p.top + h * 0.24)} L${round(p.x + p.right * 0.28)} ${round(p.top + h * 0.3)} Z`}
          fill={cap}
        />
      ) : null}
    </g>
  );
};

/** Things standing about a band of ground, the nearer the larger. */
function scatter(seed: number, n: number, y: number, spread: number, size: number) {
  const r = seeded(seed);
  return Array.from({ length: n }, (_, i) => ({
    x: round((W / n) * (i + r() * 0.9)),
    y: round(y + (r() - 0.5) * spread),
    s: round(size * (0.7 + r() * 0.6)),
    k: r(),
  })).sort((a, b) => a.y - b.y);
}

const FOREST = {
  far: hills(236, 70, 11, 7),
  bands: [hills(300, 60, 23), hills(392, 70, 37), hills(500, 76, 51), hills(622, 70, 67), hills(724, 46, 83)],
  trees: [scatter(5, 30, 306, 26, 0.42), scatter(9, 22, 402, 36, 0.66), scatter(14, 15, 516, 44, 0.95), scatter(19, 10, 640, 40, 1.35)],
  shrooms: scatter(31, 11, 722, 26, 1),
};

const Tree = ({ x, y, s, k, tone }: { x: number; y: number; s: number; k: number; tone: [string, string, string] }) =>
  k > 0.45 ? (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="3" cy="2" rx="26" ry="6" fill="#04251a" opacity=".22" />
      <path d="M-4 2 L-3 -22 L4 -22 L6 2 Z" fill="#5d4426" />
      <circle cx="-15" cy="-34" r="17" fill={tone[1]} />
      <circle cx="15" cy="-33" r="18" fill={tone[2]} />
      <circle cx="0" cy="-50" r="23" fill={tone[1]} />
      <circle cx="-7" cy="-57" r="12" fill={tone[0]} />
      <circle cx="-19" cy="-39" r="7" fill={tone[0]} />
    </g>
  ) : (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="3" cy="2" rx="22" ry="5" fill="#04251a" opacity=".22" />
      <rect x="-3" y="-12" width="7" height="14" fill="#4f3a22" />
      <path d="M0 -86 L22 -42 L-22 -42 Z M0 -66 L27 -24 L-27 -24 Z M0 -46 L31 -6 L-31 -6 Z" fill={tone[1]} />
      <path d="M0 -86 L22 -42 L6 -42 L27 -24 L8 -24 L31 -6 L0 -6 Z" fill={tone[2]} />
    </g>
  );

function Forest() {
  const tones: [string, string, string][] = [
    ["#a8e6ac", "#78cd93", "#5cb580"],
    ["#7dd88c", "#45b56d", "#2f9a5b"],
    ["#57c877", "#26945a", "#177546"],
    ["#36a863", "#136a43", "#0b4f33"],
  ];
  const fills = ["#93dba0", "#62c282", "#37a065", "#1d7b4b", "#0e4f33"];
  return (
    <>
      <defs>
        <linearGradient id="fo-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d8f8a" />
          <stop offset=".5" stopColor="#7fd9b4" />
          <stop offset="1" stopColor="#fff6c4" />
        </linearGradient>
        <radialGradient id="fo-sun">
          <stop offset="0" stopColor="#fffbe0" />
          <stop offset=".3" stopColor="#fff3b0" stopOpacity=".75" />
          <stop offset="1" stopColor="#fff3b0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fo-river" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3ffe0" />
          <stop offset=".4" stopColor="#8ff0e2" />
          <stop offset="1" stopColor="#2bb5b8" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#fo-sky)" />
      <circle cx="800" cy="200" r="290" fill="url(#fo-sun)" />
      <path d={FOREST.far} fill="#9fe0c0" />
      {/* the old tree everything here grew from */}
      <g transform="translate(800 258)" opacity=".92">
        <path d="M-26 0 C-12 -34 -14 -66 -34 -92 L-18 -84 L-8 -104 L2 -84 L20 -100 L14 -78 C10 -50 12 -26 30 0 Z" fill="#5aa98a" />
        {[
          [-62, -104, 34], [-30, -132, 42], [14, -146, 46], [56, -124, 38], [82, -96, 26], [-6, -108, 36], [-88, -86, 20],
        ].map(([cx, cy, r]) => (
          <circle key={`${cx}`} cx={cx} cy={cy} r={r} fill="#6cc79f" />
        ))}
        {[[-42, -140, 20], [6, -164, 24], [50, -138, 18]].map(([cx, cy, r]) => (
          <circle key={`${cx}`} cx={cx} cy={cy} r={r} fill="#9be8be" />
        ))}
      </g>
      {FOREST.bands.map((d, i) => (
        <g key={i}>
          <path d={d} fill={fills[i]} />
          {i === 2 ? (
            <path
              d="M786 300 C760 340 690 350 700 396 C712 448 560 452 520 520 C480 590 620 620 600 700 C596 730 570 750 560 760 L720 760 C760 700 720 650 660 606 C620 570 660 530 730 490 C800 450 760 400 780 368 C792 346 806 320 800 300 Z"
              fill="url(#fo-river)"
              opacity=".9"
            />
          ) : null}
          {FOREST.trees[i]?.map((t) =>
            // none in the river
            i > 0 && Math.abs(t.x - (i === 1 ? 720 : i === 2 ? 620 : 640)) < 90 ? null : <Tree key={t.x} {...t} tone={tones[i]!} />,
          )}
        </g>
      ))}
      <g fill="#fffbd6" opacity=".16">
        <path d="M800 150 L300 760 L450 760 Z M800 150 L560 760 L660 760 Z M800 150 L960 760 L1100 760 Z M800 150 L40 620 L120 760 Z" />
      </g>
      {FOREST.shrooms.map((m) => (
        <g key={m.x} transform={`translate(${m.x} ${m.y}) scale(${m.s})`}>
          <path d="M-3 4 L-2 -12 L4 -12 L5 4 Z" fill="#f4ecd2" />
          <path d="M-15 -11 C-13 -29 15 -29 17 -11 Z" fill={m.k > 0.5 ? "#ff8f6b" : "#58e0d0"} />
          <circle cx="-4" cy="-18" r="2.400" fill="#fff" opacity=".85" />
          <circle cx="6" cy="-16" r="1.800" fill="#fff" opacity=".85" />
        </g>
      ))}
    </>
  );
}

const FORGE = {
  far: peaks(268, 150, 7, 9),
  bands: [hills(290, 46, 13, 9), hills(388, 60, 29, 8), hills(498, 64, 43, 7), hills(618, 60, 59, 7), hills(724, 40, 71, 6)],
  rocks: [scatter(3, 20, 300, 24, 0.42), scatter(8, 15, 404, 36, 0.68), scatter(17, 11, 518, 44, 1), scatter(22, 8, 642, 40, 1.4)],
};

const Spike = ({ x, y, s, k, tone }: { x: number; y: number; s: number; k: number; tone: [string, string] }) => (
  <g transform={`translate(${x} ${y}) scale(${k > 0.5 ? s : -s} ${s})`}>
    <ellipse cx="0" cy="2" rx="30" ry="6" fill="#140404" opacity=".3" />
    <path d="M-28 2 L-19 -30 L-10 -18 L2 -70 L14 -26 L20 -38 L30 2 Z" fill={tone[0]} />
    <path d="M2 -70 L14 -26 L20 -38 L30 2 L4 2 L8 -24 Z" fill={tone[1]} />
    {k > 0.7 ? <path d="M-9 2 L-4 -16 L-8 -22 L0 -40 L-1 -20 L3 -14 L0 2 Z" fill="#ff8a2a" opacity=".85" /> : null}
  </g>
);

const Cog = ({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) => (
  <g transform={`translate(${x} ${y})`} fill={fill}>
    {Array.from({ length: 10 }, (_, i) => (
      <rect key={i} x={-r * 0.13} y={-r * 1.18} width={r * 0.26} height={r * 0.34} rx={r * 0.04} transform={`rotate(${i * 36})`} />
    ))}
    <path fillRule="evenodd" d={`M0 ${-r} A${r} ${r} 0 1 1 -0.01 ${-r} Z M0 ${-r * 0.42} A${r * 0.42} ${r * 0.42} 0 1 0 0.01 ${-r * 0.42} Z`} />
  </g>
);

function Forge() {
  const fills = ["#a94a2c", "#833420", "#5f2218", "#401411", "#220a0a"];
  const tones: [string, string][] = [
    ["#8f4330", "#743123"],
    ["#703022", "#57221a"],
    ["#552019", "#3f1612"],
    ["#3b1311", "#270b0b"],
  ];
  return (
    <>
      <defs>
        <linearGradient id="fg-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a0f1c" />
          <stop offset=".45" stopColor="#a8341f" />
          <stop offset="1" stopColor="#ffc268" />
        </linearGradient>
        <radialGradient id="fg-glow">
          <stop offset="0" stopColor="#ffe9a0" />
          <stop offset=".3" stopColor="#ff9a3a" stopOpacity=".7" />
          <stop offset="1" stopColor="#ff6a1a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fg-lava" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff0a8" />
          <stop offset=".35" stopColor="#ffb02e" />
          <stop offset="1" stopColor="#f04a12" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#fg-sky)" />
      <circle cx="400" cy="170" r="300" fill="url(#fg-glow)" />
      {FORGE.far.map((p) => (
        <PeakShape key={p.x} p={p} light="#8a3528" dark="#6d2620" />
      ))}
      {/* the mountain the fire comes from */}
      <g fill="#5c1d22" opacity=".55">
        <circle cx="370" cy="40" r="46" />
        <circle cx="424" cy="14" r="58" />
        <circle cx="330" cy="6" r="40" />
        <circle cx="402" cy="72" r="30" />
      </g>
      <path d="M150 300 L340 106 L372 116 L400 108 L436 112 L462 104 L660 300 Z" fill="#6f2620" />
      <path d="M436 112 L462 104 L660 300 L470 300 L430 200 Z" fill="#521a19" />
      <path d="M340 106 L372 116 L400 108 L436 112 L462 104 C452 92 352 92 340 106 Z" fill="#ffd66b" />
      <path d="M392 108 C398 150 372 170 388 208 C398 240 380 262 392 300 L428 300 C420 262 436 236 422 206 C410 176 426 150 418 110 Z" fill="url(#fg-lava)" />
      {FORGE.bands.map((d, i) => (
        <g key={i}>
          <path d={d} fill={fills[i]} />
          {i === 1 ? <Cog x={985} y={408} r={76} fill="#5b2419" /> : null}
          {i === 2 ? <Cog x={140} y={560} r={96} fill="#471812" /> : null}
          {i === 2 ? (
            <path
              d="M392 296 C380 330 470 346 480 392 C492 446 640 440 660 506 C678 572 540 596 560 668 C568 704 590 734 596 760 L760 760 C730 700 700 664 730 618 C770 560 780 500 700 452 C620 408 560 420 548 372 C538 332 430 326 428 296 Z"
              fill="url(#fg-lava)"
            />
          ) : null}
          {FORGE.rocks[i]?.map((t) =>
            i > 0 && Math.abs(t.x - (i === 1 ? 520 : i === 2 ? 690 : 660)) < 110 ? null : <Spike key={t.x} {...t} tone={tones[i]!} />,
          )}
        </g>
      ))}
    </>
  );
}

const PEAKS = {
  stars: scatter(41, 46, 96, 190, 1),
  back: peaks(290, 200, 19, 8),
  front: peaks(330, 150, 27, 7),
  bands: [hills(318, 44, 15), hills(404, 64, 33), hills(512, 70, 47), hills(630, 64, 61), hills(728, 40, 79)],
  things: [scatter(6, 24, 326, 22, 0.4), scatter(12, 17, 420, 38, 0.64), scatter(18, 12, 532, 44, 0.95), scatter(25, 9, 652, 40, 1.35)],
};

const Frosty = ({ x, y, s, k, tone }: { x: number; y: number; s: number; k: number; tone: [string, string] }) =>
  k > 0.68 ? (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="2" rx="26" ry="6" fill="#14113a" opacity=".2" />
      <path d="M-22 2 L-26 -22 L-17 -36 L-9 -20 L-8 2 Z" fill="#86c9ff" />
      <path d="M-12 2 L-14 -46 L0 -72 L12 -44 L10 2 Z" fill="#a9dcff" />
      <path d="M0 -72 L12 -44 L10 2 L0 2 L2 -42 Z" fill="#6aa9f4" />
      <path d="M10 2 L12 -24 L21 -36 L27 -20 L22 2 Z" fill="#7cb8fb" />
      <path d="M-9 -44 L-2 -60 L-4 -14 Z" fill="#fff" opacity=".65" />
    </g>
  ) : (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="3" cy="2" rx="22" ry="5" fill="#14113a" opacity=".2" />
      <rect x="-3" y="-12" width="7" height="14" fill="#413a6b" />
      <path d="M0 -86 L22 -42 L-22 -42 Z M0 -66 L27 -24 L-27 -24 Z M0 -46 L31 -6 L-31 -6 Z" fill={tone[0]} />
      <path d="M0 -86 L22 -42 L6 -42 L27 -24 L8 -24 L31 -6 L0 -6 Z" fill={tone[1]} />
      <path d="M0 -86 L11 -64 L3 -68 L-3 -62 L-11 -64 Z M-27 -24 L-16 -42 L-8 -32 L-14 -26 Z M-31 -6 L-19 -24 L-9 -13 L-16 -8 Z" fill="#fff" />
    </g>
  );

function Summit() {
  const fills = ["#dcdcff", "#bcb9f7", "#9590e6", "#655dc4", "#322d7d"];
  const tones: [string, string][] = [
    ["#8f8ce0", "#7873cf"],
    ["#6d68c9", "#5650b1"],
    ["#4d47a6", "#3a348a"],
    ["#332e80", "#242062"],
  ];
  return (
    <>
      <defs>
        <linearGradient id="pk-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#141447" />
          <stop offset=".5" stopColor="#5a48bd" />
          <stop offset="1" stopColor="#ffc2e0" />
        </linearGradient>
        <linearGradient id="pk-aurora" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7dffd9" stopOpacity="0" />
          <stop offset=".6" stopColor="#7dffd9" stopOpacity=".5" />
          <stop offset="1" stopColor="#a58bff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="pk-moon">
          <stop offset="0" stopColor="#fff" stopOpacity=".75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill="url(#pk-sky)" />
      {PEAKS.stars.map((s) => (
        <circle key={s.x} cx={s.x} cy={s.y} r={round(0.8 + s.k * 1.600)} fill="#fff" opacity={round(0.4 + s.k * 0.6)} />
      ))}
      <path d="M-20 150 C160 40 320 190 520 96 C700 16 860 150 1220 50 L1220 130 C900 230 720 110 540 180 C340 260 170 130 -20 240 Z" fill="url(#pk-aurora)" />
      <circle cx="960" cy="104" r="120" fill="url(#pk-moon)" />
      <circle cx="960" cy="104" r="38" fill="#fffbe9" />
      <circle cx="948" cy="96" r="7" fill="#e9dfc8" />
      <circle cx="972" cy="116" r="5" fill="#e9dfc8" />
      {PEAKS.back.map((p) => (
        <PeakShape key={p.x} p={p} light="#8d84dc" dark="#7268c8" cap="#e9e6ff" />
      ))}
      {/* an island that forgot to come down */}
      <g transform="translate(250 128)">
        <path d="M-74 0 C-50 14 -34 48 -8 64 C18 46 44 18 70 0 Z" fill="#5b51b3" />
        <path d="M-8 64 C18 46 44 18 70 0 L10 0 Z" fill="#463c98" />
        <ellipse cx="-2" cy="0" rx="73" ry="13" fill="#eceaff" />
        <path d="M-26 -2 L-26 -32 L-16 -50 L-6 -32 L-6 -2 Z M2 -2 L2 -22 L9 -34 L16 -22 L16 -2 Z" fill="#b5aff0" />
        <path d="M-16 -50 L-6 -32 L-6 -2 L-15 -2 Z" fill="#8f87dc" />
      </g>
      {PEAKS.front.map((p) => (
        <PeakShape key={p.x} p={p} light="#b3adf0" dark="#948de0" cap="#fff" />
      ))}
      {PEAKS.bands.map((d, i) => (
        <g key={i}>
          <path d={d} fill={fills[i]} />
          {i === 2 ? (
            <path
              d="M620 330 C650 372 560 388 566 430 C572 480 720 486 716 548 C712 606 560 620 560 690 C560 722 576 744 580 760 L724 760 C716 700 790 650 806 580 C820 510 660 474 650 430 C642 396 690 366 650 330 Z"
              fill="#d9f3ff"
              opacity=".85"
            />
          ) : null}
          {PEAKS.things[i]?.map((t) =>
            i > 0 && Math.abs(t.x - (i === 1 ? 600 : i === 2 ? 700 : 660)) < 100 ? null : <Frosty key={t.x} {...t} tone={tones[i]!} />,
          )}
        </g>
      ))}
    </>
  );
}

const SCENES = { forest: Forest, forge: Forge, peaks: Summit };

/** The land itself, filling whatever box it is put in. */
export const BiomeScene = memo(function BiomeScene({ id, className }: { id: Biome["id"]; className?: string }) {
  const Scene = SCENES[id];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className={cn("absolute inset-0 h-full w-full", className)}
    >
      <Scene />
    </svg>
  );
});

const MOTES = (() => {
  const r = seeded(97);
  return Array.from({ length: 22 }, () => ({
    left: round(r() * 100),
    top: round(r() * 100),
    size: round(3 + r() * 5),
    time: round(6 + r() * 8),
    late: round(-r() * 14),
    sway: Math.round((r() - 0.5) * 90),
  }));
})();

/** What hangs in the air there: fireflies, sparks or snow. */
export function BiomeAir({ biome }: { biome: Biome }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {MOTES.map((m, i) => (
        <i
          key={i}
          className={`biome-mote biome-mote-${biome.id}`}
          style={
            {
              left: `${m.left}%`,
              top: biome.id === "forest" ? `${m.top}%` : undefined,
              width: m.size,
              height: m.size,
              animationDuration: `${m.time}s`,
              animationDelay: `${m.late}s`,
              "--sway": `${m.sway}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
