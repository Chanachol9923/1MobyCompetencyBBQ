"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Play, PlayCircle } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, PageHeading, Progress } from "@/components/ui";
import { BIOMES } from "@/components/idp/biomes";
import { WorldMap } from "@/components/idp/WorldMap";
import { coverClass, coverPicture, pick, type CourseCategory } from "@/components/learning/model";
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
}: {
  goals: IdpGoalView[];
  certificates: CertificateOption[];
  /** the competency groups this person's role is assessed on: the lands */
  assessedGroups: CourseCategory[];
  /** every competency they are assessed on, goal or not */
  keeps: Keep[];
  /** the land to open on, from the address */
  land: string | null;
  /** the course studied most recently, chosen on the server */
  resume: ResumeCourse | null;
}) {
  const { tt, lang } = useT();
  const router = useRouter();
  const statusLabel = useStatusLabel();

  /** the goal whose details (evidence, other courses) are open */
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const details = goals.find((g) => g.id === detailsId) ?? null;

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
    window.history.replaceState(window.history.state, "", url);
  };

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

  return (
    <div className="-mb-16 min-h-full pb-16 transition-colors duration-700" style={{ background: groups.length ? BIOMES[land].wash : undefined }}>
    <div className="mx-auto max-w-[1200px] p-4 sm:p-6 lg:p-10">
      <PageHeading
        title={tt("Individual Development Plan", "แผนพัฒนารายบุคคล")}
        subtitle={tt(
          "Every stronghold is a competency. Clear the way inside to raise it.",
          "ป้อมแต่ละแห่งคือสมรรถนะหนึ่งด้าน บุกเข้าไปเคลียร์ให้ครบเพื่อเพิ่มระดับ",
        )}
        right={
          <Button variant="outline" onClick={() => router.push("/reports")}>
            {tt("View full report", "ดูรายงานฉบับเต็ม")}
          </Button>
        }
      />

      {groups.length ? (
        <WorldMap keeps={keeps} groups={groups} land={land} onLand={goTo} />
      ) : (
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

      {/* --------------------------------------------------- plan summary */}
      {/* one strip rather than four tiles: the plan at a glance, short on a phone */}
      <Card className="mt-6 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium text-ink">
              {tt("Plan progress", "ความคืบหน้าของแผน")}
            </p>
            <p className="text-2xl font-bold tabular-nums text-brand">{stats.avg}%</p>
          </div>
          <Progress className="mt-2" tone="brand" value={stats.avg} />
        </div>
        <dl className="grid grid-cols-4 gap-1.5 text-center sm:w-auto sm:gap-3">
          {(
            [
              ["onTrack", stats.onTrack, "text-brand"],
              ["atRisk", stats.atRisk, "text-amber"],
              ["overdue", stats.overdue, "text-accent"],
              ["complete", stats.complete, "text-success"],
            ] as const
          ).map(([key, n, tone]) => (
            <div key={key} className="flex min-w-0 flex-col-reverse rounded-lg bg-surface px-1 py-2 sm:min-w-20 sm:px-2">
              <dt className="truncate text-[11px] text-muted">{statusLabel(key)}</dt>
              <dd className={cn("text-xl font-bold tabular-nums", tone)}>{n}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {/* ------------------------------------------------ resume latest class */}
      {resume ? <ResumeCard resume={resume} /> : null}

      {/* ------------------------------------------------------- timeline */}
      {goals.length ? (
        <Card className="mt-8">
          <CardHeader
            title={tt("Development timeline", "ไทม์ไลน์การพัฒนา")}
            subtitle={tt("Each bar is a goal's time frame; the filled part is its progress",
              "แต่ละแท่งคือช่วงเวลาของเป้าหมาย ส่วนที่ทึบคือความคืบหน้า",
            )}
          />
          <div className="px-5 pb-5">
            <GoalTimeline goals={timelineGoals} onSelect={setDetailsId} />
          </div>
        </Card>
      ) : null}

      <GoalDetails goal={details} certificates={certificates} onClose={() => setDetailsId(null)} />
    </div>
    </div>
  );
}

/**
 * "Pick up where you left off": the course this person studied last (chosen
 * on the server, `getResumeCourse`), drawn with the same cover as its
 * catalogue card, and the next chapter to open.
 */
function ResumeCard({ resume }: { resume: ResumeCourse }) {
  const { t, tt, lang } = useT();
  const title = pick(lang, resume.titleEn, resume.titleTh);
  const href = resume.next ? `/lms/${resume.slug}?chapter=${resume.next.id}` : `/lms/${resume.slug}`;
  return (
    <section className="mt-6" aria-label={tt("Pick up where you left off", "เรียนต่อจากที่ค้างไว้")}>
      <Card className="grid overflow-hidden sm:grid-cols-[minmax(0,260px)_1fr]">
        <Link
          href={href}
          aria-label={tt(`Open ${resume.titleEn}`, `เปิดหลักสูตร ${title}`)}
          className={cn(
            "grid h-32 place-items-center bg-gradient-to-br text-white/90 transition-opacity hover:opacity-95 sm:h-full sm:min-h-44",
            coverClass(resume.cover),
          )}
          style={coverPicture(resume.cover)}
        >
          <PlayCircle size={44} strokeWidth={1.5} className="drop-shadow-md" />
        </Link>
        <div className="flex min-w-0 flex-col p-5">
          <p className="text-xs font-medium text-muted">
            {tt("Pick up where you left off", "เรียนต่อจากที่ค้างไว้")}
          </p>
          <h2 className="mt-1 truncate text-lg font-bold text-ink lg:text-xl" title={title}>
            {title}
          </h2>
          <p className="mt-1 truncate text-sm text-ink">
            {resume.next
              ? tt(
                  `Next: chapter ${resume.next.number} · ${resume.next.titleEn}`,
                  `ถัดไป: บทที่ ${resume.next.number} · ${pick(lang, resume.next.titleEn, resume.next.titleTh)}`,
                )
              : tt("Every chapter done — take the post-test or review", "เรียนครบทุกบทแล้ว — ทำแบบทดสอบหลังเรียนหรือทบทวน")}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <Progress className="flex-1" tone={resume.complete ? "success" : "brand"} value={resume.progress} />
            <span className="w-9 shrink-0 text-right text-xs font-medium tabular-nums text-ink">{resume.progress}%</span>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {tt(
              `${resume.doneCount} of ${resume.chapterCount} chapters · ${resume.hours}h`,
              `${resume.doneCount} จาก ${resume.chapterCount} บท · ${resume.hours} ชม.`,
            )}
          </p>
          <div className="mt-auto pt-4">
            <Link href={href} className="block sm:inline-block">
              <Button className="w-full sm:w-auto sm:min-w-40">
                <Play size={14} />
                {resume.complete ? tt("Review course", "ทบทวนหลักสูตร") : t("action.continue")}
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    </section>
  );
}
