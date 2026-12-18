/** Where the landmarks of one island stand, shared by the island map and the view from the sky. */

/** Where the strongholds stand on a wide screen, in percent, climbing from the front to the mountains. */
const WIDE: Record<number, [number, number][]> = {
  1: [[50, 56]],
  2: [[30, 67], [68, 44]],
  3: [[20, 68], [52, 56], [80, 40]],
  4: [[15, 68], [39, 44], [62, 69], [85, 40]],
  5: [[12, 68], [31, 42], [51, 70], [69, 40], [89, 62]],
  6: [[11, 70], [27, 42], [44, 70], [59, 40], [75, 69], [89, 40]],
};
export const wide = (n: number): [number, number][] =>
  WIDE[n] ?? Array.from({ length: n }, (_, i) => [8 + (84 / Math.max(1, n - 1)) * i, i % 2 ? 41 : 69]);
/**
 * Where the landmarks stand on each island, in percent of its 1200 x 760 box.
 * Each land has a shoreline of its own (owner, 2026-12-18): Core round with a
 * cove at the front left, Functional cut straight like broken ice, Managerial
 * a long sandbar with a spit at the front right, so each has its own open
 * ground in the middle, and the landmarks keep to it.
 */
const ON: Record<"forest" | "forge" | "peaks", Record<number, [number, number][]>> = {
  forest: {
    1: [[50, 58]],
    2: [[32, 62], [66, 48]],
    3: [[24, 56], [50, 68], [74, 52]],
    4: [[22, 54], [40, 68], [56, 46], [78, 58]],
    5: [[20, 54], [36, 66], [52, 46], [62, 70], [80, 56]],
    6: [[20, 54], [34, 66], [44, 46], [56, 72], [66, 48], [82, 58]],
  },
  forge: {
    1: [[50, 58]],
    2: [[32, 58], [66, 66]],
    3: [[24, 52], [48, 70], [74, 52]],
    4: [[22, 52], [40, 70], [58, 46], [76, 58]],
    5: [[20, 52], [36, 68], [52, 46], [60, 76], [80, 54]],
    6: [[20, 52], [34, 68], [44, 44], [56, 76], [66, 48], [82, 56]],
  },
  peaks: {
    1: [[50, 58]],
    2: [[32, 60], [66, 56]],
    3: [[24, 58], [48, 64], [72, 58]],
    4: [[22, 58], [40, 66], [56, 48], [74, 60]],
    5: [[20, 58], [36, 66], [50, 48], [60, 66], [80, 58]],
    6: [[18, 58], [32, 66], [42, 48], [56, 66], [64, 50], [80, 58]],
  },
};
export const spotsOn = (land: "forest" | "forge" | "peaks", n: number): [number, number][] => ON[land][n] ?? wide(n);

/** A road through the places, rounded at each. */
export function road(points: [number, number][]) {
  let d = `M${points[0]![0]} ${points[0]![1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p = points[Math.max(0, i - 1)]!;
    const a = points[i]!;
    const b = points[i + 1]!;
    const n = points[Math.min(points.length - 1, i + 2)]!;
    d += ` C${a[0] + (b[0] - p[0]) / 6} ${a[1] + (b[1] - p[1]) / 6} ${b[0] - (n[0] - a[0]) / 6} ${b[1] - (n[1] - a[1]) / 6} ${b[0]} ${b[1]}`;
  }
  return d;
}
