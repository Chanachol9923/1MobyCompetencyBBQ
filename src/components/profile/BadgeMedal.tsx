"use client";

import {
  Award,
  Crown,
  Flame,
  FlameKindling,
  Gem,
  GraduationCap,
  HeartHandshake,
  Lightbulb,
  Medal,
  Puzzle,
  Route,
  Star,
  Sun,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** The badge someone pinned beside their name, as the server hands it down. */
export type PinnedBadge = {
  key: string;
  nameEn: string;
  nameTh: string | null;
  tone: string | null;
};

const ICONS: Record<string, typeof Trophy> = {
  "code-master": Trophy,
  "speed-demon": Zap,
  "team-player": Users,
  "learning-champion": GraduationCap,
  mentor: HeartHandshake,
  "innovation-leader": Lightbulb,
  "problem-solver": Puzzle,
  architect: Crown,
  certified: Award,
  "path-finisher": Route,
  "self-aware": Star,
  "streak-7": Flame,
  "streak-30": FlameKindling,
  "streak-100": Gem,
  "streak-365": Sun,
};

/** One picture per badge, the same on every screen. */
export const badgeIcon = (key: string) => ICONS[key] ?? Medal;

export const badgeTone = (badge: { tone: string | null }) =>
  badge.tone ?? "from-brand to-brand-dark";

/** A pinned badge as a small round medal. Its name shows on hover. */
export function BadgeMedal({
  badge,
  size = 20,
  className,
}: {
  badge: PinnedBadge;
  size?: number;
  className?: string;
}) {
  const { lang } = useT();
  const Icon = badgeIcon(badge.key);
  const name = lang === "th" ? (badge.nameTh ?? badge.nameEn) : badge.nameEn;
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full bg-gradient-to-br text-white ring-2 ring-white",
        badgeTone(badge),
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.58)} strokeWidth={2.4} />
    </span>
  );
}
