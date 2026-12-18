"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowRight, ArrowUp, GripVertical, ListOrdered } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { Toggle } from "@/components/admin/shared";
import type { ActionResult, AdminCourseRow } from "@/components/admin/content-types";
import { useSortable } from "@/components/admin/studio/useSortable";
import { setCoursePath } from "@/server/admin-content";
import { undoable } from "@/lib/undo";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Competency = { id: string; nameEn: string; nameTh: string | null };
type Path = { competency: Competency; courses: AdminCourseRow[]; ordered: boolean };

/** The path of each competency at one level: its courses, in order or not. */
const pathsOf = (courses: AdminCourseRow[], competencies: Competency[]): Path[] =>
  competencies
    .map((competency) => {
      const mine = courses.filter((c) => c.competencyId === competency.id && c.status !== "ARCHIVED");
      const ordered = mine.some((c) => c.pathOrder !== null);
      const sorted = [...mine].sort(
        (a, b) => (a.pathOrder ?? 99) - (b.pathOrder ?? 99) || a.titleEn.localeCompare(b.titleEn),
      );
      return { competency, courses: sorted, ordered };
    })
    .filter((p) => p.courses.length > 1);

/**
 * The order courses are taken in, per competency, inside one level tab (owner,
 * 2026-12-18). A competency with two or more courses at this level shows them
 * as a row of numbered steps; "Set order" opens the list to drag into order.
 */
export function CoursePaths({
  level,
  courses,
  competencies,
  onResult,
}: {
  level: number;
  courses: AdminCourseRow[];
  competencies: Competency[];
  onResult: (r: ActionResult) => void;
}) {
  const { tt, lang } = useT();
  const [editing, setEditing] = useState<Path | null>(null);
  const paths = pathsOf(courses, competencies);
  const name = (x: { nameEn: string; nameTh: string | null }) => (lang === "th" ? (x.nameTh ?? x.nameEn) : x.nameEn);
  const title = (c: AdminCourseRow) => (lang === "th" ? (c.titleTh ?? c.titleEn) : c.titleEn);
  if (!paths.length) return null;

  return (
    <section aria-labelledby="paths-title" className="mb-5 rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="paths-title" className="flex items-center gap-2 font-bold text-ink">
          <ListOrdered size={18} className="text-brand" />
          {tt(`Order of courses in level ${level}`, `ลำดับคอร์สในระดับ ${level}`)}
        </h2>
        <p className="text-xs text-muted">
          {tt("Courses in order are taken one after another: each opens when the one before is done.", "คอร์สที่ตั้งลำดับไว้ต้องเรียนต่อกันทีละคอร์ส คอร์สถัดไปจะเปิดเมื่อเรียนคอร์สก่อนหน้าจบ")}
        </p>
      </div>
      <ul className="divide-y divide-line/70">
        {paths.map((p) => (
          <li key={p.competency.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <span className="w-44 shrink-0 text-sm font-semibold text-ink">{name(p.competency)}</span>
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {p.ordered ? (
                p.courses.map((c, i) => (
                  <span key={c.id} className="flex items-center gap-1.5">
                    {i ? <ArrowRight size={13} className="text-muted-2" /> : null}
                    <span className={cn("inline-flex max-w-[220px] items-center gap-1.5 rounded-full border px-2 py-1 text-xs", c.pathOrder ? "border-line bg-surface/60 text-ink" : "border-dashed border-line text-muted")}>
                      <b className="grid size-5 shrink-0 place-items-center rounded-full bg-brand text-[11px] text-white">{c.pathOrder ?? "–"}</b>
                      <span className="truncate">{title(c)}</span>
                    </span>
                  </span>
                ))
              ) : (
                <span className="text-xs text-muted">
                  {tt(`${p.courses.length} courses, any order`, `${p.courses.length} คอร์ส เรียนลำดับไหนก็ได้`)}
                </span>
              )}
            </span>
            <Button variant="outline" onClick={() => setEditing(p)} className="shrink-0">
              {p.ordered ? tt("Change order", "เปลี่ยนลำดับ") : tt("Set order", "ตั้งลำดับ")}
            </Button>
          </li>
        ))}
      </ul>
      {editing ? (
        <OrderSheet
          key={editing.competency.id}
          path={editing}
          level={level}
          title={title}
          competencyName={name(editing.competency)}
          onClose={() => setEditing(null)}
          onResult={onResult}
        />
      ) : null}
    </section>
  );
}

/** Dragging the courses of one competency into the order they are taken. */
function OrderSheet({
  path,
  level,
  title,
  competencyName,
  onClose,
  onResult,
}: {
  path: Path;
  level: number;
  title: (c: AdminCourseRow) => string;
  competencyName: string;
  onClose: () => void;
  onResult: (r: ActionResult) => void;
}) {
  const { tt } = useT();
  const [inOrder, setInOrder] = useState(true);
  const [list, setList] = useState(path.courses);
  const [busy, startTransition] = useTransition();
  const move = (from: number, to: number) =>
    setList((l) => {
      const next = [...l];
      const [it] = next.splice(from, 1);
      next.splice(to, 0, it!);
      return next;
    });
  const { itemRef, handle, style, dragging } = useSortable(list.length, 8, move);

  const save = () =>
    startTransition(async () => {
      const was = path.ordered ? path.courses.filter((c) => c.pathOrder !== null).map((c) => c.id) : [];
      const res = await undoable(
        () => setCoursePath({ competencyId: path.competency.id, level, courseIds: inOrder ? list.map((c) => c.id) : [] }),
        () => setCoursePath({ competencyId: path.competency.id, level, courseIds: was }),
      )();
      onResult(res);
      if (res.ok) onClose();
    });

  return (
    <Modal
      open
      onClose={onClose}
      width="max-w-lg"
      title={tt(`${competencyName}, level ${level}`, `${competencyName} ระดับ ${level}`)}
      subtitle={tt("Drag the courses into the order learners take them.", "ลากคอร์สเรียงตามลำดับที่ผู้เรียนต้องเรียน")}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {tt("Cancel", "ยกเลิก")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? tt("Saving…", "กำลังบันทึก…") : tt("Save order", "บันทึกลำดับ")}
          </Button>
        </>
      }
    >
      <label className="mb-4 flex cursor-pointer items-start justify-between gap-4 rounded-xl bg-surface/60 p-3">
        <span>
          <span className="block text-sm font-semibold text-ink">{tt("Take them in this order", "ต้องเรียนตามลำดับ")}</span>
          <span className="block text-xs text-muted">
            {inOrder
              ? tt("Course 2 opens when course 1 is done, and so on.", "คอร์สที่ 2 จะเปิดเมื่อเรียนคอร์สที่ 1 จบ และต่อไปเรื่อยๆ")
              : tt("Learners may take them in any order.", "ผู้เรียนเรียนคอร์สไหนก่อนก็ได้")}
          </span>
        </span>
        <Toggle checked={inOrder} onChange={setInOrder} label={tt("Take them in this order", "ต้องเรียนตามลำดับ")} />
      </label>
      <ol className={cn("space-y-2 transition-opacity", !inOrder && "pointer-events-none opacity-40")}>
        {list.map((c, i) => (
          <li
            key={c.id}
            ref={itemRef(i)}
            style={style(i)}
            className={cn("flex items-center gap-3 rounded-xl border border-line bg-white p-2 pr-1", dragging === i && "shadow-[0_10px_24px_rgb(16_24_40/.16)]")}
          >
            <button
              type="button"
              data-handle
              aria-label={tt(`Move ${title(c)}`, `ย้าย ${title(c)}`)}
              {...handle(i)}
              className="grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:bg-surface active:cursor-grabbing"
            >
              <GripVertical size={16} />
            </button>
            <b className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-sm text-white">{i + 1}</b>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink">{title(c)}</span>
              {c.status === "DRAFT" ? <span className="block text-xs text-muted">{tt("Draft: learners skip it until it is published", "ฉบับร่าง: ผู้เรียนจะข้ามไปจนกว่าจะเผยแพร่")}</span> : null}
            </span>
            <span className="flex shrink-0">
              <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={tt("Move up", "เลื่อนขึ้น")} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface disabled:opacity-30">
                <ArrowUp size={15} />
              </button>
              <button type="button" disabled={i === list.length - 1} onClick={() => move(i, i + 1)} aria-label={tt("Move down", "เลื่อนลง")} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface disabled:opacity-30">
                <ArrowDown size={15} />
              </button>
            </span>
          </li>
        ))}
      </ol>
    </Modal>
  );
}
