"use client";

import { useState } from "react";
import { Select } from "@/components/ui";
import { Locked, Step } from "@/components/ui/steps";
import { CATEGORIES, CATEGORY_KEY } from "@/components/admin/studio/sections";
import type { CompetencyGroupValue } from "@/components/admin/content-types";
import type { MediaAdminData } from "@/components/learning/media-types";
import { useT } from "@/lib/i18n";

/** stands for the courses that name no competency */
const NONE = "none";

/**
 * Finds one course among many: the category, the competency in it, then the
 * courses that teach it.
 */
export function CourseCascade({
  data,
  value,
  onChange,
}: {
  data: Pick<MediaAdminData, "courses" | "competencies">;
  value: string;
  /** the course and the competency it was found under */
  onChange: (courseId: string, competencyId: string) => void;
}) {
  const { t, tt, lang } = useT();
  const chosen = data.courses.find((c) => c.id === value);
  const [category, setCategory] = useState<CompetencyGroupValue | "">(chosen?.category ?? "");
  const [competency, setCompetency] = useState(chosen ? (chosen.competencyId ?? NONE) : "");
  const name = (o: { nameEn: string; nameTh: string | null }) => (lang === "th" ? (o.nameTh ?? o.nameEn) : o.nameEn);

  const inCategory = data.courses.filter((c) => c.category === category);
  const options = data.competencies.filter((c) => c.group === category && inCategory.some((x) => x.competencyId === c.id));
  const courses = inCategory.filter((c) => (c.competencyId ?? NONE) === competency);

  return (
    <div className="grid gap-4">
      <Step n={1} done={Boolean(category)} label={t("label.category")}>
        <Select
          aria-label={t("label.category")}
          value={category}
          onChange={(e) => {
            setCategory(e.target.value as CompetencyGroupValue | "");
            setCompetency("");
            onChange("", "");
          }}
        >
          <option value="">{tt("Select a category", "เลือกหมวดหมู่")}</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(CATEGORY_KEY[c])}
            </option>
          ))}
        </Select>
      </Step>
      <Step n={2} done={Boolean(competency)} label={t("label.competency")}>
        {!category ? (
          <Locked text={tt("Pick a category first", "เลือกหมวดหมู่ก่อน")} />
        ) : !inCategory.length ? (
          <Locked text={tt("No courses in this category yet", "หมวดนี้ยังไม่มีคอร์ส")} />
        ) : (
          <Select
            aria-label={t("label.competency")}
            value={competency}
            onChange={(e) => {
              setCompetency(e.target.value);
              onChange("", "");
            }}
          >
            <option value="">{tt("Select a competency", "เลือกสมรรถนะ")}</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {name(c)}
              </option>
            ))}
            {inCategory.some((c) => !c.competencyId) ? (
              <option value={NONE}>{tt("Courses without a competency", "คอร์สที่ยังไม่ระบุสมรรถนะ")}</option>
            ) : null}
          </Select>
        )}
      </Step>
      <Step n={3} done={Boolean(value)} label={t("label.course")}>
        {!competency ? (
          <Locked text={tt("Pick a competency first", "เลือกสมรรถนะก่อน")} />
        ) : (
          <Select
            aria-label={t("label.course")}
            value={value}
            onChange={(e) => onChange(e.target.value, competency === NONE ? "" : competency)}
          >
            <option value="">{tt("Select a course", "เลือกคอร์ส")}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {name(c)}
              </option>
            ))}
          </Select>
        )}
      </Step>
    </div>
  );
}
