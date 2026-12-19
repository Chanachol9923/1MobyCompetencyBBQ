import type { PinnedBadge } from "@/components/profile/BadgeMedal";

/** " — new badge: X (+50 points)", to finish a toast with; "" when there is none. */
export function badgeNotice(
  badges: (PinnedBadge & { points: number })[] | undefined,
  tt: (en: string, th: string) => string,
) {
  if (!badges?.length) return "";
  const paid = (n: number, unit: string) => (n ? ` (+${n} ${unit})` : "");
  return tt(
    `. New badge: ${badges.map((b) => b.nameEn + paid(b.points, "points")).join(", ")}`,
    ` ได้เหรียญตรา${badges.map((b) => (b.nameTh ?? b.nameEn) + paid(b.points, "คะแนน")).join(", ")}`,
  );
}
