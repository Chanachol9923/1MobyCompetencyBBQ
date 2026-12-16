"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  Crown,
  Infinity as InfinityIcon,
  Lock,
  Pin,
  Repeat,
} from "lucide-react";
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeading,
  Pill,
  Progress,
} from "@/components/ui";
import { BadgeMedal, badgeIcon, badgeTone } from "@/components/profile/BadgeMedal";
import { Certificate } from "@/components/learning/Certificate";
import { useT } from "@/lib/i18n";
import { usePointedOut } from "@/lib/point-out";
import { cn, formatNumber, initials } from "@/lib/utils";
import { setFeaturedBadge } from "@/server/engagement";
import type { BadgeCard, BadgesScreenData, LeaderRow } from "./types";
import type { StreakPhase } from "@/lib/streak";
import { StreakFlame } from "@/components/streak/StreakFlame";
import { RotatingPodium } from "./Podium";
import { CycleTimer } from "./CycleTimer";
import { LOOK_OF, StreakCard } from "@/components/streak/StreakCard";

/** how many rows the leaderboard shows before it needs "see all" */
const BOARD_SIZE = 10;

/**
 * Ranking, certificates and badges — all three from the database.
 *
 * The ranking is `SUM(PointLedger.delta)` per person, the certificates are rows
 * of the `Certificate` table scoped to what this viewer may see, and the badges
 * come from `src/server/badges.ts`, which hands over any that are due first.
 */
export function BadgesScreen({ data }: { data: BadgesScreenData }) {
  const { t, tt, lang } = useT();
  const [showAllBadges, setShowAllBadges] = useState(false);
  const [showTeamCerts, setShowTeamCerts] = useState(false);
  const [showFullBoard, setShowFullBoard] = useState(false);

  const {
    board,
    cycle,
    viewerRow,
    viewerStreak,
    track,
    certificates,
    myCertificateCount,
    visibleCertificateCount,
    canSeeTeamCertificates,
    badges,
    canPin,
    counters,
  } = data;
  const [pinning, startPin] = useTransition();
  const [pinError, setPinError] = useState<{ en: string; th: string } | null>(null);
  const pin = (badgeId: string | null) =>
    startPin(async () => {
      const result = await setFeaturedBadge({ badgeId });
      setPinError(result.ok ? null : result.error);
    });
  const pinned = badges.find((b) => b.pinned) ?? null;

  // the profile links straight to the collection, the learning history to the certificates; the page streams in, so the
  // browser's own jump to the anchor has already missed it
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id === "badges" || id === "certificates") document.getElementById(id)?.scrollIntoView();
  }, []);

  const visibleBoard = showFullBoard ? board : board.slice(0, BOARD_SIZE);
  const viewerOutsideBoard =
    viewerRow !== null && !visibleBoard.some((r) => r.isViewer);

  const shownCertificates = showTeamCerts
    ? certificates
    : certificates.filter((c) => c.isMine);

  const earned = badges.filter((b) => b.earned).length;
  const completion = Math.round((earned / Math.max(1, badges.length)) * 100);
  const visibleBadges = showAllBadges ? badges : badges.slice(0, 8);

  // a notification about a badge brings it out from behind "see all"
  usePointedOut((id) => {
    if (!showAllBadges && badges.findIndex((b) => `badge-${b.key}` === id) >= 8) setShowAllBadges(true);
  });

  return (
    <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
      {/* the timer stands on the line of the page's name */}
      <div className="relative">
        <PageHeading
          title={t("nav.achievements")}
          subtitle={tt(
            "Ranking, certificates and badges across the team",
            "อันดับคะแนน ใบรับรอง และเหรียญตราของทั้งทีม",
          )}
        />
        {cycle ? <CycleTimer cycle={cycle} className="absolute right-0 top-0" /> : null}
      </div>

      {/* ----------------------------------------------------------- podium */}
      <RotatingPodium board={board} />

      {/* ----------------------------------------------------------- streak */}
      <StreakCard streak={viewerStreak} track={track} className="mb-10" />

      {/* ------------------------------------------------------ leaderboard */}
      <Card className="mb-10">
        <CardHeader
          title={tt("Leaderboard", "ตารางอันดับ")}
          subtitle={tt(
            `Top ${Math.min(BOARD_SIZE, board.length)} of ${board.length} employees, by points earned this cycle — spending points on rewards never lowers your rank`,
            `อันดับ ${Math.min(BOARD_SIZE, board.length)} จากพนักงาน ${board.length} คน จัดตามคะแนนที่ได้ในรอบนี้ — การแลกของรางวัลไม่ทำให้อันดับลดลง`,
          )}
          right={
            board.length > BOARD_SIZE ? (
              <button
                type="button"
                onClick={() => setShowFullBoard((v) => !v)}
                className="whitespace-nowrap text-sm text-muted transition-colors hover:text-brand max-lg:min-h-11"
              >
                {showFullBoard ? tt("Show less", "แสดงน้อยลง") : t("action.seeAll")}
              </button>
            ) : null
          }
        />
        <ul className="space-y-2 px-5 pb-5">
          {visibleBoard.map((row) => (
            <LeaderRowItem
              key={row.employeeId}
              row={row}
              youLabel={tt("You", "คุณ")}
              pointsLabel={t("label.points")}
            />
          ))}
          {viewerOutsideBoard && viewerRow ? (
            <>
              <li className="py-1 text-center text-xs text-line-2">···</li>
              <LeaderRowItem
                row={viewerRow}
                youLabel={tt("You", "คุณ")}
                pointsLabel={t("label.points")}
              />
            </>
          ) : null}
          {board.length === 0 ? (
            <li className="py-8 text-center text-sm text-muted">
              {tt("Nobody has earned points this cycle yet.", "รอบนี้ยังไม่มีใครได้รับคะแนน")}
            </li>
          ) : null}
        </ul>
      </Card>

      {/* ------------------------------------------------------------ badges */}
      <section id="badges" className="mb-10 scroll-mt-20">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-ink">
              {tt("Badge collection", "คลังเหรียญตรา")}
            </h2>
            <p className="text-xs text-muted">
              {tt(
                `${earned} of ${badges.length} badges earned`,
                `ได้รับแล้ว ${earned} จาก ${badges.length} เหรียญ`,
              )}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted">{tt("Completion", "ความคืบหน้า")}</p>
            <p className="text-2xl font-bold text-brand">{completion}%</p>
          </div>
        </div>

        <Card className="p-5">
          {canPin ? (
            <div className="mb-4 flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-surface px-4 py-3">
              {pinned ? (
                <BadgeMedal badge={pinned} size={32} />
              ) : (
                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-dashed border-line-2 text-muted">
                  <Pin size={14} />
                </span>
              )}
              <p className="min-w-0 flex-1 text-sm text-ink">
                {pinned ? (
                  <>
                    <b>{lang === "th" ? (pinned.nameTh ?? pinned.nameEn) : pinned.nameEn}</b>{" "}
                    {tt("shows beside your name", "แสดงข้างชื่อของคุณอยู่")}
                  </>
                ) : badges.some((b) => b.times > 0) ? (
                  tt("Pin a badge you earned and it shows beside your name on your profile and the leaderboard.", "เลือกเหรียญที่ได้รับแล้วมาแปะ 1 เหรียญ เหรียญจะแสดงข้างชื่อคุณในโปรไฟล์และตารางอันดับ")
                ) : (
                  tt("Earn your first badge to pin it beside your name.", "เมื่อได้รับเหรียญแรก คุณจะนำมาแปะข้างชื่อได้")
                )}
              </p>
              {pinError ? (
                <p role="alert" className="w-full text-xs font-medium text-accent">
                  {tt(pinError.en, pinError.th)}
                </p>
              ) : null}
            </div>
          ) : null}
          <p className="mb-4 text-xs text-muted">
            {tt(`Your progress: ${counters.coursesCompleted} courses completed · ${counters.certificatesEarned} certificates · ${counters.assessmentsSubmitted} self-assessments submitted · ${counters.pathsFinished} of ${counters.pathsAvailable} learning paths finished.`,
              `ความคืบหน้าของคุณ: เรียนจบ ${counters.coursesCompleted} หลักสูตร · ใบรับรอง ${counters.certificatesEarned} ใบ · ส่งแบบประเมินตนเอง ${counters.assessmentsSubmitted} ครั้ง · จบเส้นทางการเรียนรู้ ${counters.pathsFinished} จาก ${counters.pathsAvailable} เส้นทาง`,
            )}
          </p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:gap-5 lg:grid-cols-4">
            {visibleBadges.map((b) => (
              <BadgeTile key={b.id} badge={b} onPin={canPin ? pin : undefined} busy={pinning} />
            ))}
          </div>

          {badges.length > 8 ? (
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllBadges((v) => !v)}
                className="text-sm text-muted transition-colors hover:text-brand max-lg:min-h-11"
              >
                {showAllBadges ? tt("Show less", "แสดงน้อยลง") : t("action.seeAll")}
              </button>
            </div>
          ) : null}
        </Card>
      </section>

      {/* ------------------------------------------------------ certificate */}
      <section id="certificates" className="mb-10 scroll-mt-20">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-ink">
              {tt("Certificate", "ใบรับรอง")}
            </h2>
            <p className="text-xs text-muted">
              {canSeeTeamCertificates
                ? tt(
                    `${myCertificateCount} issued to you · ${visibleCertificateCount} across you and your direct reports`,
                    `ออกให้คุณแล้ว ${myCertificateCount} ใบ · รวมทีมของคุณ ${visibleCertificateCount} ใบ`,
                  )
                : tt(
                    `${myCertificateCount} issued to you`,
                    `ออกให้คุณแล้ว ${myCertificateCount} ใบ`,
                  )}
            </p>
          </div>
          {canSeeTeamCertificates ? (
            <button
              type="button"
              onClick={() => setShowTeamCerts((v) => !v)}
              className="text-sm text-muted transition-colors hover:text-brand max-lg:min-h-11"
            >
              {showTeamCerts
                ? tt("Show mine only", "แสดงเฉพาะของฉัน")
                : tt("Show my team's certificates", "แสดงใบรับรองของทีม")}
            </button>
          ) : null}
        </div>

        {shownCertificates.length ? (
          <div className="scroll-thin flex gap-5 overflow-x-auto pb-3">
            {shownCertificates.map((c) => (
              <div key={c.id} id={`certificate-${c.id}`}>
                <Certificate
                  recipient={c.holderName}
                  subject={lang === "th" ? (c.titleTh ?? c.titleEn) : c.titleEn}
                  score={c.score ?? undefined}
                  kind={
                    c.kind === "PATH"
                      ? tt("Learning path", "เส้นทางการเรียนรู้")
                      : tt("Course completion", "สำเร็จหลักสูตร")
                  }
                  date={c.issuedAt.slice(0, 10)}
                  onDownload={() => window.print()}
                />
              </div>
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState
              title={tt("No certificates yet", "ยังไม่มีใบรับรอง")}
              hint={tt(
                "Certificates are issued automatically when you pass a course post-test or finish a learning path.",
                "ระบบจะออกใบรับรองอัตโนมัติเมื่อคุณผ่านแบบทดสอบหลังเรียน หรือเรียนจบเส้นทางการเรียนรู้",
              )}
            />
            <div className="grid place-items-center pb-8">
              <Link href="/lms">
                <Button variant="outline">
                  {tt("Go to the LMS", "ไปที่ระบบการเรียนรู้")}
                </Button>
              </Link>
            </div>
          </Card>
        )}
      </section>

    </div>
  );
}

/* ---------------------------------------------------------------- badges */

function BadgeTile({
  badge: b,
  onPin,
  busy,
}: {
  badge: BadgeCard;
  /** absent for someone who cannot pin; null takes the badge off */
  onPin?: (badgeId: string | null) => void;
  busy: boolean;
}) {
  const { t, tt, lang } = useT();
  const Icon = badgeIcon(b.key);
  const showProgress = !b.earned && b.current !== null && b.target !== null;
  // had in an earlier cycle: still theirs to pin, still to earn this time
  const before = !b.earned && b.times > 0;
  const pct = showProgress ? Math.round((b.current! / b.target!) * 100) : 0;

  return (
    <div id={`badge-${b.key}`} className="flex flex-col">
      <div
        className={cn(
          "relative grid h-24 place-items-center rounded-xl bg-gradient-to-br",
          b.earned || before ? badgeTone(b) : "from-[#e6e6e6] to-[#f2f2f2]",
          before && "opacity-60",
        )}
      >
        <span
          className={cn(
            "grid size-12 place-items-center rounded-full",
            b.earned || before ? "bg-white/25 text-white" : "bg-white/60 text-line-2",
          )}
        >
          <Icon size={24} />
        </span>
        {!b.earned ? (
          <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-white/80 text-muted">
            <Lock size={11} />
          </span>
        ) : null}
        {b.times > 1 ? (
          <span className="absolute left-2 top-2 rounded-full bg-white px-2 py-0.5 text-xs font-extrabold tabular-nums text-ink">
            ×{b.times}
          </span>
        ) : null}
        {b.points ? (
          <span
            className={cn(
              "absolute bottom-2 right-2 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
              b.earned ? "bg-white text-ink" : "bg-white/80 text-muted",
            )}
          >
            +{b.points}
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "mt-2 text-center text-sm font-bold",
          b.earned ? "text-ink" : "text-muted",
        )}
      >
        {lang === "th" ? (b.nameTh ?? b.nameEn) : b.nameEn}
      </p>
      <p className="text-center text-xs text-muted">
        {(lang === "th" ? (b.requirementTh ?? b.requirementEn) : b.requirementEn) ?? ""}
      </p>
      <p className="mt-1.5 flex items-center justify-center gap-1 text-[11px] text-muted">
        {b.perCycle ? <Repeat size={11} /> : <InfinityIcon size={12} />}
        {b.perCycle ? tt("Earn it every cycle", "รับใหม่ได้ทุกรอบ") : tt("Yours for good", "ได้แล้วเก็บถาวร")}
      </p>
      {showProgress ? (
        <div className="mt-2">
          <div className="mb-1 flex justify-between text-[11px] text-muted">
            <span>{t("label.progress")}</span>
            <span>
              {b.current}/{b.target}
            </span>
          </div>
          <Progress value={pct} />
        </div>
      ) : b.earned ? (
        <p className="mt-2 text-center text-[11px] font-medium text-success">
          {b.perCycle ? tt("Earned this cycle", "ได้รับแล้วในรอบนี้") : tt("Earned", "ได้รับแล้ว")}
        </p>
      ) : (
        <p className="mt-2 text-center text-[11px] font-medium text-muted">
          {before ? tt("Not yet this cycle", "รอบนี้ยังไม่ได้รับ") : tt("Not earned yet", "ยังไม่ได้รับ")}
        </p>
      )}
      {onPin ? (
        <div className="mt-auto flex justify-center pt-3">
        <button
          type="button"
          aria-pressed={b.pinned}
          // one that is pinned can always come off
          disabled={busy || (!b.times && !b.pinned)}
          onClick={() => onPin(b.pinned ? null : b.id)}
          className={cn(
            "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors max-lg:min-h-11",
            b.pinned
              ? "border-brand bg-brand text-white hover:bg-brand-dark"
              : b.times
                ? "border-brand text-brand hover:bg-brand-tint"
                : "cursor-not-allowed border-line bg-surface text-muted",
          )}
        >
          {b.times || b.pinned ? <Pin size={13} /> : <Lock size={12} />}
          {b.pinned ? tt("Pinned · take off", "แปะอยู่ · เอาออก") : tt("Pin to profile", "แปะที่โปรไฟล์")}
        </button>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------ leaderboard */

function LeaderRowItem({
  row,
  youLabel,
  pointsLabel,
}: {
  row: LeaderRow;
  youLabel: string;
  pointsLabel: string;
}) {
  const place = row.rank - 1;
  return (
    <li
      className={cn(
        "flex items-center gap-2 rounded-xl px-3 py-3 sm:gap-3 sm:px-4",
        row.isViewer
          ? "border border-amber/50 bg-gradient-to-r from-brand-tint via-white to-amber/20"
          : "bg-surface/60",
      )}
    >
      <span
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold",
          place === 0 && "bg-amber text-white",
          place === 1 && "bg-line-2 text-white",
          place === 2 && "bg-[#c98a53] text-white",
          place > 2 && "bg-white text-muted",
        )}
      >
        {place === 0 ? <Crown size={14} /> : row.rank}
      </span>
      <span className="hidden size-8 shrink-0 place-items-center rounded-full bg-line-2/50 sm:grid text-xs font-bold text-white">
        {initials(row.name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-bold text-ink">{row.name}</span>
          {row.badge ? <BadgeMedal badge={row.badge} size={20} className="ring-1" /> : null}
        </span>
        {row.position ? (
          <span className="block truncate text-[10px] text-muted">{row.position}</span>
        ) : null}
      </span>
      {/* on a phone the highlighted row says it, and the name needs the room */}
      {row.isViewer ? (
        <span className="max-sm:hidden">
          <Pill tone="brand">{youLabel}</Pill>
        </span>
      ) : null}
      <StreakChip days={row.streak} phase={row.streakPhase} />
      <span className="shrink-0 text-right">
        <span className="block text-lg font-bold leading-none text-ink">
          {formatNumber(row.points)}
        </span>
        <span className="text-[11px] text-muted">{pointsLabel}</span>
      </span>
    </li>
  );
}

function StreakChip({ days, phase }: { days: number; phase: StreakPhase }) {
  const { tt } = useT();
  if (days <= 0 || phase === "none") return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums",
        phase === "lit" ? "bg-[#fff1e3] text-[#ff5a00]" : phase === "frozen" || phase === "thawing" ? "bg-[#e6f6ff] text-[#2b8fd9]" : "bg-surface text-muted",
      )}
      title={
        phase === "frozen" || phase === "thawing"
          ? tt(`${days}-day streak, frozen`, `ไฟต่อเนื่อง ${days} วัน (แข็งตัว)`)
          : tt(`${days}-day learning streak`, `เรียนต่อเนื่อง ${days} วัน`)
      }
    >
      <StreakFlame size={10} look={LOOK_OF[phase]} alive={false} />
      {days}
    </span>
  );
}
