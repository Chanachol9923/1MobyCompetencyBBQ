"use client";

import {
  Award,
  BookOpen,
  Castle,
  CheckCircle2,
  ClipboardList,
  FileText,
  Flame,
  Flag,
  Coins,
  Lightbulb,
  Milestone,
  Target,
  UserCheck,
} from "lucide-react";
import { useT } from "@/lib/i18n";
import type { PointRules } from "@/lib/point-rules";

/** The least and the most a kind of award pays; both 0 when there is none. */
export type PointRange = { min: number; max: number };

/** Everything the list needs: the rules, and what badges carry themselves. */
export type EarnPointsData = {
  rules: PointRules;
  badges: PointRange & { selfAssessment: number };
};

const range = ({ min, max }: PointRange) => (min < max ? `${min}–${max}` : String(max));

/**
 * "How to earn points", as employees see it on Rewards and as an administrator
 * previews it while changing the amounts. Something that pays nothing is left out.
 */
export function EarnPoints({ data }: { data: EarnPointsData }) {
  const { tt } = useT();
  const { rules, badges } = data;
  const lumps = [rules.streak3, rules.streak14, rules.streak60, rules.streak180, rules.streakLong].filter((p) => p > 0);
  const milestones = lumps.length ? { min: Math.min(...lumps), max: Math.max(...lumps) } : { min: 0, max: 0 };
  const rows = [
    { icon: BookOpen, points: String(rules.chapter), label: tt("Finish a course chapter", "เรียนจบ 1 บทในคอร์ส") },
    { icon: ClipboardList, points: String(rules.preTest), label: tt("Take a pre-test", "ทำแบบทดสอบก่อนเรียน") },
    { icon: CheckCircle2, points: String(rules.postTest), label: tt("Pass a post-test", "ผ่านแบบทดสอบหลังเรียน") },
    { icon: FileText, points: String(rules.document), label: tt("Read a document to the end", "อ่านเอกสารจนจบ") },
    { icon: Target, points: String(rules.idpGoal), label: tt("Complete a development goal (IDP)", "ทำเป้าหมายในแผนพัฒนาสำเร็จ") },
    { icon: Coins, points: String(rules.planChest), label: tt("Open a chest in your plan (IDP)", "เปิดหีบในแผนพัฒนา (IDP)") },
    { icon: Castle, points: String(rules.planKeep), label: tt("Complete a competency in your plan (IDP)", "เรียนครบทั้งสมรรถนะในแผนพัฒนา (IDP)") },
    { icon: Flame, points: String(rules.streakDay), label: tt("Feed the fire each day", "เข้ามาเติมไฟแต่ละวัน") },
    { icon: Milestone, points: range(milestones), label: tt("Keep the fire going for a set number of days", "เติมไฟติดกันครบตามจำนวนวันที่กำหนด") },
    { icon: UserCheck, points: String(badges.selfAssessment), label: tt("Submit your self assessment, every cycle", "ส่งแบบประเมินตนเอง ได้ทุกรอบ") },
    { icon: Award, points: range(badges), label: tt("Receive a badge, depending on the badge", "ได้รับเหรียญตรา คะแนนแล้วแต่เหรียญ") },
  ].filter((r) => r.points !== "0");

  return (
    <div className="rounded-xl bg-brand-tint/60 p-5">
      <p className="flex items-center gap-2 text-base font-medium text-ink">
        <Lightbulb size={18} className="shrink-0 text-amber" />
        {tt("How to earn points", "วิธีได้คะแนน")}
      </p>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          {tt("Nothing pays points at the moment.", "ช่วงนี้ยังไม่มีกิจกรรมที่ให้คะแนน")}
        </p>
      ) : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ icon: Icon, points, label }) => (
          <div key={label} className="flex items-center gap-3 rounded-lg border border-line/70 bg-white px-4 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-tint text-brand">
              <Icon size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium tabular-nums text-ink">+{points}</p>
              <p className="text-xs text-muted">{label}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
