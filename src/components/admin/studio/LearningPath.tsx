"use client";

import { useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { AdminCourseRow } from "@/components/admin/content-types";
import { useSortable } from "@/components/admin/studio/useSortable";
import { coverStyle } from "@/components/admin/shared";
import { pathNumber, pathOf, samePath, type PathCourse } from "@/lib/course-path";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** The order shown: what the administrator set, then anyone not in it in the path's own order. */
export function orderedPath(ids: string[], fallback: string[]) {
  const kept = ids.filter((id) => fallback.includes(id));
  return [...kept, ...fallback.filter((id) => !kept.includes(id))];
}

/**
 * "Set learning path" (owner, 2026-12-18): the courses of this competency at
 * this level, like a playlist, in the order learners take them. Each has its
 * number (3.1, 3.2, ...): drag a row by its handle, use the arrows, or type a
 * number to send a course there; every number follows by itself. This course
 * stands out so it is easy to place.
 */
export function LearningPath({
  courses,
  self,
  competencyId,
  level,
  value,
  onChange,
}: {
  courses: AdminCourseRow[];
  /** this course as it is being edited */
  self: {
    id: string;
    title: string;
    status: AdminCourseRow["status"];
    savedOnThisPath: boolean;
    pathOrder: number | null;
    cover: string;
    chapters: number;
  };
  competencyId: string;
  level: number;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { tt, lang } = useT();
  const others = courses.filter((c) => c.id !== self.id && c.status !== "ARCHIVED" && samePath(c, { competencyId, level }));
  const me: PathCourse = {
    id: self.id,
    competencyId,
    level,
    // a course coming from another path joins this one at the end
    pathOrder: self.savedOnThisPath ? self.pathOrder : Number.MAX_SAFE_INTEGER - 1,
    titleEn: self.title,
  };
  const fallback = pathOf<PathCourse>([...others, me], competencyId, level).map((c) => c.id);
  const list = orderedPath(value, fallback);
  const byId = new Map(others.map((c) => [c.id, c]));

  const move = (from: number, to: number) => {
    if (from === to) return;
    const next = [...list];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it!);
    onChange(next);
  };
  const { itemRef, handle, style, dragging } = useSortable(list.length, 8, move);
  const title = (c: AdminCourseRow) => (lang === "th" ? (c.titleTh ?? c.titleEn) : c.titleEn);

  return (
    <div className="rounded-2xl border border-line bg-surface/40">
      <p className="px-4 pt-3 text-xs text-muted">
        {list.length > 1
          ? tt(
              "Learners take these courses one after another; each opens when the one before is done. Drag a course, or type its new number.",
              "ผู้เรียนต้องเรียนคอร์สเหล่านี้ต่อกันตามลำดับ คอร์สถัดไปจะเปิดเมื่อเรียนคอร์สก่อนหน้าจบ ลากคอร์สหรือพิมพ์เลขลำดับใหม่ได้",
            )
          : tt(
              "This is the only course here so far. Courses added to this competency and level line up after it.",
              "ตอนนี้มีคอร์สนี้คอร์สเดียวในสมรรถนะและระดับนี้ คอร์สที่เพิ่มทีหลังจะต่อท้ายคอร์สนี้",
            )}
      </p>
      <ol className="max-h-[360px] space-y-2 overflow-y-auto p-3 [scrollbar-width:thin]">
        {list.map((id, i) => {
          const mine = id === self.id;
          const c = byId.get(id);
          const name = mine ? self.title || tt("This course", "คอร์สนี้") : c ? title(c) : id;
          const draft = mine ? self.status === "DRAFT" : c?.status === "DRAFT";
          const chapters = mine ? self.chapters : (c?.chapters.length ?? 0);
          const cover = mine ? self.cover : (c?.cover ?? "");
          return (
            <li
              key={id}
              ref={itemRef(i)}
              style={style(i)}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border py-2 pl-1.5 pr-1 transition-shadow",
                mine ? "border-brand bg-brand-tint shadow-[0_0_0_3px_rgb(0_107_255/.15)]" : "border-line bg-white",
                dragging === i && "shadow-[0_12px_28px_rgb(16_24_40/.18)]",
              )}
            >
              <button
                type="button"
                data-handle
                aria-label={tt(`Move ${name}`, `ย้าย ${name}`)}
                {...handle(i)}
                className="grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:bg-surface active:cursor-grabbing"
              >
                <GripVertical size={16} />
              </button>
              <PlaceInput
                key={`${id}-${i}`}
                label={pathNumber(level, i)}
                name={name}
                count={list.length}
                onPlace={(to) => move(i, to)}
                strong={mine}
              />
              {/* the cover tells courses apart at a glance, as in the course list */}
              <span aria-hidden className="aspect-video w-16 shrink-0 rounded-md max-sm:hidden" style={coverStyle(cover)} />
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-sm", mine ? "font-bold text-ink" : "font-semibold text-ink")} title={name}>
                  {name}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
                  {mine ? <span className="rounded-full bg-brand px-2 py-px text-[11px] font-bold text-white">{tt("This course", "คอร์สนี้")}</span> : null}
                  <span>{tt(`${chapters} chapters`, `${chapters} บท`)}</span>
                  <span aria-hidden>·</span>
                  {draft ? (
                    <span className="font-semibold text-[#8a5a00]">{tt("Draft: skipped until published", "ฉบับร่าง: ผู้เรียนจะข้ามจนกว่าจะเผยแพร่")}</span>
                  ) : (
                    <span>{tt("Published", "เผยแพร่แล้ว")}</span>
                  )}
                </span>
              </span>
              <span className="flex shrink-0">
                <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={tt(`Move ${name} up`, `เลื่อน ${name} ขึ้น`)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface disabled:opacity-30">
                  <ArrowUp size={15} />
                </button>
                <button type="button" disabled={i === list.length - 1} onClick={() => move(i, i + 1)} aria-label={tt(`Move ${name} down`, `เลื่อน ${name} ลง`)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface disabled:opacity-30">
                  <ArrowDown size={15} />
                </button>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The number of a course, which can be typed over: "2" or "3.2" sends it to place 2. */
function PlaceInput({
  label,
  name,
  count,
  onPlace,
  strong,
}: {
  label: string;
  name: string;
  count: number;
  onPlace: (index: number) => void;
  strong: boolean;
}) {
  const { tt } = useT();
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const n = parseInt(text.trim().split(".").pop() ?? "", 10);
    setText(null);
    if (Number.isFinite(n)) onPlace(Math.max(1, Math.min(count, n)) - 1);
  };
  return (
    <input
      value={text ?? label}
      inputMode="decimal"
      aria-label={tt(`Number of ${name} in the path`, `ลำดับของ ${name}`)}
      onFocus={(e) => {
        setText(label);
        requestAnimationFrame(() => e.target.select());
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
          e.preventDefault();
          (e.target as HTMLInputElement).blur();
        } else if (e.key === "Escape") {
          setText(null);
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={cn(
        "h-9 w-14 shrink-0 rounded-lg border text-center text-sm font-extrabold tabular-nums outline-none transition-colors focus:border-brand focus:bg-white max-sm:text-base",
        strong ? "border-brand bg-brand text-white focus:text-ink" : "border-line bg-surface text-ink",
      )}
    />
  );
}
