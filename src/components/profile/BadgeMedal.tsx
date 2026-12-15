"use client";

import {
  Award,
  Crown,
  GraduationCap,
  HeartHandshake,
  Lightbulb,
  Medal,
  Puzzle,
  Route,
  Star,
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
};

/** One picture per badge, the same on every screen. */
export const badgeIcon = (key: string) => ICONS[key] ?? Medal;

/**
 * The seeded badges carry pale tones, and six of them plain grey, on which a
 * white icon disappears at medal size. Those get their own deep colours here; a
 * badge an administrator made keeps the tone it was given.
 */
const TONES: Record<string, string> = {
  "code-master": "from-[#2f6bff] to-[#e0772a]",
  "speed-demon": "from-[#f59300] to-[#e8410f]",
  "team-player": "from-[#1f8fff] to-[#0052cc]",
  "learning-champion": "from-[#00a35a] to-[#006bff]",
  mentor: "from-[#e8487f] to-[#a82a6b]",
  "innovation-leader": "from-[#e09400] to-[#b86a00]",
  "problem-solver": "from-[#0a9aa8] to-[#0b5f8a]",
  architect: "from-[#7a5af8] to-[#4a2fc0]",
  certified: "from-[#0b1b3f] to-[#006bff]",
  "path-finisher": "from-[#00a814] to-[#057a3c]",
  "self-aware": "from-[#8a4fe0] to-[#e0559b]",
};

export const badgeTone = (badge: { key: string; tone: string | null }) =>
  TONES[badge.key] ?? badge.tone ?? "from-brand to-brand-dark";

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
