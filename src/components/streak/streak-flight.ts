import { landingBurst, spawnFixed } from "@/components/streak/streak-fx";

/** It crouches and leaps, swings round in one long curve, and drops into the card. */
const LEAP = 480;
const FLOAT = 1650;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const bezier = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

/**
 * Takes the scene's flame into the streak card. `flyer` moves, `box` is the
 * square the flame stands in the middle of, `flame` the flame's width in it,
 * `fading` what travels with it but does not arrive, `home` the card's flame.
 *
 * Everything hangs from the foot of the flame, so it squashes onto its base.
 * Every frame aims at where the card is now, so the page may still move.
 */
export function flyHome({
  flyer,
  box,
  flame,
  fading,
  home,
  colors,
  onLand,
}: {
  flyer: HTMLElement;
  box: HTMLElement;
  flame: number;
  fading: HTMLElement | null;
  home: HTMLElement;
  colors: string[];
  onLand: () => void;
}) {
  const b = box.getBoundingClientRect();
  const f = flyer.getBoundingClientRect();
  // on a short screen the scene is drawn smaller, and so is every move in it
  const k = b.width / box.offsetWidth || 1;
  const fx = b.left + b.width / 2;
  const fy = b.top + b.height / 2 + flame * 1.25 * 0.5 * k;
  flyer.style.transformOrigin = `${(fx - f.left) / k}px ${(fy - f.top) / k}px`;

  const place = (x: number, y: number, scale: number, turn: number, sx: number, sy: number) => {
    flyer.style.transform = `translate(${(x - fx) / k}px, ${(y - fy) / k}px) rotate(${turn}deg) scale(${scale * sx}, ${scale * sy})`;
  };

  const t0 = performance.now();
  let lastEmber = 0;
  let embers = 0;
  let px = fx;
  let turn = 0;

  const tick = (now: number) => {
    if (!flyer.isConnected) return;
    const t = now - t0;
    const r = home.getBoundingClientRect();
    if (!home.isConnected || t >= LEAP + FLOAT) {
      flyer.style.opacity = "0";
      if (home.isConnected) settle(home, colors);
      return onLand();
    }
    const ex = r.left + r.width / 2;
    const ey = r.bottom;
    const end = r.width / (flame * k);

    if (t < LEAP) {
      const q = t / LEAP;
      const crouch = Math.sin(Math.min(1, q / 0.6) * Math.PI) * 0.16;
      const stretch = q > 0.6 ? ((q - 0.6) / 0.4) ** 2 * 0.14 : 0;
      place(fx, fy - stretch * 60, 1, 0, 1 + crouch * 0.7 - stretch * 0.5, 1 - crouch + stretch);
    } else {
      const q = (t - LEAP) / FLOAT;
      const p = easeInOut(q);
      const y0 = fy - 8.4;
      // out on the far side first, then over the top and down into the card
      const swing = (ex < fx ? 1 : -1) * Math.min(220, window.innerWidth * 0.24);
      const top = Math.max(110, Math.min(y0, ey) - 260);
      const x = bezier(fx, fx + swing, ex + swing * 0.35, ex, p);
      const y = bezier(y0, y0 - 190, top, ey, p);
      // shrinks evenly to the eye, not all at the end
      const scale = Math.pow(end, p);
      turn += (clamp((x - px) * 1.5, -22, 22) * (1 - q) - turn) * 0.14;
      px = x;
      const air = Math.sin(q * Math.PI);
      const pull = 0.14 * Math.exp(-9 * q);
      place(x, y, scale, turn, 1 - air * 0.05 - pull * 0.5, 1 + air * 0.09 + pull);
      if (fading) fading.style.opacity = String(clamp(1 - p / 0.3, 0, 1));
      if (now - lastEmber > 20) {
        lastEmber = now;
        const w = flame * k * scale;
        const size = Math.max(5, w * (0.08 + Math.random() * 0.1));
        spawnFixed(
          "animate-streak-trail rounded-full",
          {
            left: `${x + (Math.random() - 0.5) * w * 0.55}px`,
            top: `${y - w * (0.1 + Math.random() * 0.5)}px`,
            width: `${size}px`,
            height: `${size}px`,
            background: colors[embers++ % colors.length],
            boxShadow: `0 0 12px ${colors[1]}`,
          },
          750,
        );
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** The landing: sparks, the weight of the flame dying away, the card lighting up. */
function settle(home: HTMLElement, colors: string[]) {
  const r = home.getBoundingClientRect();
  landingBurst(r.left + r.width / 2, r.top + r.height * 0.58, colors, 1.9);
  home.style.transformOrigin = "50% 100%";
  home.animate(
    [
      { transform: "scale(1, 1)" },
      { transform: "scale(1.24, 0.72)", offset: 0.16 },
      { transform: "scale(0.88, 1.16)", offset: 0.4 },
      { transform: "scale(1.08, 0.93)", offset: 0.64 },
      { transform: "scale(0.98, 1.03)", offset: 0.83 },
      { transform: "scale(1, 1)" },
    ],
    { duration: 900, easing: "ease-in-out" },
  );
  home.closest<HTMLElement>("[data-streak-card]")?.animate(
    [
      { boxShadow: `0 0 0 0 ${colors[1]}99, 0 0 0 0 ${colors[1]}00` },
      { boxShadow: `0 0 0 3px ${colors[1]}88, 0 0 44px 6px ${colors[1]}66`, offset: 0.25 },
      { boxShadow: `0 0 0 3px ${colors[1]}00, 0 0 44px 6px ${colors[1]}00` },
    ],
    { duration: 1500, easing: "ease-out" },
  );
}
