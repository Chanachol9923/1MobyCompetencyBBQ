"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Lock, Plus, X } from "lucide-react";
import { Field, Input, Pill, Select, Textarea } from "@/components/ui";
import { Locked, Step } from "@/components/ui/steps";
import { CoverPicker, type Clip } from "@/components/admin/studio/CoverPicker";
import type { AdminCourseRow, CompetencyGroupValue, LmsAdminData } from "@/components/admin/content-types";
import { CATEGORIES, CATEGORY_KEY } from "@/components/admin/studio/sections";
import type { CourseDraft } from "@/components/admin/studio/course-draft";
import { useT } from "@/lib/i18n";

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="border-t border-line/70 pt-6 first:border-0 first:pt-0">
      <h3 className="text-base font-bold text-ink">{title}</h3>
      {hint ? <p className="mt-0.5 max-w-[60ch] text-sm text-muted">{hint}</p> : null}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

/** "Details": what the course is called, who it is for and what comes first. */
export function CourseDetails({
  draft,
  onChange,
  data,
  selfId,
  clips,
  remember,
}: {
  draft: CourseDraft;
  onChange: (patch: Partial<CourseDraft>) => void;
  data: LmsAdminData;
  selfId: string;
  clips: Clip[];
  remember: (url: string) => void;
}) {
  const { t, tt, lang } = useT();
  const { competencies, courses } = data;
  const name = (c: { nameEn: string; nameTh: string | null }) => (lang === "th" ? (c.nameTh ?? c.nameEn) : c.nameEn);
  const options = useMemo(() => competencies.filter((c) => c.group === draft.category), [competencies, draft.category]);

  return (
    <div className="space-y-7">
      <Group title={tt("Name and description", "ชื่อและรายละเอียด")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tt("Name in Thai", "ชื่อภาษาไทย")}>
            <Input value={draft.titleTh} maxLength={160} onChange={(e) => onChange({ titleTh: e.target.value })} />
          </Field>
          <Field label={`${tt("Name in English", "ชื่อภาษาอังกฤษ")} *`}>
            <Input value={draft.titleEn} maxLength={160} onChange={(e) => onChange({ titleEn: e.target.value })} />
          </Field>
        </div>
        <Field label={tt("Description in Thai", "รายละเอียดภาษาไทย")}>
          <Textarea
            rows={3}
            value={draft.descriptionTh}
            placeholder={tt("What people can do after this course", "เรียนจบแล้วทำอะไรได้")}
            onChange={(e) => onChange({ descriptionTh: e.target.value })}
          />
        </Field>
        <Field label={tt("Description in English", "รายละเอียดภาษาอังกฤษ")}>
          <Textarea rows={3} value={draft.descriptionEn} onChange={(e) => onChange({ descriptionEn: e.target.value })} />
        </Field>
        <CoverPicker value={draft.cover} clips={clips} onChange={(cover) => onChange({ cover })} remember={remember} />
      </Group>

      <Group
        title={tt("Who it is for", "เหมาะกับใคร")}
        hint={tt(
          "The system assigns the course to people who score below this level in the competency and whose position expects at least it.",
          "ระบบจะมอบหมายให้พนักงานที่ผลประเมินสมรรถนะนี้ต่ำกว่าระดับที่เลือก และตำแหน่งคาดหวังอย่างน้อยระดับนี้",
        )}
      >
        <Step n={1} done label={t("label.category")}>
          <Select
            aria-label={t("label.category")}
            value={draft.category}
            // the competency and level belong to the category, so they start over
            onChange={(e) =>
              onChange({ category: e.target.value as CompetencyGroupValue, competencyId: "", level: "" })
            }
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(CATEGORY_KEY[c])}
              </option>
            ))}
          </Select>
        </Step>
        <Step
          n={2}
          done={Boolean(draft.competencyId)}
          label={t("label.competency")}
          aside={tt(`${options.length} to choose from`, `มีให้เลือก ${options.length} ด้าน`)}
        >
          {options.length ? (
            <Select
              aria-label={t("label.competency")}
              value={draft.competencyId}
              onChange={(e) =>
                onChange({ competencyId: e.target.value, ...(e.target.value ? {} : { level: "" }) })
              }
            >
              <option value="">{tt("Select a competency", "เลือกสมรรถนะ")}</option>
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {name(c)}
                </option>
              ))}
            </Select>
          ) : (
            <Locked text={tt("This category has no competencies", "หมวดนี้ยังไม่มีสมรรถนะ")} />
          )}
        </Step>
        <Step n={3} done={Boolean(draft.level)} label={tt("Brings learners up to", "พาผู้เรียนไปถึงระดับ")}>
          {draft.competencyId ? (
            <Select
              aria-label={tt("Brings learners up to", "พาผู้เรียนไปถึงระดับ")}
              value={draft.level}
              onChange={(e) => onChange({ level: e.target.value })}
            >
              <option value="">{tt("Not assigned automatically", "ไม่มอบหมายอัตโนมัติ")}</option>
              <option value="1">{tt("Level 1, getting started", "ระดับ 1 เริ่มต้น")}</option>
              <option value="2">{tt("Level 2, foundation", "ระดับ 2 พื้นฐาน")}</option>
              <option value="3">{tt("Level 3, meets the standard", "ระดับ 3 ได้มาตรฐาน")}</option>
              <option value="4">{tt("Level 4, advanced", "ระดับ 4 ขั้นสูง")}</option>
            </Select>
          ) : (
            <Locked text={tt("Pick a competency first", "เลือกสมรรถนะก่อน")} />
          )}
        </Step>
        <Field label={tt("Hours", "ชั่วโมงเรียน")} className="pl-9">
          <Input
            type="number"
            min={0}
            value={draft.hours}
            className="max-w-32"
            onChange={(e) => onChange({ hours: e.target.value })}
          />
        </Field>
      </Group>

      <Group
        title={tt("Courses to finish first", "คอร์สที่ต้องเรียนจบก่อน")}
        hint={tt(
          "Nobody can start this one until they finish every course here. People already part-way through carry on.",
          "ผู้เรียนจะเริ่มคอร์สนี้ได้เมื่อเรียนคอร์สเหล่านี้ครบ ผู้ที่เรียนค้างอยู่แล้วเรียนต่อได้ตามเดิม",
        )}
      >
        {data.prerequisitesReady ? (
          <PrerequisitePicker
            courses={courses}
            selfId={selfId}
            value={draft.prerequisites}
            onChange={(prerequisites) => onChange({ prerequisites })}
          />
        ) : (
          <p className="text-sm text-muted">
            {tt("Available once database migration 0018 is applied.", "ใช้ได้เมื่อรัน migration 0018 ของฐานข้อมูลแล้ว")}
          </p>
        )}
      </Group>

      <Group
        title={tt("Words for the subtitles", "คำศัพท์สำหรับซับไตเติล")}
        hint={tt(
          "Names and English terms said in the videos, separated by commas. The AI uses them to fix what it mishears.",
          "ชื่อเฉพาะและศัพท์อังกฤษที่พูดในวิดีโอ คั่นด้วยจุลภาค AI ใช้แก้คำที่ฟังผิด",
        )}
      >
        <Input
          aria-label={tt("Words for the subtitles", "คำศัพท์สำหรับซับไตเติล")}
          value={draft.glossary}
          aria-describedby="glossary-example"
          onChange={(e) => onChange({ glossary: e.target.value })}
        />
        {/* stays in sight while typing, which a placeholder would not */}
        <dl
          id="glossary-example"
          className="mt-3 grid gap-x-4 gap-y-1.5 rounded-lg bg-surface px-4 py-3 text-sm sm:grid-cols-[auto_1fr] [&_dd]:text-ink [&_dt]:text-muted"
        >
          <dt>{tt("For example, type", "ตัวอย่างที่พิมพ์")}</dt>
          <dd className="font-medium">code review, merge conflict, Jira, 1Moby</dd>
          <dt>{tt("The AI heard", "AI ฟังได้ว่า")}</dt>
          <dd>“ก่อนทำ<span className="text-accent line-through">โค้ดรีวิล</span> เปิดงานใน<span className="text-accent line-through">จีร่า</span>ก่อน”</dd>
          <dt>{tt("The subtitle says", "ซับไตเติลที่ได้")}</dt>
          <dd>“ก่อนทำ <b className="text-success">code review</b> เปิดงานใน <b className="text-success">Jira</b> ก่อน”</dd>
        </dl>
      </Group>
    </div>
  );
}

/**
 * Picks the courses a learner must complete before this one. Drafts are
 * offered too (a sequence can be prepared before it is published); a required
 * course that is not published never holds anybody back. Loops are refused by
 * the server when the course is saved.
 */
function PrerequisitePicker({
  courses,
  selfId,
  value,
  onChange,
}: {
  courses: AdminCourseRow[];
  selfId: string;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { tt, lang } = useT();
  const title = (c: AdminCourseRow) => (lang === "th" ? (c.titleTh ?? c.titleEn) : c.titleEn);
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const needle = q.trim().toLowerCase();
  // the list appears while searching, so the page does not carry forty rows
  const options = needle
    ? courses
        .filter(
          (c) =>
            c.id !== selfId &&
            c.status !== "ARCHIVED" &&
            !value.includes(c.id) &&
            `${c.titleEn} ${c.titleTh ?? ""} ${c.slug}`.toLowerCase().includes(needle),
        )
        .slice(0, 8)
    : [];

  return (
    <div className="space-y-3">
      {value.length ? (
        <ul className="flex flex-wrap gap-2">
          {value.map((id) => {
            const c = byId.get(id);
            return (
              <li
                key={id}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-brand-tint py-1 pl-3 pr-1 text-sm font-medium text-brand"
              >
                <Lock size={12} className="shrink-0" />
                <span className="truncate">{c ? title(c) : id}</span>
                <button
                  type="button"
                  onClick={() => onChange(value.filter((v) => v !== id))}
                  aria-label={tt(`Remove ${c?.titleEn ?? ""}`, `นำ ${c ? title(c) : ""} ออก`)}
                  className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-brand/15 max-lg:size-11"
                >
                  <X size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <Input
        value={q}
        aria-label={tt("Search for a course to add", "ค้นหาคอร์สเพื่อเพิ่ม")}
        placeholder={
          value.length
            ? tt("Search for another course", "ค้นหาคอร์สเพิ่ม")
            : tt("None yet. Search for a course to add", "ยังไม่มี พิมพ์ชื่อคอร์สเพื่อเพิ่ม")
        }
        onChange={(e) => setQ(e.target.value)}
      />
      {needle ? (
        <ul className="overflow-hidden rounded-lg border border-line">
          {options.length ? (
            options.map((c) => (
              <li key={c.id} className="border-b border-line last:border-b-0">
                <button
                  type="button"
                  onClick={() => {
                    onChange([...value, c.id]);
                    setQ("");
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-surface max-lg:min-h-11"
                >
                  <Plus size={14} className="shrink-0 text-brand" />
                  <span className="min-w-0 flex-1 truncate text-ink">{title(c)}</span>
                  {c.level ? (
                    <span className="shrink-0 text-xs text-muted">{tt(`Level ${c.level}`, `ระดับ ${c.level}`)}</span>
                  ) : null}
                  {c.status === "DRAFT" ? <Pill tone="warn">{tt("Draft", "ฉบับร่าง")}</Pill> : null}
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-2.5 text-sm text-muted">{tt("No course by that name", "ไม่พบคอร์สชื่อนี้")}</li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
