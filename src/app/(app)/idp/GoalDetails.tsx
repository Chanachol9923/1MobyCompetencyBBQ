"use client";

import Link from "next/link";
import { MessageSquare, RefreshCw, Target } from "lucide-react";
import { Button, Modal, Pill, Progress } from "@/components/ui";
import { categoryDictKey, pick } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { APP_TIME_ZONE } from "@/lib/datetime";
import type { CertificateOption, IdpGoalView } from "@/server/learning";
import { GoalEvidencePanel } from "./GoalEvidence";
import { StatusPill } from "./GoalTimeline";
import { goalStatus, parseDate } from "./status";

export const ACTIVITY_LABEL: Record<IdpGoalView["activity"], { en: string; th: string }> = {
  ONLINE_COURSE: { en: "Online course", th: "เรียนออนไลน์" },
  COACHING: { en: "Coaching", th: "โค้ชชิ่ง" },
  ON_THE_JOB: { en: "On-the-job training", th: "ฝึกจากงานจริง" },
};

export const goalDate = (iso: string, lang: string) =>
  new Date(parseDate(iso)).toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", {
    timeZone: APP_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

/**
 * A goal in full: where it comes from, the courses that build its competency
 * and its evidence, which is the only thing the owner of the plan writes.
 */
export function GoalDetails({
  goal: details,
  certificates,
  onClose,
}: {
  goal: IdpGoalView | null;
  certificates: CertificateOption[];
  onClose: () => void;
}) {
  const { t, tt, lang } = useT();
  const goalName = (g: IdpGoalView) => pick(lang, g.competencyNameEn, g.competencyNameTh);
  const dateFmt = (iso: string) => goalDate(iso, lang);
  // the manager's stamp is "Assigned by NAME — note"; show the stamp in the
  // reader's language and the manager's own words as written
  const remarkText = (remark: string) => {
    const m = /^Assigned by (.+?)(?: — ([\s\S]*))?$/.exec(remark);
    if (!m) return remark;
    const stamp = tt(`Assigned by ${m[1]}`, `มอบหมายโดย ${m[1]}`);
    return m[2] ? `${stamp} — ${m[2]}` : stamp;
  };
  return (
    <Modal
      open={details !== null}
      onClose={onClose}
      width="max-w-2xl"
      title={details ? goalName(details) : ""}
      subtitle={
        details
          ? tt(
              `Level ${details.fromLevel} → ${details.toLevel} · ${dateFmt(details.startDate)} – ${dateFmt(details.dueDate)}`,
              `ระดับ ${details.fromLevel} → ${details.toLevel} · ${dateFmt(details.startDate)} – ${dateFmt(details.dueDate)}`,
            )
          : undefined
      }
      footer={
        <Button variant="outline" onClick={onClose}>
          {t("action.close")}
        </Button>
      }
    >
      {details ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={goalStatus(details)} />
            <Pill tone="neutral">
              {pick(lang, ACTIVITY_LABEL[details.activity].en, ACTIVITY_LABEL[details.activity].th)}
            </Pill>
            <Pill tone="neutral">{t(categoryDictKey(details.group))}</Pill>
          </div>

          {details.fromAssessment ? (
            <p className="flex items-start gap-2 rounded-lg bg-brand-tint px-3 py-2 text-xs text-brand">
              <Target size={13} className="mt-0.5 shrink-0" />
              <span>
                {tt(
                  "Assigned from your assessment: your score is below what your position expects, so this course was added to your plan automatically.",
                  "มอบหมายจากผลการประเมิน: คะแนนของคุณต่ำกว่าที่ตำแหน่งคาดหวัง ระบบจึงเพิ่มคอร์สนี้ในแผนของคุณโดยอัตโนมัติ",
                )}
              </span>
            </p>
          ) : details.remark ? (
            <p className="flex items-start gap-2 rounded-lg bg-surface px-3 py-2 text-xs text-muted">
              <MessageSquare size={13} className="mt-0.5 shrink-0" />
              <span>{remarkText(details.remark)}</span>
            </p>
          ) : null}

          {/* the plan's course first, then the others that build this competency */}
          {details.courses.length ? (
            <div>
              <p className="mb-2 text-xs font-bold text-ink">
                {tt("Courses for this competency", "หลักสูตรสำหรับสมรรถนะนี้")}
              </p>
              <ul className="divide-y divide-line rounded-lg border border-line">
                {details.courses.map((c) => {
                  const p = c.inPlan ? details.progress : c.progress;
                  return (
                    <li key={c.id}>
                      <Link
                        href={`/lms/${c.slug}`}
                        className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-surface"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink">
                            {pick(lang, c.titleEn, c.titleTh)}
                          </span>
                          <span className="block truncate text-[11px] text-muted">
                            {c.chapterCount} {tt("lessons", "บทเรียน")} · {c.hours}
                            {tt("h", " ชม.")}
                            {c.inPlan ? " · " + tt("in your plan", "อยู่ในแผนของคุณ") : ""}
                            {c.assigned ? " · " + tt("assigned", "ได้รับมอบหมาย") : ""}
                          </span>
                        </span>
                        <Progress className="w-16 shrink-0 sm:w-24" tone={p >= 100 ? "success" : "brand"} value={p} />
                        <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted">{p}%</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {details.courseId ? (
                <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-muted">
                  <RefreshCw size={12} className="shrink-0" />
                  {tt("Finishing the course in your plan completes this goal",
                    "เรียนหลักสูตรในแผนจบแล้ว เป้าหมายนี้จะเสร็จเอง",
                  )}
                </p>
              ) : null}
            </div>
          ) : null}

          <GoalEvidencePanel
            goalId={details.id}
            goalName={goalName(details)}
            planCourseId={details.courseId}
            items={details.evidence}
            certificates={certificates}
          />
        </div>
      ) : null}
    </Modal>
  );
}
