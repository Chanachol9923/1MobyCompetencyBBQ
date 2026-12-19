"use client";

import { readDesign } from "@/lib/badge-design";
import { BadgeArt } from "./BadgeArt";
import {
  Award,
  BookOpen,
  Brain,
  Code,
  Compass,
  Crown,
  Flag,
  Flame,
  FlameKindling,
  Gem,
  GraduationCap,
  HeartHandshake,
  Lightbulb,
  Medal,
  Mountain,
  Puzzle,
  Rocket,
  Route,
  Shield,
  Sparkles,
  Star,
  Sun,
  Target,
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
  icon?: string | null;
  design?: unknown;
};

/** The pictures an administrator can give a badge (`Badge.icon`), in the order the picker shows them. */
export const BADGE_ICONS: Record<string, typeof Trophy> = {
  trophy: Trophy,
  medal: Medal,
  award: Award,
  crown: Crown,
  star: Star,
  gem: Gem,
  sparkles: Sparkles,
  zap: Zap,
  flame: Flame,
  rocket: Rocket,
  target: Target,
  flag: Flag,
  mountain: Mountain,
  compass: Compass,
  route: Route,
  "graduation-cap": GraduationCap,
  "book-open": BookOpen,
  brain: Brain,
  lightbulb: Lightbulb,
  puzzle: Puzzle,
  code: Code,
  users: Users,
  "heart-handshake": HeartHandshake,
  shield: Shield,
  sun: Sun,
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
export const badgeIcon = (badge: { key: string; icon?: string | null }) =>
  (badge.icon ? BADGE_ICONS[badge.icon] : undefined) ?? ICONS[badge.key] ?? Medal;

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
  const Icon = badgeIcon(badge);
  const name = badge.nameEn; // a badge is always in English (owner, 2026-12-19)
  const design = readDesign(badge.design);
  if (design)
    return (
      <span role="img" aria-label={name} title={name} className={cn("inline-grid shrink-0 place-items-center", className, "ring-0 shadow-none")} style={{ width: size, height: size }}>
        <BadgeArt design={design} size={Math.round(size * 1.08)} title={name} />
      </span>
    );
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
