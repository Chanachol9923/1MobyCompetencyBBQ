"use client";

import type { CompetencyGroupValue } from "@/components/admin/content-types";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import { COVERS, hasThai } from "@/components/admin/studio/course-draft";
import { editHref } from "@/components/admin/studio/sections";
import { saveCourse } from "@/server/admin-content";
import { useT } from "@/lib/i18n";

/**
 * Only a name (owner, 2026-12-18): the course is created as a draft straight
 * away and its editor opens, where chapters and their files are added.
 */
export function CreateCourse({
  open,
  onClose,
  coverIndex,
  level,
  side,
  competencyId,
}: {
  open: boolean;
  onClose: () => void;
  coverIndex: number;
  /** the level whose tab it was created from */
  level: number | null;
  /** the side and competency picked in the list, if any; the editor still lets them change */
  side?: CompetencyGroupValue | null;
  competencyId?: string | null;
}) {
  const { t, tt } = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  // every course has a level (owner, 2026-12-18); from "All courses" it is asked here
  const [picked, setPicked] = useState("");
  const chosen = level ?? (picked ? Number(picked) : null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function create() {
    if (busy) return;
    const title = name.trim();
    if (!title) return setError(tt("Give the course a name first.", "กรุณาตั้งชื่อคอร์สก่อน"));
    if (!chosen) return setError(tt("Pick its level.", "กรุณาเลือกระดับของคอร์ส"));
    setError(null);
    startTransition(async () => {
      const res = await saveCourse({
        // every course has an English name; a Thai one stands in for it until
        // it is written, and the editor's checklist says so
        titleEn: title,
        titleTh: hasThai(title) ? title : "",
        descriptionEn: "",
        descriptionTh: "",
        level: chosen,
        // only with a competency: the editor asks for the side again while a course has none
        ...(side && competencyId ? { category: side, competencyId } : {}),
        cover: COVERS[coverIndex % COVERS.length]!,
        chapters: [],
      }).catch(() => null);
      if (!res?.ok) {
        setError(
          res
            ? tt(res.error.en, res.error.th)
            : tt("Could not create it. Please try again.", "สร้างไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"),
        );
        return;
      }
      router.push(editHref(res.courseId, "details"));
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={level ? tt(`Create a level ${level} course`, `สร้างคอร์สระดับ ${level}`) : tt("Create course", "สร้างคอร์ส")}
      subtitle={tt(
        "It starts as a draft. Staff see nothing until you publish.",
        "เริ่มเป็นฉบับร่าง พนักงานจะยังไม่เห็นจนกว่าจะเผยแพร่",
      )}
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t("action.cancel")}
          </Button>
          <Button onClick={create} disabled={busy}>
            {busy ? tt("Creating…", "กำลังสร้าง…") : tt("Create and edit", "สร้างและแก้ไขต่อ")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
        className="space-y-4"
      >
        <div>
          <Field label={tt("Course name", "ชื่อคอร์ส")}>
            <Input
              autoFocus
              value={name}
              maxLength={160}
              aria-invalid={Boolean(error)}
              placeholder={tt("e.g. Giving useful feedback", "เช่น การให้ฟีดแบ็กที่ใช้ได้จริง")}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </Field>
          {level ? null : (
            <Field label={tt("Level", "ระดับ")} className="mt-4">
              <Select
                value={picked}
                aria-invalid={Boolean(error) && !picked}
                onChange={(e) => {
                  setPicked(e.target.value);
                  setError(null);
                }}
              >
                <option value="">{tt("Select a level", "เลือกระดับ")}</option>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {tt(`Level ${n}`, `ระดับ ${n}`)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {error ? (
            <p role="alert" className="mt-1.5 text-sm text-accent">
              {error}
            </p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
