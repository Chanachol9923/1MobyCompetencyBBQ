"use client";

import type { SideIsles } from "@/server/side-isles";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, EmptyState, Modal, PageHeading, Progress } from "@/components/ui";
import { DEEP } from "@/components/idp/WorldArt";
import { PlanHud } from "@/components/idp/PlanHud";
import { firstOf, WorldMap } from "@/components/idp/WorldMap";
import { pick, type CourseCategory } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import type { CertificateOption, IdpGoalView, ResumeCourse } from "@/server/learning";
import type { Keep } from "@/server/plan-world";
import { GoalDetails } from "./GoalDetails";
import { GoalTimeline, useStatusLabel } from "./GoalTimeline";
import { goalStatus } from "./status";
import { cn } from "@/lib/utils";

const GROUP_ORDER: CourseCategory[] = ["CORE", "FUNCTIONAL", "MANAGERIAL"];
const LAND = "land";

/**
 * The Individual Development Plan. The plan itself is a world to conquer
 * (owner, 2026-12-17): a land for each competency group and a stronghold for
 * each competency, entered at `/idp/<competency>`.
 *
 * Every figure on the screen is the one the server derived from what this
 * person finished. Nothing is recomputed here and nothing is stored.
 *
 * Goals come from the manager (Team Profile) and, automatically, from the
 * courses the assessment assigned (`syncAssignedGoals`); the owner does not
 * add, edit or delete goals (the product owner's decision: the system decides
 * what to study, from the position and career track). The learning evidence
 * panel is the only write to a goal this screen makes.
 */
export function IdpView({
  goals,
  certificates,
  resume,
  assessedGroups,
  keeps,
  land: asked,
  headFor,
  isles,
}: {
  goals: IdpGoalView[];
  certificates: CertificateOption[];
  /** the competency groups this person's role is assessed on: the lands */
  assessedGroups: CourseCategory[];
  /** every competency they are assessed on, goal or not */
  keeps: Keep[];
  /** the land to open on, from the address */
  land: string | null;
  /** the land to travel on to from there, after one was conquered */
  headFor: string | null;
  /** the course studied most recently, chosen on the server */
  resume: ResumeCourse | null;
  /** courses from the manager and of the person's own choosing, for the two small islands */
  isles?: SideIsles;
}) {
  const { tt, lang } = useT();
  const router = useRouter();
  const statusLabel = useStatusLabel();

  /** the goal whose details (evidence, other courses) are open */
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const details = goals.find((g) => g.id === detailsId) ?? null;
  const [timeline, setTimeline] = useState(false);

  /* ------------------------------------------------- overall plan stats */
  const stats = useMemo(() => {
    const now = Date.now();
    const acc = { complete: 0, onTrack: 0, atRisk: 0, overdue: 0 };
    goals.forEach((g) => (acc[goalStatus(g, now)] += 1));
    const avg = goals.length ? Math.round(goals.reduce((a, g) => a + g.progress, 0) / goals.length) : 0;
    return { ...acc, avg };
  }, [goals]);

  const groups = GROUP_ORDER.filter((g) => keeps.some((k) => k.group === g) && (assessedGroups.includes(g) || goals.some((x) => x.group === g)));
  const [land, setLand] = useState<CourseCategory>(
    () =>
      groups.find((g) => g.toLowerCase() === asked) ??
      groups.find((g) => goals.some((x) => x.group === g && !x.complete)) ??
      groups[0] ??
      "CORE",
  );
  const goTo = (g: CourseCategory) => {
    setLand(g);
    // coming back out of a stronghold lands in the same place
    const url = new URL(window.location.href);
    url.searchParams.set(LAND, g.toLowerCase());
    url.searchParams.delete("to");
    window.history.replaceState(window.history.state, "", url);
  };

  // "on to the next land" is said once: a refresh or Back does not travel again
  const [onTo] = useState(() => groups.find((g) => g.toLowerCase() === headFor) ?? null);
  useEffect(() => {
    if (!headFor) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("to");
    window.history.replaceState(window.history.state, "", url);
  }, [headFor]);

  const timelineGoals = useMemo(
    () =>
      goals.map((g) => ({
        id: g.id,
        startDate: g.startDate,
        dueDate: g.dueDate,
        progress: g.progress,
        name: pick(lang, g.competencyNameEn, g.competencyNameTh),
      })),
    [goals, lang],
  );

  // the dates of the whole plan, across the lands
  const timelineModal = (
  <Modal
    open={timeline}
    onClose={() => setTimeline(false)}
    width="max-w-4xl"
    title={tt("Development timeline", "ไทม์ไลน์การพัฒนา")}
    subtitle={tt("Each bar is a goal's time frame; the filled part is its progress. Press one for its details.", "แต่ละแท่งคือช่วงเวลาของเป้าหมาย ส่วนที่ทึบคือความคืบหน้า กดที่แท่งเพื่อดูรายละเอียด")}
  >
    <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="min-w-[200px] flex-1">
        <p className="flex items-baseline justify-between gap-3 text-sm font-medium text-ink">
          {tt("Plan progress", "ความคืบหน้าของแผน")}
          <b className="text-xl tabular-nums">{stats.avg}%</b>
        </p>
        <Progress className="mt-1.5" tone="brand" value={stats.avg} />
      </div>
      <dl className="flex gap-5 text-center">
        {(
          [
            ["onTrack", stats.onTrack, "text-brand"],
            ["atRisk", stats.atRisk, "text-amber"],
            ["overdue", stats.overdue, "text-accent"],
            ["complete", stats.complete, "text-success"],
          ] as const
        ).map(([key, n, tone]) => (
          <div key={key} className="flex flex-col-reverse">
            <dt className="text-xs text-muted">{statusLabel(key)}</dt>
            <dd className={cn("text-xl font-bold tabular-nums", tone)}>{n}</dd>
          </div>
        ))}
      </dl>
    </div>
    <GoalTimeline
      goals={timelineGoals}
      onSelect={(id) => {
        setTimeline(false);
        setDetailsId(id);
      }}
    />
  </Modal>
  );

  if (groups.length)
    // the map is the whole page (owner, 2026-12-18): the sea from edge to edge
    // under the bar at the top, the title on it, no box round the map
    return (
      <div className="idp-full -mb-16 flex flex-col pb-16 md:pb-0" style={{ background: DEEP.sea }}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pb-1 pt-3 text-white sm:px-6 lg:px-8">
          <div className="min-w-0">
            <h1 className="text-2xl font-medium tracking-tight">{tt("Individual Development Plan", "แผนพัฒนารายบุคคล")}</h1>
            <p className="text-sm text-white/75">
              {tt(
                "Each island is a group of competencies, each landmark on it one competency. Walk its trail to raise it.",
                "แต่ละเกาะคือสมรรถนะหนึ่งด้าน แต่ละจุดบนเกาะคือหนึ่งสมรรถนะ เดินตามเส้นทางข้างในให้ครบเพื่อเพิ่มระดับ",
              )}
            </p>
          </div>
          <Button variant="outline" onClick={() => router.push("/reports")}>
            {tt("View full report", "ดูรายงานฉบับเต็ม")}
          </Button>
        </div>
        <div className="idp-full-map min-h-0 flex-1">
          <WorldMap
            keeps={keeps}
            groups={groups}
            land={land}
            onLand={goTo}
            headFor={onTo}
            overview={!asked && !onTo}
            isles={isles}
            hud={<PlanHud goals={goals} land={land} resume={resume} next={firstOf(keeps, land)} onTimeline={() => setTimeline(true)} />}
          />
        </div>
        {timelineModal}
      </div>
    );

  return (
    <div className="-mb-16 min-h-full pb-16">
    <div className="mx-auto max-w-[1200px] p-4 sm:p-6 lg:px-10 lg:py-6">
      <PageHeading
        title={tt("Individual Development Plan", "แผนพัฒนารายบุคคล")}
        subtitle={tt(
          "Each island is a group of competencies, each landmark on it one competency. Walk its trail to raise it.",
          "แต่ละเกาะคือสมรรถนะหนึ่งด้าน แต่ละจุดบนเกาะคือหนึ่งสมรรถนะ เดินตามเส้นทางข้างในให้ครบเพื่อเพิ่มระดับ",
        )}
        right={
          <Button variant="outline" onClick={() => router.push("/reports")}>
            {tt("View full report", "ดูรายงานฉบับเต็ม")}
          </Button>
        }
      />

      {(
        <Card>
          <EmptyState
            title={tt("No development goals yet", "ยังไม่มีเป้าหมายการพัฒนา")}
            hint={tt(
              "Your goals are set for you. Courses are assigned from your assessment: where your supervisor's score is below the level your position and career role expect, the courses in between are added here. Your supervisor can also set goals.",
              "เป้าหมายถูกกำหนดให้คุณ คอร์สมอบหมายจากผลประเมิน: สมรรถนะที่หัวหน้าให้คะแนนต่ำกว่าระดับที่ตำแหน่งและสายงานของคุณคาดหวัง ระบบจะเพิ่มคอร์สที่ต้องเรียนไว้ที่นี่ หัวหน้าก็กำหนดเป้าหมายเพิ่มได้",
            )}
          />
        </Card>
      )}

      {timelineModal}

      <GoalDetails goal={details} certificates={certificates} onClose={() => setDetailsId(null)} />
    </div>
    </div>
  );
}
