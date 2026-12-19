"use client";

import { useEffect, useState } from "react";
import { Plus, Users, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  CATEGORY_NAME,
  MAX_CONDITIONS,
  MAX_WAYS,
  METRIC_GROUPS,
  METRIC_INFO,
  newCondition,
  readRule,
  type BadgeRule,
  type Category,
  type Condition,
  type Metric,
} from "@/lib/badge-rule";
import { previewBadgeRule } from "@/server/admin-content";

const box = "h-9 rounded-lg border border-line bg-[var(--color-card)] px-2 text-sm text-ink outline-none focus:border-brand";

/**
 * What earns a badge, said as a sentence (owner, 2026-12-19): "Earn it when
 * 5 Core courses completed and 1 certificate", with "or another way" for a
 * second set. Shows how many people would have it today.
 */
export function RuleBuilder({
  rule,
  perCycle,
  badges,
  courses,
  onChange,
}: {
  courses: { id: string; titleEn: string; category: string }[];
  rule: BadgeRule;
  perCycle: boolean;
  /** other badges, for "already holds" (tiers) */
  badges: { key: string; nameEn: string }[];
  onChange: (rule: BadgeRule) => void;
}) {
  const { tt } = useT();
  const ways = rule.any;

  const setWays = (any: Condition[][]) => onChange({ any });
  const setCond = (w: number, i: number, c: Condition) =>
    setWays(ways.map((way, wi) => (wi === w ? way.map((x, ci) => (ci === i ? c : x)) : way)));
  const drop = (w: number, i: number) =>
    setWays(ways.map((way, wi) => (wi === w ? way.filter((_, ci) => ci !== i) : way)).filter((way) => way.length));

  // the live count, a moment after the rule stops changing
  const [reach, setReach] = useState<number | null>(null);
  const key = JSON.stringify(rule) + perCycle;
  useEffect(() => {
    const usable = readRule(rule);
    if (!usable) return setReach(null);
    let live = true;
    const id = setTimeout(() => {
      previewBadgeRule({ rule: usable, perCycle })
        .then((n) => live && setReach(n))
        .catch(() => live && setReach(null));
    }, 600);
    return () => {
      live = false;
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div>
      <p className="mb-2 text-xs text-muted">
        {perCycle
          ? tt("Counts only what happens in the current assessment cycle.", "นับเฉพาะสิ่งที่ทำในรอบการประเมินปัจจุบัน")
          : tt("Counts everything the person has done so far.", "นับทุกอย่างที่ทำมาทั้งหมด")}
      </p>
      <div className="space-y-2">
        {ways.map((way, w) => (
          <div key={w}>
            {w > 0 ? (
              <p className="my-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted">
                <span className="h-px flex-1 bg-line" />
                {tt("or", "หรือ")}
                <span className="h-px flex-1 bg-line" />
              </p>
            ) : null}
            <div className="rounded-xl border border-line/80 bg-surface/60 p-3">
              {way.map((c, i) => (
                <div key={i}>
                  {i > 0 ? <p className="my-1.5 pl-3 text-[11px] font-bold uppercase tracking-wide text-brand">{tt("and", "และ")}</p> : null}
                  <ConditionRow
                    c={c}
                    badges={badges}
                    courses={courses}
                    onChange={(next) => setCond(w, i, next)}
                    onRemove={() => drop(w, i)}
                  />
                </div>
              ))}
              {way.length < MAX_CONDITIONS ? (
                <button
                  type="button"
                  onClick={() => setWays(ways.map((x, wi) => (wi === w ? [...x, newCondition("certificates")] : x)))}
                  className="mt-2 inline-flex h-8 items-center gap-1 rounded-lg border border-dashed border-line px-3 text-xs font-bold text-brand hover:border-brand"
                >
                  <Plus size={13} />
                  {tt("Add a condition (and)", "เพิ่มเงื่อนไข (และ)")}
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {ways.length < MAX_WAYS ? (
          <button
            type="button"
            onClick={() => setWays([...ways, [newCondition()]])}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-3 text-xs font-bold text-ink hover:border-brand hover:text-brand"
          >
            <Plus size={13} />
            {ways.length ? tt("Or another way", "หรืออีกทางหนึ่ง") : tt("Add a trigger", "เพิ่ม trigger")}
          </button>
        ) : (
          <span />
        )}
        {reach !== null ? (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted" aria-live="polite">
            <Users size={13} />
            {tt(
              `${reach} ${reach === 1 ? "person meets" : "people meet"} this today`,
              `วันนี้มี ${reach} คนที่ทำได้ตามนี้`,
            )}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function ConditionRow({
  c,
  badges,
  courses,
  onChange,
  onRemove,
}: {
  c: Condition;
  badges: { key: string; nameEn: string }[];
  courses: { id: string; titleEn: string; category: string }[];
  onChange: (c: Condition) => void;
  onRemove: () => void;
}) {
  const { tt } = useT();
  const info = METRIC_INFO[c.m];
  const label = "text-[11px] font-semibold text-muted";
  return (
    <div className="rounded-lg border border-line/70 bg-[var(--color-card)] p-3">
      {/* what counts, with remove on the same line */}
      <div className="flex items-center gap-2">
        <select
          aria-label={tt("What counts", "สิ่งที่นับ")}
          value={c.m}
          onChange={(e) => onChange(newCondition(e.target.value as Metric))}
          className={cn(box, "min-w-0 flex-1 font-semibold")}
        >
          {METRIC_GROUPS.map((g) => (
            <optgroup key={g.en} label={tt(g.en, g.th)}>
              {g.metrics.map((m) => (
                <option key={m} value={m}>
                  {tt(METRIC_INFO[m].en, METRIC_INFO[m].th)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button
          type="button"
          onClick={onRemove}
          aria-label={tt("Remove this condition", "ลบเงื่อนไขนี้")}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink"
        >
          <X size={15} />
        </button>
      </div>
      {/* its settings, each labelled, on one tidy line */}
      <div className="mt-2.5 grid gap-2 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]">
        {info.course ? (
          <label className={cn(label, "sm:col-span-full")}>
            {tt("Course", "คอร์ส")}
            <select
              value={c.course ?? ""}
              onChange={(e) => onChange({ ...c, course: e.target.value })}
              className={cn(box, "mt-1 block w-full", !c.course && "text-muted")}
            >
              <option value="">{tt("Pick a course…", "เลือกคอร์ส…")}</option>
              {(Object.keys(CATEGORY_NAME) as Category[]).map((k) => (
                <optgroup key={k} label={CATEGORY_NAME[k]}>
                  {courses.filter((x) => x.category === k).map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.titleEn}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        ) : null}
        {info.badge ? (
          <label className={cn(label, "sm:col-span-full")}>
            {tt("Badge", "เหรียญ")}
            <select
              value={c.badge ?? ""}
              onChange={(e) => onChange({ ...c, badge: e.target.value })}
              className={cn(box, "mt-1 block w-full", !c.badge && "text-muted")}
            >
              <option value="">{tt("Pick a badge…", "เลือกเหรียญ…")}</option>
              {badges.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.nameEn}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {!info.badge && !info.course ? (
          <label className={label}>
            {tt(`At least (${info.unitEn})`, `อย่างน้อย (${info.unitTh})`)}
            <input
              type="number"
              min={1}
              value={c.n}
              onChange={(e) => onChange({ ...c, n: Math.max(1, Number(e.target.value) || 1) })}
              className={cn(box, "mt-1 block w-full tabular-nums")}
            />
          </label>
        ) : null}
        {info.score ? (
          <label className={label}>
            {tt("Lowest score (%)", "คะแนนขั้นต่ำ (%)")}
            <input
              type="number"
              min={1}
              max={100}
              value={c.score ?? 80}
              onChange={(e) => onChange({ ...c, score: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })}
              className={cn(box, "mt-1 block w-full tabular-nums")}
            />
          </label>
        ) : null}
        {info.cat ? (
          <label className={label}>
            {tt("Category", "หมวดหมู่")}
            <select
              value={c.cat ?? ""}
              onChange={(e) => onChange({ ...c, cat: (e.target.value || undefined) as Category | undefined })}
              className={cn(box, "mt-1 block w-full")}
            >
              <option value="">{tt("Any category", "ทุกหมวดหมู่")}</option>
              {(Object.keys(CATEGORY_NAME) as Category[]).map((k) => (
                <option key={k} value={k}>
                  {CATEGORY_NAME[k]}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
    </div>
  );
}
