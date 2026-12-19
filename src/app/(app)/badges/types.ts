import type { PinnedBadge } from "@/components/profile/BadgeMedal";
import type { Milestone, StreakPhase, StreakState } from "@/lib/streak";

/**
 * View models for `/badges` — leaderboard, certificates and badges.
 *
 * Kept out of `src/server/engagement.ts` for the same reason as the reward
 * types: a `"use server"` module may only export async functions.
 */

/** Where a badge's progress is measured from. Mirrors `Badge.source`. */
export type BadgeSourceValue =
  | "courses"
  | "certificates"
  | "assessments"
  | "paths"
  | "streak"
  | "manual";

export type LeaderRow = {
  rank: number;
  employeeId: string;
  name: string;
  position: string | null;
  /** the badges they pinned beside their name, three at most */
  badges: PinnedBadge[];
  points: number;
  isViewer: boolean;
  /** login streak (src/lib/streak.ts): days in the run, and its state */
  streak: number;
  streakPhase: StreakPhase;
  /** courses finished and certificates held, for the podium's other rankings */
  courses: number;
  certs: number;
};

export type CertificateCard = {
  id: string;
  code: string;
  titleEn: string;
  titleTh: string | null;
  holderName: string;
  isMine: boolean;
  score: number | null;
  /** ISO timestamp */
  issuedAt: string;
  kind: "COURSE" | "PATH" | "OTHER";
};

export type BadgeCard = {
  id: string;
  key: string;
  nameEn: string;
  nameTh: string | null;
  requirementEn: string | null;
  requirementTh: string | null;
  tone: string | null;
  icon?: string | null;
  /** a put-together badge (`readDesign`), else the plain medal */
  design?: unknown;
  points: number;
  source: BadgeSourceValue;
  /** null for a manual badge — there is no counter to measure it against */
  target: number | null;
  /** earned again every assessment cycle; otherwise once, for good */
  perCycle: boolean;
  /** held now — for a per-cycle badge, held for the current cycle */
  earned: boolean;
  /** how many times it was earned; a badge earned even once can be pinned */
  times: number;
  /** for an every-cycle badge, the cycles it was earned in, newest first ("2026-Q2") */
  cycles: string[];

  earnedAt: string | null;
  /** the live counter behind this badge, null when the badge is manual */
  current: number | null;
};

/** The four counters the badges derive from, shown to explain the progress. */
export type LiveCounters = {
  coursesCompleted: number;
  certificatesEarned: number;
  assessmentsSubmitted: number;
  pathsFinished: number;
  pathsAvailable: number;
};

/** The cycle the ranking counts. Times are in milliseconds; `endsAt` is the moment it is over. */
export type RankingCycle = {
  nameEn: string;
  nameTh: string | null;
  startsAt: number;
  endsAt: number;
  now: number;
};

export type BadgesScreenData = {
  /** points, courses and certificates of the current cycle only */
  board: LeaderRow[];
  cycle: RankingCycle | null;
  /** the viewer's own row, even when it falls outside the visible board */
  viewerRow: LeaderRow | null;
  /** the viewer's own streak, with the last seven days */
  viewerStreak: StreakState;
  /** every reward along the streak, up to the next one after today */
  track: Milestone[];
  certificates: CertificateCard[];
  myCertificateCount: number;
  /** own + direct reports', and only when the viewer may see the team at all */
  visibleCertificateCount: number;
  canSeeTeamCertificates: boolean;
  badges: BadgeCard[];
  /** false for an administrator, who has no place on the leaderboard */
  canPin: boolean;
  counters: LiveCounters;
};
