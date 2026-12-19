"use client";

import { useMemo, type ReactNode } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { LearningPath } from "@/components/admin/studio/LearningPath";
import { Locked, Step } from "@/components/ui/steps";
import { CoverPicker, type Clip } from "@/components/admin/studio/CoverPicker";
import type { CompetencyGroupValue, LmsAdminData } from "@/components/admin/content-types";
import { CATEGORIES, CATEGORY_KEY } from "@/components/admin/studio/sections";
import type { CourseDraft } from "@/components/admin/studio/course-draft";
import { useT } from "@/lib/i18n";
import { twin } from "@/components/ui/TranslateOffer";
import { Toggle } from "@/components/admin/shared";

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="border-t border-line/70 pt-6 first:border-0 first:pt-0">
      <h3 className="text-base font-bold text-ink">{title}</h3>
      {hint ? <p className="mt-0.5 max-w-[60ch] text-sm text-muted">{hint}</p> : null}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

/** "Details": what the course is called, who it is for and where it stands on its learning path. */
export function CourseDetails({
  draft,
  onChange,
  data,
  selfId,
  clips,
  remember,
  badges,
}: {
  /** the badges this course earns, and a way to add one */
  badges?: ReactNode;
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
  const competency = competencies.find((c) => c.id === draft.competencyId);
  const saved = courses.find((c) => c.id === selfId);

  return (
    <div className="space-y-7">
      <Group title={tt("Name and description", "ชื่อและรายละเอียด")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field twin={twin(draft.titleEn, draft.titleTh, "th", "course name", (v) => onChange({ titleTh: v }))} label={tt("Name in Thai", "ชื่อภาษาไทย")}>
            <Input value={draft.titleTh} maxLength={160} onChange={(e) => onChange({ titleTh: e.target.value })} />
          </Field>
          <Field twin={twin(draft.titleTh, draft.titleEn, "en", "course name", (v) => onChange({ titleEn: v }))} label={`${tt("Name in English", "ชื่อภาษาอังกฤษ")} *`}>
            <Input value={draft.titleEn} maxLength={160} onChange={(e) => onChange({ titleEn: e.target.value })} />
          </Field>
        </div>
        <Field twin={twin(draft.descriptionEn, draft.descriptionTh, "th", "course description", (v) => onChange({ descriptionTh: v }))} label={tt("Description in Thai", "รายละเอียดภาษาไทย")}>
          <Textarea
            rows={3}
            value={draft.descriptionTh}
            placeholder={tt("What people can do after this course", "เรียนจบแล้วทำอะไรได้")}
            onChange={(e) => onChange({ descriptionTh: e.target.value })}
          />
        </Field>
        <Field twin={twin(draft.descriptionTh, draft.descriptionEn, "en", "course description", (v) => onChange({ descriptionEn: v }))} label={tt("Description in English", "รายละเอียดภาษาอังกฤษ")}>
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
        <Step n={1} done={Boolean(draft.category)} label={t("label.category")}>
          <Select
            aria-label={t("label.category")}
            value={draft.category}
            // the competency belongs to the category, so it starts over; the level stays,
            // since every course has one (owner, 2026-12-18)
            onChange={(e) =>
              onChange({ category: e.target.value as CompetencyGroupValue, competencyId: "", path: [] })
            }
          >
            {draft.category ? null : <option value="">{tt("Select a category", "เลือกหมวดหมู่")}</option>}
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
          aside={draft.category ? tt(`${options.length} to choose from`, `มีให้เลือก ${options.length} ด้าน`) : undefined}
        >
          {!draft.category ? (
            <Locked text={tt("Pick a category first", "เลือกหมวดหมู่ก่อน")} />
          ) : options.length ? (
            <Select
              aria-label={t("label.competency")}
              value={draft.competencyId}
              onChange={(e) =>
                onChange({ competencyId: e.target.value, path: [] })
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
              onChange={(e) => onChange({ level: e.target.value, path: [] })}
            >
              {draft.level ? null : <option value="">{tt("Select a level", "เลือกระดับ")}</option>}
              <option value="1">{tt("Level 1, getting started", "ระดับ 1 เริ่มต้น")}</option>
              <option value="2">{tt("Level 2, foundation", "ระดับ 2 พื้นฐาน")}</option>
              <option value="3">{tt("Level 3, meets the standard", "ระดับ 3 ได้มาตรฐาน")}</option>
              <option value="4">{tt("Level 4, advanced", "ระดับ 4 ขั้นสูง")}</option>
            </Select>
          ) : (
            <Locked text={tt("Pick a competency first", "เลือกสมรรถนะก่อน")} />
          )}
        </Step>
        <Step
          n={4}
          done={Boolean(draft.competencyId && draft.level)}
          label={tt("Set learning path", "กำหนดเส้นทางการเรียน")}
          aside={competency && draft.level ? `${name(competency)} · ${tt(`Level ${draft.level}`, `ระดับ ${draft.level}`)}` : undefined}
        >
          {draft.competencyId && draft.level ? (
            <LearningPath
              courses={courses}
              self={{
                id: selfId,
                title: (lang === "th" ? draft.titleTh || draft.titleEn : draft.titleEn) || draft.titleTh,
                status: saved?.status ?? "DRAFT",
                savedOnThisPath: saved?.competencyId === draft.competencyId && String(saved?.level ?? "") === draft.level,
                pathOrder: saved?.pathOrder ?? null,
                cover: draft.cover,
                chapters: draft.chapters.length,
              }}
              competencyId={draft.competencyId}
              level={Number(draft.level)}
              value={draft.path}
              onChange={(path) => onChange({ path })}
            />
          ) : (
            <Locked text={tt("Pick a competency and a level first", "เลือกสมรรถนะและระดับก่อน")} />
          )}
        </Step>
      </Group>

      {/* badges earned by finishing this course, linked both ways with the badge triggers (owner, 2026-12-19) */}
      {badges ? (
        <Group
          title={tt("Badges", "เหรียญ")}
          hint={tt("Badges a learner earns by completing this course.", "เหรียญที่ผู้เรียนได้เมื่อเรียนจบคอร์สนี้")}
        >
          {badges}
        </Group>
      ) : null}

      {/* an administrator can switch Moby off for a course (owner, 2026-12-19) */}
      <Group
        title={tt("Ask Moby", "ถามโมบี้")}
        hint={tt(
          "Learners can ask Moby, the AI study assistant, about this course while they study.",
          "ผู้เรียนถามโมบี้ ผู้ช่วย AI เรื่องเนื้อหาคอร์สนี้ได้ระหว่างเรียน",
        )}
      >
        <label className="flex items-center gap-3 text-sm font-medium">
          <Toggle checked={draft.aiEnabled} onChange={(aiEnabled) => onChange({ aiEnabled })} label={tt("Moby in this course", "โมบี้ในคอร์สนี้")} />
          {draft.aiEnabled ? tt("On", "เปิด") : tt("Off: learners won't see Ask Moby in this course", "ปิด: ผู้เรียนจะไม่เห็นแท็บถามโมบี้ในคอร์สนี้")}
        </label>
      </Group>

      <Group
        title={tt("Words for the AI", "คำศัพท์ให้ AI")}
        hint={tt(
          "Helps the AI work better in this course. Type the names and special terms used in it, so the AI writes the subtitles correctly and Moby understands learners' questions. Separate them with commas.",
          "ช่วยให้ AI ทำงานในคอร์สนี้ได้ดีขึ้น พิมพ์ชื่อเฉพาะและศัพท์เฉพาะที่ใช้ในคอร์ส AI จะได้เขียนซับไตเติลถูก และโมบี้เข้าใจคำถามของผู้เรียนมากขึ้น คั่นแต่ละคำด้วยจุลภาค ( , )",
        )}
      >
        <Input
          aria-label={tt("Words for the AI", "คำศัพท์ให้ AI")}
          value={draft.glossary}
          aria-describedby="glossary-example"
          onChange={(e) => onChange({ glossary: e.target.value })}
        />
        {/* stays in sight while typing, which a placeholder would not */}
        <p id="glossary-example" className="mt-2 text-sm text-muted">
          {tt("For example, type", "ตัวอย่างที่พิมพ์")}{" "}
          <b className="font-medium text-ink">code review, merge conflict, Jira, 1Moby</b>
        </p>
      </Group>
    </div>
  );
}
