"use client";

import { readDesign } from "@/lib/badge-design";
import { BadgeArt } from "@/components/profile/BadgeArt";
import { CourseQuest } from "@/components/learning/CourseQuest";
import { cn } from "@/lib/utils";
import type { ResumeCourse } from "@/server/learning";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BarChart3, User } from "lucide-react";
import { Button, Card, Progress } from "@/components/ui";
import { BadgeSlots, useBadgePins, type PinChoice } from "@/components/profile/BadgePins";
import type { EarnedBadge } from "@/components/profile/BadgeTile";
import { badgeIcon, badgeTone } from "@/components/profile/BadgeMedal";
import { formatDateLocale } from "@/lib/datetime";
import Link from "next/link";
import { CompetencyPanel } from "@/components/profile/CompetencyPanel";
import {
  HeatMapTable,
  type HeatCompetency,
} from "@/components/profile/HeatMapTable";
import {
  StrengthsPanel,
  type CourseHint,
} from "@/components/profile/StrengthsPanel";
import {
  COMPETENCY_GROUPS,
  pick,
  type CompetencyGroup,
  type GapRow,
} from "@/components/profile/gap";
import { useT } from "@/lib/i18n";
import { StreakCard } from "@/components/streak/StreakCard";
import type { Milestone, StreakState } from "@/lib/streak";

/** A heat-map row: the member plus their cells, keyed by competency id. */
export type TeamHeatRow = {
  id: string;
  name: string;
  position: string | null;
  cells: Record<
    string,
    { expected: number | null; self: number | null; manager: number | null; score: number | null }
  >;
};

export type DashboardGoal = {
  id: string;
  competencyId: string;
  competencyNameEn: string;
  competencyNameTh: string | null;
  courseTitleEn: string | null;
  courseTitleTh: string | null;
  fromLevel: number;
  toLevel: number;
  progress: number;
  complete: boolean;
};

type GroupedCompetency = HeatCompetency & { group: CompetencyGroup };

export function DashboardView({
  name,
  position,
  level,
  rows,
  resume,
  streak,
  track,
  goals,
  points,
  badges,
  choices,
  courses,
  team,
  teamCompetencies,
}: {
  name: string;
  position: string;
  level: string;
  rows: GapRow[];
  /** the course to pick up, for the small game beside the strengths */
  resume: ResumeCourse | null;
  streak: StreakState;
  track: Milestone[];
  goals: DashboardGoal[];
  points: number;
  badges: EarnedBadge[];
  /** what can be pinned beside the name; null for someone who cannot pin */
  choices: PinChoice[] | null;
  courses: CourseHint[];
  team: TeamHeatRow[];
  teamCompetencies: GroupedCompetency[];
}) {
  const { t, tt, lang, lv } = useT();
  const router = useRouter();
  const [group, setGroup] = useState<CompetencyGroup | null>(null);

  /**
   * Only the groups this person's career role is actually assessed on. A role
   * assessed on nothing (C Suite) still gets its team's groups, so the heat map
   * below has columns to show.
   */
  const groups = useMemo(
    () =>
      COMPETENCY_GROUPS.filter((g) =>
        rows.length
          ? rows.some((r) => r.group === g)
          : teamCompetencies.some((c) => c.group === g),
      ),
    [rows, teamCompetencies],
  );
  const activeGroup = group && groups.includes(group) ? group : groups[0];

  /** Heat map columns follow the group tab. */
  const heatCompetencies = useMemo(
    () => teamCompetencies.filter((c) => c.group === activeGroup),
    [teamCompetencies, activeGroup],
  );

  const isManager = team.length > 0;

  return (
    <div className="pb-12">
      {/* -------------------------------------------------------- hero banner */}
      <section className="bg-[linear-gradient(100deg,#0b1b3f_0%,#00306e_42%,#006bff_100%)] px-6 pb-16 pt-8 lg:px-10">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-4 gap-y-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white/20 text-white lg:size-16">
            <User size={32} />
          </span>
          <div className="min-w-0 flex-1 max-sm:min-w-[60%]">
            <h1 className="truncate text-2xl font-medium text-white lg:text-4xl">
              {name}
            </h1>
            <p className="mt-0.5 truncate text-sm font-light text-white/90 lg:text-lg">
              {position}
              {level ? ` (${lv(level)})` : ""}
            </p>
          </div>
          {choices ? <MyBadges choices={choices} /> : null}
        </div>
      </section>

      {/* ------------------------------------------------------- page content */}
      <div className="mx-auto -mt-10 max-w-[1200px] space-y-6 px-6 lg:px-10">
        {/* the streak, overlapping the hero */}
        <StreakCard streak={streak} track={track} />

        {/* --------------------------------------------- competency main card */}
        <Card className="p-5 lg:p-6">
          <CompetencyPanel
            rows={rows}
            groups={groups}
            group={activeGroup}
            onGroup={setGroup}
            action={
              <Button variant="outline" size="sm" onClick={() => router.push("/reports")}>
                <BarChart3 size={14} />
                {tt("View full report", "ดูรายงานฉบับเต็ม")}
              </Button>
            }
          />
        </Card>

        {/* ------------- automatic strengths / development areas, and the course in progress */}
        <div className={cn("grid items-stretch gap-6", resume && "lg:grid-cols-[minmax(0,1fr)_320px]")}>
        <StrengthsPanel
          rows={rows}
          goals={goals.map((g) => ({
            competencyId: g.competencyId,
            titleEn: g.courseTitleEn ?? g.competencyNameEn,
            titleTh: g.courseTitleTh ?? g.competencyNameTh,
          }))}
          courses={courses}
        />
        <CourseQuest course={resume} />
        </div>

        {/* ------------------------------------------------------- bottom grid */}
        {/* owner, 2026-12-19: this row looked odd. Each card now carries its
            own heading and a quiet "View all"; the badges are a short list of
            the latest, and the two stand side by side only where the heat map
            has room for its names and columns */}
        <div className="grid items-stretch gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
          {/* badges */}
          <Card className="flex min-w-0 flex-col p-5">
            <SectionHead title={t("nav.achievements")} href="/badges" />
              {badges.length ? (
                <ul className="divide-y divide-line/70">
                  {badges.slice(0, 4).map((b) => (
                    <BadgeRow key={`${b.key}-${String(b.earnedAt)}`} badge={b} />
                  ))}
                </ul>
              ) : (
                <div className="w-full text-center">
                  <p className="text-3xl font-bold text-brand">
                    {points.toLocaleString()}
                  </p>
                  <p className="mt-1 text-sm text-muted">{t("label.points")}</p>
                  <p className="mt-3 text-xs text-muted">
                    {tt(
                      "No badges earned yet — finish a course or an assessment to unlock the first one.",
                      "ยังไม่ได้รับเหรียญตรา เรียนจบหลักสูตรหรือทำการประเมินให้เสร็จเพื่อรับเหรียญแรก",
                    )}
                  </p>
                </div>
              )}
          </Card>

          {/* manager: heat map — employee: development plan */}
          <Card className="flex min-w-0 flex-col p-5">
            <SectionHead
              title={isManager ? tt("Team competency heat map", "ฮีตแมปสมรรถนะของทีม") : tt("My development plan", "แผนพัฒนาของฉัน")}
              href={isManager ? "/team-profile" : "/idp"}
            />
              {isManager ? (
                <HeatMapTable
                  className="flex-1"
                  members={team}
                  competencies={heatCompetencies}
                  scoreOf={(id, cid) =>
                    team.find((m) => m.id === id)?.cells[cid]?.score ?? null
                  }
                  expectedOf={(id, cid) =>
                    team.find((m) => m.id === id)?.cells[cid]?.expected ?? null
                  }
                />
              ) : (
                <ul className="flex flex-1 flex-col justify-between gap-3">
                  {goals.slice(0, 4).map((g) => (
                    <li
                      key={g.id}
                      className="rounded-lg border border-line/70 px-4 py-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="size-2.5 shrink-0 rounded-full bg-accent" />
                        <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">
                          {pick(lang, g.competencyNameEn, g.competencyNameTh)}
                        </span>
                        <span className="shrink-0 text-xs text-muted">
                          {g.progress}%
                        </span>
                      </div>
                      <p className="mt-0.5 truncate pl-[18px] text-xs text-muted">
                        {tt(
                          `Level ${g.fromLevel} → ${g.toLevel}`,
                          `ระดับ ${g.fromLevel} → ${g.toLevel}`,
                        )}
                        {g.courseTitleEn
                          ? ` · ${pick(lang, g.courseTitleEn, g.courseTitleTh)}`
                          : ""}
                      </p>
                      <Progress className="mt-2" tone="amber" value={g.progress} />
                    </li>
                  ))}
                  {goals.length === 0 ? (
                    <li className="py-8 text-center text-sm text-muted">
                      {tt(
                        "Your manager has not set a development plan yet.",
                        "หัวหน้ายังไม่ได้กำหนดแผนพัฒนาให้คุณ",
                      )}
                    </li>
                  ) : null}
                </ul>
              )}
          </Card>
        </div>
      </div>
    </div>
  );
}

/** A card's heading with a quiet way to the page it summarises. */
function SectionHead({ title, href }: { title: string; href: string }) {
  const { tt } = useT();
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="min-w-0 text-lg font-bold text-ink">{title}</h2>
      <Link href={href} className="inline-flex shrink-0 items-center gap-1 rounded-md text-sm font-semibold text-brand hover:underline">
        {tt("View all", "ดูทั้งหมด")} <ArrowRight size={14} aria-hidden />
      </Link>
    </div>
  );
}

/** One earned badge: its medal, its name, when, and what it paid. */
function BadgeRow({ badge }: { badge: EarnedBadge }) {
  const { tt, lang } = useT();
  const Icon = badgeIcon(badge);
  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      {readDesign(badge.design) ? (
        <BadgeArt design={readDesign(badge.design)!} size={48} className="shrink-0" />
      ) : (
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br text-white", badgeTone(badge))}>
          <Icon size={20} aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-ink">{pick(lang, badge.nameEn, badge.nameTh)}</span>
        <span className="block text-xs text-muted">{formatDateLocale(badge.earnedAt, lang === "th" ? "th-TH" : "en-GB")}</span>
      </span>
      {badge.points > 0 ? (
        <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-ink">
          {tt(`+${badge.points} pts`, `+${badge.points} แต้ม`)}
        </span>
      ) : null}
    </li>
  );
}

/** The three badges beside the name, changed right here. */
function MyBadges({ choices }: { choices: PinChoice[] }) {
  const { pins, save } = useBadgePins(choices);
  return <BadgeSlots choices={choices} pins={pins} onSave={save} size={56} onDark className="max-sm:pl-[72px]" />;
}
