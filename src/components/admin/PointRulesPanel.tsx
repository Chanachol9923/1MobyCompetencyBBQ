"use client";

import { useState, useTransition } from "react";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { Button, Card, CardHeader } from "@/components/ui";
import { EarnPoints, type EarnPointsData } from "@/components/reward/EarnPoints";
import type { ActionResult } from "@/components/admin/admin-types";
import { savePointRules } from "@/server/admin-content";
import { MAX_RULE_POINTS, POINT_RULE_KEYS, type PointRuleKey, type PointRules } from "@/lib/point-rules";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type PointRulesData = {
  rules: PointRules;
  paths: { id: string; titleEn: string; titleTh: string | null; points: number }[];
  badges: EarnPointsData["badges"];
};

/** What the administrator typed and has not saved; kept by the screen so that
 *  changing tabs does not lose it. Empty text is a field being retyped. */
export type PointDraft = Record<string, string>;

const pathKey = (id: string) => `path:${id}`;

function savedOf(data: PointRulesData): Record<string, number> {
  return {
    ...data.rules,
    ...Object.fromEntries(data.paths.map((p) => [pathKey(p.id), p.points])),
  };
}

/** "How to earn points", with every amount an administrator's to set. */
export function PointRulesPanel({
  data,
  draft,
  onDraft,
  onResult,
  onBadges,
}: {
  data: PointRulesData;
  draft: PointDraft;
  onDraft: (next: PointDraft) => void;
  onResult: (result: ActionResult) => void;
  /** opens the list of badges, where each one's points are set */
  onBadges: () => void;
}) {
  const { t, tt, lang } = useT();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const saved = savedOf(data);
  const text = (key: string) => draft[key] ?? String(saved[key]);
  const valid = (key: string) => /^\d+$/.test(text(key)) && Number(text(key)) <= MAX_RULE_POINTS;
  // a field being retyped previews as what is saved
  const amount = (key: string) => (valid(key) ? Number(text(key)) : saved[key]!);
  const changed = Object.keys(saved).filter((k) => text(k) !== String(saved[k]));
  const broken = changed.some((k) => !valid(k));

  const set = (key: string, value: string) => {
    setError(null);
    onDraft({ ...draft, [key]: value });
  };

  const save = () =>
    startTransition(async () => {
      const res = await savePointRules({
        rules: Object.fromEntries(POINT_RULE_KEYS.map((k) => [k, amount(k)])) as PointRules,
        paths: data.paths.map((p) => ({ id: p.id, points: amount(pathKey(p.id)) })),
      });
      if (res.ok) {
        onDraft({});
        onResult(res);
      } else {
        setError(tt(res.error.en, res.error.th));
      }
    });

  const pathAmounts = data.paths.map((p) => amount(pathKey(p.id)));
  const preview: EarnPointsData = {
    rules: Object.fromEntries(POINT_RULE_KEYS.map((k) => [k, amount(k)])) as PointRules,
    badges: data.badges,
    paths: { min: Math.min(...pathAmounts, Infinity) || 0, max: Math.max(...pathAmounts, 0) },
  };

  const field = (key: string, label: string) => {
    const value = amount(key);
    const bad = !valid(key);
    return (
      <li key={key} className="flex items-center gap-3 py-2.5">
        <label htmlFor={`points-${key}`} className="min-w-0 flex-1 text-sm text-ink">
          {label}
        </label>
        <div
          className={cn(
            "flex shrink-0 items-center overflow-hidden rounded-lg border bg-white transition-colors",
            bad ? "border-coral" : draft[key] !== undefined && changed.includes(key) ? "border-brand" : "border-line",
          )}
        >
          <button
            type="button"
            aria-label={tt(`Less for: ${label}`, `ลดคะแนน: ${label}`)}
            disabled={busy || value <= 0}
            onClick={() => set(key, String(value - 1))}
            className="grid size-9 place-items-center text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35 max-lg:size-11"
          >
            <Minus size={14} />
          </button>
          <input
            id={`points-${key}`}
            inputMode="numeric"
            value={text(key)}
            disabled={busy}
            aria-invalid={bad}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => set(key, e.target.value.replace(/\D/g, "").slice(0, 4))}
            className="h-9 w-14 border-x border-line text-center text-sm font-medium tabular-nums text-ink outline-none focus:bg-brand-tint/50 max-lg:h-11"
          />
          <button
            type="button"
            aria-label={tt(`More for: ${label}`, `เพิ่มคะแนน: ${label}`)}
            disabled={busy || value >= MAX_RULE_POINTS}
            onClick={() => set(key, String(value + 1))}
            className="grid size-9 place-items-center text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35 max-lg:size-11"
          >
            <Plus size={14} />
          </button>
        </div>
      </li>
    );
  };

  const learning: [PointRuleKey, string][] = [
    ["chapter", tt("Finish a course chapter", "เรียนจบ 1 บทในคอร์ส")],
    ["preTest", tt("Take a pre-test", "ทำแบบทดสอบก่อนเรียน")],
    ["postTest", tt("Pass a post-test", "ผ่านแบบทดสอบหลังเรียน")],
    ["document", tt("Read a document to the end", "อ่านเอกสารจนจบ")],
    ["idpGoal", tt("Complete a development goal (IDP)", "ทำเป้าหมายในแผนพัฒนาสำเร็จ")],
  ];
  const fire: [PointRuleKey, string][] = [
    ["streakDay", tt("Every day the fire is fed", "เติมไฟในแต่ละวัน")],
    ["streak3", tt("3 days in a row", "ต่อเนื่องครบ 3 วัน")],
    ["streak14", tt("14 days", "ครบ 14 วัน")],
    ["streak60", tt("60 days", "ครบ 60 วัน")],
    ["streak180", tt("180 days", "ครบ 180 วัน")],
    ["streakLong", tt("500 days, and every 100 days after", "ครบ 500 วัน และทุก 100 วันหลังจากนั้น")],
  ];
  const heading = "text-sm font-bold text-ink";

  return (
    <Card className="mt-5">
      <CardHeader
        title={tt("How to earn points", "วิธีได้คะแนน")}
        subtitle={tt(
          "A change counts from the next award. Points people already have stay as they are. Set 0 to pay nothing.",
          "ค่าใหม่มีผลกับคะแนนที่ได้หลังจากบันทึก คะแนนที่พนักงานมีอยู่แล้วไม่เปลี่ยน ใส่ 0 หากไม่ต้องการให้คะแนน",
        )}
      />
      <div className="grid gap-x-12 gap-y-6 px-5 pb-5 lg:grid-cols-2">
        <section>
          <h4 className={heading}>{tt("Learning and development", "การเรียนและแผนพัฒนา")}</h4>
          <ul className="mt-1 divide-y divide-line/70">{learning.map(([k, label]) => field(k, label))}</ul>
        </section>
        <section>
          <h4 className={heading}>{tt("Learning fire", "ไฟแห่งการเรียนรู้")}</h4>
          <ul className="mt-1 divide-y divide-line/70">{fire.map(([k, label]) => field(k, label))}</ul>
        </section>
        {data.paths.length ? (
          <section>
            <h4 className={heading}>{tt("Training journey projects", "โปรเจกต์จบเส้นทางการเรียนรู้")}</h4>
            <ul className="mt-1 divide-y divide-line/70">
              {data.paths.map((p) => field(pathKey(p.id), lang === "th" ? (p.titleTh ?? p.titleEn) : p.titleEn))}
            </ul>
          </section>
        ) : null}
        <section>
          <h4 className={heading}>{tt("Badges", "เหรียญตรา")}</h4>
          <p className="mt-2.5 text-sm text-muted">
            {tt(
              "Each badge has its own points, the self assessment one included. They are set where the badge is.",
              "แต่ละเหรียญมีคะแนนของตัวเอง รวมถึงเหรียญจากการส่งแบบประเมินตนเอง ปรับได้ที่แท็บเหรียญตรา",
            )}
          </p>
          <button
            type="button"
            onClick={onBadges}
            className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline max-lg:min-h-11"
          >
            {tt("Set badge points", "ไปปรับคะแนนของเหรียญ")} <ArrowRight size={14} />
          </button>
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line/70 px-5 py-4">
        <p role="status" className={cn("mr-auto text-sm", error || broken ? "text-coral" : "text-muted")}>
          {error ??
            (broken
              ? tt(`Enter a whole number from 0 to ${MAX_RULE_POINTS}.`, `กรอกจำนวนเต็ม 0 ถึง ${MAX_RULE_POINTS}`)
              : changed.length
                ? tt(`${changed.length} not saved yet`, `แก้ไขแล้ว ${changed.length} รายการ ยังไม่ได้บันทึก`)
                : tt("Everything is saved", "บันทึกครบแล้ว"))}
        </p>
        <Button variant="outline" disabled={busy || !changed.length} onClick={() => onDraft({})}>
          {t("action.cancel")}
        </Button>
        <Button disabled={busy || broken || !changed.length} onClick={save}>
          {t("action.saveChanges")}
        </Button>
      </div>

      <div className="border-t border-line/70 p-5">
        <p className="mb-3 text-sm text-muted">{tt("What employees see on Rewards", "สิ่งที่พนักงานเห็นในหน้าของรางวัล")}</p>
        <EarnPoints data={preview} />
      </div>
    </Card>
  );
}
