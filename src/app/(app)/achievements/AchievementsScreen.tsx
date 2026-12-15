"use client";

import { useEffect, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import {
  Award,
  BookOpenCheck,
  Crown,
  Flame,
  Lock,
  Pin,
  Trophy,
  User,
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
import { BadgeMedal, badgeIcon, badgeTone, type PinnedBadge } from "@/components/profile/BadgeMedal";
import { Certificate } from "@/components/learning/Certificate";
import { useT } from "@/lib/i18n";
import { cn, formatNumber, initials } from "@/lib/utils";
import { setFeaturedBadge } from "@/server/engagement";
import type { AchievementsScreenData, BadgeCard, LeaderRow } from "./types";
import type { StreakPhase, StreakState } from "@/lib/streak";
import { StreakFlame, type FlameLook } from "@/components/streak/StreakFlame";
import { Burst } from "@/components/streak/StreakCheckIn";

/** how many rows the leaderboard shows before it needs "see all" */
const BOARD_SIZE = 10;

/**
 * Ranking, certificates and badges — all three from the database.
 *
 * The ranking is `SUM(PointLedger.delta)` per person, the certificates are rows
 * of the `Certificate` table scoped to what this viewer may see, and a badge is
 * "earned" either because somebody granted it or because the live counter its
 * `source` names has reached its `target`. Nothing here carries a cached flag.
 */
export function AchievementsScreen({ data }: { data: AchievementsScreenData }) {
  const { t, tt, lang } = useT();
  const [showAllBadges, setShowAllBadges] = useState(false);
  const [showTeamCerts, setShowTeamCerts] = useState(false);
  const [showFullBoard, setShowFullBoard] = useState(false);

  const {
    board,
    viewerRow,
    viewerStreak,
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

  // the profile links straight to the collection; the page streams in, so the
  // browser's own jump to the anchor has already missed it
  useEffect(() => {
    if (window.location.hash === "#badges") document.getElementById("badges")?.scrollIntoView();
  }, []);

  const visibleBoard = showFullBoard ? board : board.slice(0, BOARD_SIZE);
  const viewerOutsideBoard =
    viewerRow !== null && !visibleBoard.some((r) => r.isViewer);

  const shownCertificates = showTeamCerts
    ? certificates
    : certificates.filter((c) => c.isMine);

  const earned = badges.filter((b) => b.earned).length;
  const completion = Math.round((earned / Math.max(1, badges.length)) * 100);
  const visibleBadges = showAllBadges ? badges : badges.slice(0, 4);

  return (
    <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
      <PageHeading
        title={t("nav.achievements")}
        subtitle={tt(
          "Ranking, certificates and badges across the team",
          "อันดับคะแนน ใบรับรอง และเหรียญตราของทั้งทีม",
        )}
      />

      {/* ----------------------------------------------------------- podium */}
      <RotatingPodium board={board} />

      {/* ----------------------------------------------------------- streak */}
      <StreakCard streak={viewerStreak} />

      {/* ------------------------------------------------------ leaderboard */}
      <Card className="mb-10">
        <CardHeader
          title={tt("Leaderboard", "ตารางอันดับ")}
          subtitle={tt(
            `Top ${Math.min(BOARD_SIZE, board.length)} of ${board.length} employees, by points earned — spending points on rewards never lowers your rank`,
            `อันดับ ${Math.min(BOARD_SIZE, board.length)} จากพนักงาน ${board.length} คน จัดตามคะแนนที่สะสมได้ — การแลกของรางวัลไม่ทำให้อันดับลดลง`,
          )}
          right={
            board.length > BOARD_SIZE ? (
              <button
                type="button"
                onClick={() => setShowFullBoard((v) => !v)}
                className="text-sm text-muted transition-colors hover:text-brand max-lg:min-h-11"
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
              {tt("Nobody has earned points yet.", "ยังไม่มีใครได้รับคะแนน")}
            </li>
          ) : null}
        </ul>
      </Card>

      {/* ------------------------------------------------------ certificate */}
      <section className="mb-10">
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
              <Certificate
                key={c.id}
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

      {/* ------------------------------------------------------------ badges */}
      <section id="badges" className="scroll-mt-20">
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
                ) : earned ? (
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
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {visibleBadges.map((b) => (
              <BadgeTile key={b.id} badge={b} onPin={canPin ? pin : undefined} busy={pinning} />
            ))}
          </div>

          {badges.length > 4 ? (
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
  const pct = showProgress ? Math.round((b.current! / b.target!) * 100) : 0;

  return (
    <div className="flex flex-col">
      <div
        className={cn(
          "relative grid h-24 place-items-center rounded-xl bg-gradient-to-br",
          b.earned ? badgeTone(b) : "from-[#e6e6e6] to-[#f2f2f2]",
        )}
      >
        <span
          className={cn(
            "grid size-12 place-items-center rounded-full",
            b.earned ? "bg-white/25 text-white" : "bg-white/60 text-line-2",
          )}
        >
          <Icon size={24} />
        </span>
        {!b.earned ? (
          <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-white/80 text-muted">
            <Lock size={11} />
          </span>
        ) : null}
        {b.source !== "manual" ? (
          <span className="absolute left-2 top-2 rounded-full bg-white/85 px-1.5 py-0.5 text-[9px] font-bold text-brand">
            {tt("Live", "ล่าสุด")}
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
          {tt("Earned", "ได้รับแล้ว")}
        </p>
      ) : (
        <p className="mt-2 text-center text-[11px] font-medium text-muted">
          {tt("Not earned yet", "ยังไม่ได้รับ")}
        </p>
      )}
      {onPin ? (
        <div className="mt-auto flex justify-center pt-3">
        <button
          type="button"
          aria-pressed={b.pinned}
          // one that is pinned can always come off, even if it stopped counting as earned
          disabled={busy || (!b.earned && !b.pinned)}
          onClick={() => onPin(b.pinned ? null : b.id)}
          className={cn(
            "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors max-lg:min-h-11",
            b.pinned
              ? "border-brand bg-brand text-white hover:bg-brand-dark"
              : b.earned
                ? "border-brand text-brand hover:bg-brand-tint"
                : "cursor-not-allowed border-line bg-surface text-muted",
          )}
        >
          {b.earned || b.pinned ? <Pin size={13} /> : <Lock size={12} />}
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
        "flex items-center gap-3 rounded-xl px-4 py-3",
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
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-line-2/50 text-xs font-bold text-white">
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
      {row.isViewer ? <Pill tone="brand">{youLabel}</Pill> : null}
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

/* ------------------------------------------------------------------ streak */

/** counts from 0 up to `to`, easing out, once */
function useCountUp(to: number, ms = 900) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (to <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return n;
}

const LOOK_OF: Record<StreakPhase, FlameLook> = { lit: "fire", thawing: "ice", waiting: "ember", frozen: "ice", none: "ember" };

/**
 * The learning streak (src/lib/streak.ts): open the LMS each day to feed the
 * fire. 1–3 missed days freeze it, and it takes that many days in a row to
 * melt; more than 3 turn it to stone and it starts again. On arrival the flame pops in and bursts, the
 * number counts up and the week's days light one after another; tapping the
 * flame bursts it again.
 */
function StreakCard({ streak }: { streak: StreakState }) {
  const { tt, lang } = useT();
  const { days, phase, missed, lost, week, thaw } = streak;
  const icy = phase === "frozen" || phase === "thawing";
  const shown = useCountUp(days);
  const [bursts, setBursts] = useState(phase === "lit" ? 1 : 0);
  const look = phase === "none" && lost > 0 ? "stone" : LOOK_OF[phase];
  const dayLabels = week.map((_, i) =>
    new Date(Date.now() - (6 - i) * 86_400_000).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", {
      weekday: "narrow",
      timeZone: "Asia/Bangkok",
    }),
  );
  const left = thaw ? thaw.need - thaw.done : 0;
  const message =
    phase === "lit"
      ? tt("Fire fed today. Learn again tomorrow to keep it burning.", "วันนี้เติมไฟแล้ว พรุ่งนี้เข้าเรียนอีกเพื่อให้ไฟลุกต่อ")
      : phase === "waiting"
        ? tt("Open Learning today to feed the fire.", "เข้าหน้าการเรียนรู้วันนี้เพื่อเติมไฟ ไม่อย่างนั้นไฟจะแข็งตัว")
        : phase === "thawing"
          ? tt(`Melting: ${thaw!.done} of ${thaw!.need}. Learn ${left} more ${left === 1 ? "day" : "days"} in a row.`, `กำลังละลาย ${thaw!.done}/${thaw!.need} เข้าเรียนติดกันอีก ${left} วันไฟจะกลับมาลุก`)
          : phase === "frozen"
            ? thaw && thaw.done > 0
              ? tt(`Melting ${thaw.done} of ${thaw.need}. Learn today or it refreezes.`, `ละลายไป ${thaw.done}/${thaw.need} เข้าเรียนวันนี้ ไม่อย่างนั้นจะแข็งตัวใหม่`)
              : tt(`Frozen after ${missed} missed ${missed === 1 ? "day" : "days"}. Learn ${thaw?.need ?? 1} ${(thaw?.need ?? 1) === 1 ? "day" : "days"} in a row to melt it.`, `ไฟแข็งตัว (ขาด ${missed} วัน) เข้าเรียนติดกัน ${thaw?.need ?? 1} วันเพื่อละลาย`)
            : lost > 0
              ? tt(`Turned to stone: the ${lost}-day streak is gone. Learn today to start again.`, `ไฟกลายเป็นหิน สตรีค ${lost} วันหายไป เข้าเรียนวันนี้เพื่อเริ่มใหม่`)
              : tt("Open Learning every day to light your fire.", "เข้าหน้าการเรียนรู้ทุกวันเพื่อจุดไฟ");

  return (
    <Card className="mb-6 flex flex-col gap-4 overflow-hidden p-5 sm:flex-row sm:items-center">
      <div className="flex items-center gap-4 sm:w-64">
        <button
          type="button"
          onClick={() => phase === "lit" && setBursts((n) => n + 1)}
          className={cn(
            "animate-streak-pop relative grid size-16 shrink-0 place-items-center rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-brand",
            phase === "lit" ? "bg-gradient-to-b from-[#fff4e0] to-[#ffe2c2]" : icy ? "bg-[#e6f6ff]" : "bg-surface",
            phase === "lit" && "cursor-pointer",
          )}
          aria-label={tt(`${days}-day streak`, `ไฟต่อเนื่อง ${days} วัน`)}
        >
          <span key={bursts} className={cn(bursts > 1 && "animate-streak-whoosh")}>
            <StreakFlame look={look} size={34} />
          </span>
          {bursts > 0 && phase === "lit" ? <Burst key={`burst${bursts}`} scale={0.45} /> : null}
        </button>
        <div>
          <p
            className={cn(
              "text-4xl font-black leading-none tabular-nums",
              phase === "lit" ? "text-[#ff5a00]" : icy ? "text-[#3ea6f5]" : "text-ink",
            )}
          >
            {shown}
            <span className="ml-1.5 text-sm font-semibold text-muted">{tt(days === 1 ? "day" : "days", "วัน")}</span>
          </p>
          <p className="mt-1 text-xs font-medium text-muted">{tt("Learning streak", "ไฟการเรียนต่อเนื่อง")}</p>
          {thaw ? (
            <span className="mt-1.5 flex gap-1" aria-label={tt(`melted ${thaw.done} of ${thaw.need}`, `ละลาย ${thaw.done}/${thaw.need}`)}>
              {Array.from({ length: thaw.need }, (_, i) => (
                <span
                  key={i}
                  className={cn("animate-streak-dot h-1.5 w-6 rounded-full", i < thaw.done ? "bg-[#3ea6f5]" : "bg-[#d5ecfb]")}
                  style={{ "--delay": `${0.4 + i * 0.1}s` } as CSSProperties}
                />
              ))}
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex-1">
        <ol className="flex justify-between gap-1.5 sm:max-w-sm">
          {week.map((d, i) => {
            const isToday = i === week.length - 1;
            return (
              <li key={i} className="flex flex-1 flex-col items-center gap-1">
                <span
                  className={cn(
                    "animate-streak-dot grid size-8 place-items-center rounded-full",
                    d === "fire" ? "bg-[#fff1e3]" : d === "ice" ? "bg-[#e6f6ff]" : "bg-surface",
                    isToday && d !== "fire" && "ring-2 ring-[#ff8a1f]/50 ring-offset-1",
                  )}
                  style={{ "--delay": `${0.25 + i * 0.07}s` } as CSSProperties}
                >
                  {d === "fire" ? (
                    <StreakFlame size={14} alive={isToday} />
                  ) : d === "ice" ? (
                    <StreakFlame size={11} look="ice" alive={false} />
                  ) : null}
                </span>
                <span className={cn("text-[11px]", isToday ? "font-bold text-ink" : "text-muted")}>{dayLabels[i]}</span>
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-xs text-muted">{message}</p>
      </div>
    </Card>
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

/* ------------------------------------------------------------------ podium */

/** the rankings the podium takes turns showing */
type PodiumMetric = "points" | "streak" | "courses" | "certs";
const PODIUM_METRICS: { key: PodiumMetric; icon: typeof Trophy; en: string; th: string; unitEn: string; unitTh: string }[] = [
  { key: "points", icon: Trophy, en: "Points", th: "คะแนนสะสม", unitEn: "pts", unitTh: "คะแนน" },
  { key: "streak", icon: Flame, en: "Learning streak", th: "ไฟการเรียนต่อเนื่อง", unitEn: "days", unitTh: "วัน" },
  { key: "courses", icon: BookOpenCheck, en: "Courses finished", th: "หลักสูตรที่เรียนจบ", unitEn: "courses", unitTh: "หลักสูตร" },
  { key: "certs", icon: Award, en: "Certificates", th: "ใบรับรอง", unitEn: "certs", unitTh: "ใบ" },
];
const PODIUM_MS = 3500;

/**
 * Top three by points, then by streak, courses and certificates, taking turns
 * every few seconds under one big title that names the ranking. Hovering holds
 * it; a dot picks one. A ranking nobody has
 * scored in yet is skipped.
 */
function RotatingPodium({ board }: { board: LeaderRow[] }) {
  const { tt } = useT();
  const tops = PODIUM_METRICS.map((m) => ({
    ...m,
    top: board
      .filter((r) => r[m.key] > 0)
      .sort((x, y) => y[m.key] - x[m.key] || y.points - x.points)
      .slice(0, 3),
  })).filter((m) => m.top.length > 0);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const count = tops.length;
  useEffect(() => {
    if (count < 2 || held || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % count), PODIUM_MS);
    return () => clearTimeout(id);
  }, [index, held, count]);
  if (!count) return null;
  const current = tops[index % count];
  const top = current.top;

  return (
    <section className="mb-10" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
      {/* one line at every width, so the podium below never moves */}
      <h2 className="overflow-hidden text-center text-[clamp(1.75rem,8vw,3.75rem)] font-black leading-[1.45] tracking-tight text-ink">
        <span key={current.key} className="animate-podium-title inline-block whitespace-nowrap">
          {tt(current.en, current.th)}
        </span>
      </h2>
      {count > 1 ? (
        <div role="tablist" aria-label={tt("Ranking", "จัดอันดับตาม")} className="mb-5 flex justify-center">
          {tops.map((m, i) => {
            const active = i === index % count;
            return (
              <button
                key={m.key}
                role="tab"
                type="button"
                aria-selected={active}
                aria-label={tt(m.en, m.th)}
                title={tt(m.en, m.th)}
                onClick={() => setIndex(i)}
                className="group grid h-8 place-items-center px-1 max-lg:h-11"
              >
                <span
                  className={cn(
                    "relative block h-1.5 overflow-hidden rounded-full transition-[width,background-color] duration-300",
                    active ? "w-10 bg-amber/30" : "w-4 bg-line-2/60 group-hover:bg-line-2",
                  )}
                >
                  {active ? (
                    <span
                      key={`${index}-${held}`}
                      aria-hidden
                      className="absolute inset-0 origin-left bg-amber"
                      style={held ? undefined : { animation: `podium-timer ${PODIUM_MS}ms linear both` }}
                    />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
      <div key={current.key} className="flex items-end justify-center gap-3 sm:gap-6">
        {[top[1], top[0], top[2]].map((entry, slot) => {
          if (!entry) return null;
          const rank = (slot === 1 ? 1 : slot === 0 ? 2 : 3) as 1 | 2 | 3;
          return (
            <PodiumCard
              key={entry.employeeId}
              rank={rank}
              name={entry.name}
              badge={entry.badge}
              value={entry[current.key]}
              icon={current.icon}
              isYou={entry.isViewer}
              youLabel={tt("You", "คุณ")}
              unit={tt(current.unitEn, current.unitTh)}
            />
          );
        })}
      </div>
    </section>
  );
}

function PodiumCard({
  rank,
  name,
  badge,
  value,
  icon: Icon,
  isYou,
  youLabel,
  unit,
}: {
  rank: 1 | 2 | 3;
  name: string;
  badge: PinnedBadge | null;
  value: number;
  icon: typeof Trophy;
  isYou: boolean;
  youLabel: string;
  unit: string;
}) {
  const styles = {
    1: {
      card: "bg-gradient-to-b from-[#fbc25b] to-[#faa21b] h-[190px] sm:h-[210px]",
      badge: "bg-white text-amber border-amber",
      chip: "bg-[#e08d0c] text-white",
      glow: "shadow-[0_0_40px_rgba(250,162,27,.45)]",
    },
    2: {
      card: "bg-gradient-to-b from-[#d9dcdf] to-[#b9bec4] h-[150px] sm:h-[170px]",
      badge: "bg-white text-muted border-line-2",
      chip: "bg-[#9aa0a6] text-white",
      glow: "",
    },
    3: {
      card: "bg-gradient-to-b from-[#d6a071] to-[#b8763f] h-[150px] sm:h-[170px]",
      badge: "bg-white text-[#b8763f] border-[#b8763f]",
      chip: "bg-[#a0642f] text-white",
      glow: "",
    },
  }[rank];

  return (
    <div
      className="animate-podium-rise flex w-[110px] flex-col items-center sm:w-[150px]"
      style={{ animationDelay: `${rank === 1 ? 160 : rank === 2 ? 60 : 0}ms` }}
    >
      <span
        className={cn(
          "z-10 mb-[-16px] grid size-8 place-items-center rounded-full border-2 text-sm font-bold sm:size-10 sm:text-lg",
          styles.badge,
        )}
      >
        {rank}
      </span>
      <div
        className={cn(
          "flex w-full flex-col items-center justify-center gap-2 rounded-xl px-3 pb-3 pt-6",
          styles.card,
          styles.glow,
        )}
      >
        <span className="relative grid size-12 place-items-center rounded-full bg-white/25 sm:size-16">
          <User size={30} className="text-white" fill="currentColor" />
          {badge ? (
            <BadgeMedal badge={badge} size={26} className="absolute -bottom-1 -right-1.5" />
          ) : null}
        </span>
        <span className="w-full truncate text-center text-[11px] font-bold text-white sm:text-sm">
          {name}
          {isYou ? ` (${youLabel})` : ""}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-medium sm:px-2 sm:text-xs",
            styles.chip,
          )}
        >
          <Icon size={11} /> {formatNumber(value)} {unit}
        </span>
      </div>
    </div>
  );
}
