"use client";

import { useT } from "@/lib/i18n";
import { badgeIcon, badgeTone } from "./BadgeMedal";
import { pick } from "./gap";

/** A badge row as it comes out of `EmployeeBadge` → `Badge`. */
export type EarnedBadge = {
  key: string;
  nameEn: string;
  nameTh: string | null;
  points: number;
  tone: string | null;
  icon?: string | null;
  earnedAt: Date | string;
};

export function BadgeTile({ badge }: { badge: EarnedBadge }) {
  const { tt, lang } = useT();
  const Icon = badgeIcon(badge);
  return (
    <div className="text-center">
      <div
        className={`grid h-28 place-items-center rounded-xl bg-gradient-to-br ${badgeTone(badge)}`}
      >
        <span className="grid size-14 place-items-center rounded-full bg-white/30 text-white">
          <Icon size={26} />
        </span>
      </div>
      <p className="mt-3 text-sm font-bold text-ink">
        {pick(lang, badge.nameEn, badge.nameTh)}
      </p>
      {badge.points > 0 ? (
        <p className="text-xs font-light text-muted">
          {tt(`+${badge.points} points`, `+${badge.points} แต้ม`)}
        </p>
      ) : null}
    </div>
  );
}
