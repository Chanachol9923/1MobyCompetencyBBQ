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
