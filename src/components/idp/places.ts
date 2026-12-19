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
 * a wide bean with a soft dip in the front, so each has its own open
 * ground in the middle, and the landmarks keep to it.
 */
const ON: Record<"forest" | "forge" | "peaks", Record<number, [number, number][]>> = {
  // measured against each island picture (owner, 2026-12-20: some stood over the edge):
  // every landmark's base stays on the top ground, clear of the rim, the cove and the cliff
  forest: {
    1: [[50, 52]],
    2: [[34, 50], [66, 48]],
    3: [[26, 46], [50, 56], [74, 50]],
    4: [[24, 46], [43, 55], [58, 44], [78, 52]],
    5: [[22, 46], [40, 53], [52, 42], [64, 56], [80, 50]],
    6: [[20, 44], [38, 53], [44, 40], [56, 56], [66, 44], [82, 52]],
  },
  forge: {
    1: [[50, 56]],
    2: [[34, 54], [66, 58]],
    3: [[26, 46], [50, 62], [74, 50]],
    4: [[22, 46], [40, 64], [58, 42], [76, 56]],
    5: [[20, 44], [36, 64], [52, 42], [66, 64], [82, 50]],
    6: [[18, 46], [32, 64], [44, 40], [56, 66], [68, 44], [82, 54]],
  },
  peaks: {
    1: [[50, 48]],
    2: [[32, 50], [68, 48]],
    3: [[26, 50], [50, 46], [74, 50]],
    4: [[22, 50], [40, 46], [58, 50], [76, 46]],
    5: [[20, 50], [34, 44], [48, 52], [64, 44], [80, 50]],
    6: [[18, 50], [30, 44], [42, 52], [56, 44], [68, 52], [82, 46]],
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
