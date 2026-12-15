"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, Medal, User } from "lucide-react";
import { Button, Card, Pill, Progress, Stat, Tabs } from "@/components/ui";
import { BadgeMedal } from "@/components/profile/BadgeMedal";
import { BadgeTile, type EarnedBadge } from "@/components/profile/BadgeTile";
import {
  HeatMapTable,
  type HeatCompetency,
} from "@/components/profile/HeatMapTable";
import { RadarPanel } from "@/components/profile/RadarPanel";
import { SkillPointsList } from "@/components/profile/SkillPointsList";
import {
  StrengthsPanel,
  type CourseHint,
} from "@/components/profile/StrengthsPanel";
import {
  COMPETENCY_GROUPS,
  groupDictKey,
  pick,
  tallyByGroup,
  toRadarData,
  type CompetencyGroup,
  type GapRow,
} from "@/components/profile/gap";
import { useT } from "@/lib/i18n";
import { useViewer } from "@/lib/viewer";
import { PERMISSIONS, can } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { SmoothPanel } from "@/components/ui/SmoothPanel";

/** A heat-map row: the member plus their cells, keyed by competency id. */
export type TeamHeatRow = {
  id: string;
  name: string;
  nickname: string | null;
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
  cycleProgress,
  goals,
  points,
  badges,
  courses,
  team,
  teamCompetencies,
}: {
  name: string;
  position: string;
  level: string;
  rows: GapRow[];
  cycleProgress: number;
  goals: DashboardGoal[];
  points: number;
  badges: EarnedBadge[];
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

  const groupRows = useMemo(
    () => (activeGroup ? rows.filter((r) => r.group === activeGroup) : []),
    [rows, activeGroup],
  );

  const radar = useMemo(
    () => toRadarData(groupRows, lang),
    [groupRows, lang],
  );

  /** Heat map columns follow the group tab. */
  const heatCompetencies = useMemo(
    () => teamCompetencies.filter((c) => c.group === activeGroup),
    [teamCompetencies, activeGroup],
  );

  const isManager = team.length > 0;

  // each group is its own subject, so each gets its own count — scores are
  // never averaged, not inside a group and not across them
  const tallies = useMemo(() => tallyByGroup(rows), [rows]);
  const activeTally = tallies.find((g) => g.group === activeGroup);
  const bothRated = groupRows.filter((r) => r.self !== null && r.manager !== null);
  const agreed = bothRated.filter((r) => r.self === r.manager).length;
  const gaps = rows.filter((r) => r.score !== null && r.score < r.expected).length;
  const goalsDone = goals.filter((g) => g.complete).length;

  const groupLabel = (g: CompetencyGroup) => t(groupDictKey(g));

  return (
    <div className="pb-12">
      {/* -------------------------------------------------------- hero banner */}
      <section className="bg-[linear-gradient(100deg,#0b1b3f_0%,#00306e_42%,#006bff_100%)] px-6 pb-16 pt-8 lg:px-10">
        <div className="mx-auto flex max-w-[1200px] items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white/20 text-white lg:size-16">
            <User size={32} />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-medium text-white lg:text-4xl">
              {name}
            </h1>
            <p className="mt-0.5 truncate text-sm font-light text-white/90 lg:text-lg">
              {position}
              {level ? ` (${lv(level)})` : ""}
            </p>
            <PinnedBadgeChip />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- page content */}
      <div className="mx-auto -mt-10 max-w-[1200px] space-y-6 px-6 lg:px-10">
        {/* stat cards overlapping the hero */}
        <div
          className={cn(
            "grid items-stretch gap-4 sm:grid-cols-2 lg:gap-6",
            tallies.length >= 3 ? "lg:grid-cols-4" : "lg:grid-cols-3",
          )}
        >
          {tallies.map((g) => (
            <Stat
              key={g.group}
              label={groupLabel(g.group)}
              value={
                g.scored
                  ? tt(`${g.met} of ${g.total} on target`, `ถึงเป้า ${g.met} จาก ${g.total} ข้อ`)
                  : tt("Not rated yet", "ยังไม่มีคะแนน")
              }
              tone={g.scored === 0 ? "ink" : g.met === g.scored ? "success" : "amber"}
            />
          ))}
          <Stat
            label={
              goals.length
                ? tt("Goals met", "เป้าหมายที่สำเร็จ")
                : tt("Cycle completed", "ความคืบหน้ารอบประเมิน")
            }
            value={
              goals.length ? `${goalsDone}/${goals.length}` : `${cycleProgress}%`
            }
            delta={tt(`${gaps} ${gaps === 1 ? "gap" : "gaps"}`, `${gaps} ช่องว่าง`)}
          />
        </div>

        {/* --------------------------------------------- competency main card */}
        <Card className="p-5 lg:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {activeGroup ? (
              <Tabs
                variant="dark"
                value={activeGroup}
                onChange={setGroup}
                options={groups.map((g) => ({ value: g, label: groupLabel(g) }))}
              />
            ) : (
              <p className="text-sm text-muted">
                {tt("Your career role is not assessed on any competency.",
                  "บทบาทสายอาชีพของคุณไม่ได้ถูกประเมินสมรรถนะใด",
                )}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {activeTally?.scored ? (
                <Pill tone={activeTally.met === activeTally.scored ? "success" : "warn"}>
                  {tt(
                    `${activeTally.met} of ${activeTally.total} on target`,
                    `ถึงเป้า ${activeTally.met} จาก ${activeTally.total} ข้อ`,
                  )}
                </Pill>
              ) : null}
              {bothRated.length ? (
                <Pill tone="neutral">
                  {tt(
                    `Self and manager agree on ${agreed} of ${bothRated.length}`,
                    `ตนเองกับหัวหน้าให้ตรงกัน ${agreed} จาก ${bothRated.length} ข้อ`,
                  )}
                </Pill>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/reports")}
              >
                <BarChart3 size={14} />
                {tt("View full report", "ดูรายงานฉบับเต็ม")}
              </Button>
            </div>
          </div>

          <SmoothPanel swapKey={activeGroup ?? ""} className="mt-6 grid items-stretch gap-8 lg:grid-cols-2">
            <RadarPanel
              data={radar}
              height={300}
              label={activeGroup ? groupLabel(activeGroup) : undefined}
              fill
            />
            <SkillPointsList rows={groupRows} fill />
          </SmoothPanel>

          <p className="mt-5 text-xs text-muted">
            {tt("The manager's score is the official result; Self is your own rating. Competencies your role is not assessed on are hidden.",
              "คะแนนจากหัวหน้าคือผลอย่างเป็นทางการ ส่วน “ตนเอง” คือคะแนนที่คุณให้ตัวเอง สมรรถนะที่บทบาทของคุณไม่ได้ประเมินจะไม่แสดง",
            )}
          </p>
        </Card>

        {/* ------------------------- automatic strengths / development areas */}
        <StrengthsPanel
          rows={rows}
          goals={goals.map((g) => ({
            competencyId: g.competencyId,
            titleEn: g.courseTitleEn ?? g.competencyNameEn,
            titleTh: g.courseTitleTh ?? g.competencyNameTh,
          }))}
          courses={courses}
        />

        {/* ------------------------------------------------------- bottom grid */}
        <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
          {/* achievements */}
          <section className="flex min-w-0 flex-col">
            <h2 className="mb-4 text-lg text-ink">{t("nav.achievements")}</h2>
            <Card className="flex flex-1 items-center p-5">
              {badges.length ? (
                <div className="grid w-full grid-cols-2 gap-5">
                  {badges.slice(0, 2).map((b) => (
                    <BadgeTile key={b.key} badge={b} />
                  ))}
                </div>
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
            <Button
              className="mt-4 min-h-12 w-full py-3 text-base font-bold"
              onClick={() => router.push("/achievements")}
            >
              {t("action.viewMore")}
            </Button>
          </section>

          {/* manager: heat map — employee: development plan */}
          <section className="flex min-w-0 flex-col">
            <h2 className="mb-4 text-lg text-ink">
              {isManager
                ? tt("Team competency heat map", "ฮีตแมปสมรรถนะของทีม")
                : tt("My development plan", "แผนพัฒนาของฉัน")}
            </h2>
            <Card className="flex flex-1 flex-col p-4">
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
            <Button
              className="mt-4 min-h-12 w-full py-3 text-base font-bold"
              onClick={() => router.push(isManager ? "/team-profile" : "/idp")}
            >
              {t("action.viewMore")}
            </Button>
          </section>
        </div>
      </div>
    </div>
  );
}

/** The badge pinned to this profile, or the way to pin one. Opens the collection. */
function PinnedBadgeChip() {
  const viewer = useViewer();
  const { tt, lang } = useT();
  if (viewer.roleKey === "admin" || !can(viewer.permissions, PERMISSIONS.REDEEM_REWARDS)) {
    return null;
  }
  const badge = viewer.featuredBadge;
  return (
    <Link
      href="/achievements#badges"
      className={cn(
        "mt-2 inline-flex max-w-full items-center gap-2 rounded-full py-1 pl-1.5 pr-3 text-xs font-semibold text-white transition-colors focus-visible:outline-white",
        badge
          ? "bg-white/15 hover:bg-white/25"
          : "border border-dashed border-white/50 hover:bg-white/15",
      )}
    >
      {badge ? (
        <BadgeMedal badge={badge} size={22} className="ring-1" />
      ) : (
        <Medal size={16} className="ml-1" />
      )}
      <span className="truncate">
        {badge ? pick(lang, badge.nameEn, badge.nameTh) : tt("Pin a badge", "แปะเหรียญตรา")}
      </span>
    </Link>
  );
}
