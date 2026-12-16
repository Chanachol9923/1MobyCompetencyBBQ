"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Search, TriangleAlert, X } from "lucide-react";
import { Button, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { twin } from "@/components/ui/TranslateOffer";
import { coverStyle } from "@/components/admin/shared";
import { hasThai } from "@/components/admin/studio/course-draft";
import {
  CHEST_POINTS,
  MAX_CHEST_POINTS,
  type JourneyCourse,
  type JourneyDraft,
} from "@/components/admin/studio/journey-types";
import { CATEGORIES, CATEGORY_KEY } from "@/components/admin/studio/sections";
import { ChestArt } from "@/components/learning/journey/ChestArt";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/* The pieces of the journey editor. */

export function Heading({ title, note, action }: { title: string; note?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold text-ink">{title}</h2>
        {note ? <p className="mt-0.5 text-sm text-muted">{note}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Warn({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 border-t border-line/60 bg-[#fff8ec] px-4 py-1.5 text-sm text-[#8a5200]">
      <TriangleAlert size={14} className="shrink-0" />
      <span className="min-w-0 flex-1 py-1">{children}</span>
      {action}
    </div>
  );
}

/** The gap after a course: an empty place for a chest, or the chest with its points. */
export function ChestRow({ points, onChange }: { points: number; onChange: (points: number) => void }) {
  const { tt } = useT();
  /** its box was emptied to type another number, so the chest stays in sight */
  const [typing, setTyping] = useState(false);
  if (!points && !typing) {
    return (
      <button
        type="button"
        onClick={() => onChange(CHEST_POINTS)}
        className="flex min-h-10 w-full items-center gap-2 border-t border-line/60 px-4 text-left text-sm text-muted transition-colors hover:bg-surface/60 hover:text-ink max-lg:min-h-11"
      >
        <ChestArt dull className="w-6" /> {tt("Put a chest after this course", "วางหีบหลังคอร์สนี้")}
      </button>
    );
  }
  return (
    <div className="flex min-h-12 items-center gap-3 border-t border-[#ffdf8a] bg-[#fffaf0] px-4 py-1.5">
      <ChestArt className="w-8 shrink-0" />
      <span className="min-w-0 flex-1 text-sm font-medium text-ink">{tt("A chest here", "มีหีบตรงนี้")}</span>
      <Points
        value={points}
        label={tt("Points in this chest", "คะแนนในหีบนี้")}
        onChange={onChange}
        onTyping={setTyping}
      />
      <button
        type="button"
        aria-label={tt("Take the chest away", "เอาหีบออก")}
        title={tt("Take the chest away", "เอาหีบออก")}
        onClick={() => onChange(0)}
        className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-black/5 hover:text-ink max-lg:size-11"
      >
        <X size={15} />
      </button>
    </div>
  );
}

export function Points({
  value,
  label,
  onChange,
  onTyping,
}: {
  value: number;
  label: string;
  onChange: (n: number) => void;
  onTyping?: (typing: boolean) => void;
}) {
  const { tt } = useT();
  return (
    <span className="flex items-center gap-2 text-sm text-muted">
      <Input
        inputMode="numeric"
        aria-label={label}
        value={value ? String(value) : ""}
        placeholder="0"
        onFocus={() => onTyping?.(true)}
        onBlur={() => onTyping?.(false)}
        onChange={(e) => onChange(Math.min(MAX_CHEST_POINTS, Number(e.target.value.replace(/\D/g, "")) || 0))}
        className="w-20 text-right tabular-nums"
      />
      {tt("points", "คะแนน")}
    </span>
  );
}

type TextKey = {
  [K in keyof JourneyDraft]: JourneyDraft[K] extends string ? K : never;
}[keyof JourneyDraft];

/** The same text in Thai and English, each offering to be written from the other. */
export function Pair({
  draft,
  onChange,
  en,
  th,
  what,
  label,
  required,
  long,
}: {
  draft: JourneyDraft;
  onChange: (patch: Partial<JourneyDraft>) => void;
  en: TextKey;
  th: TextKey;
  /** which text it is, in English, for the AI */
  what: string;
  label: string;
  required?: boolean;
  long?: boolean;
}) {
  const { tt } = useT();
  const set = (key: TextKey, v: string) => onChange({ [key]: v });
  const box = (key: TextKey) =>
    long ? (
      <Textarea rows={3} value={draft[key]} maxLength={4000} onChange={(e) => set(key, e.target.value)} />
    ) : (
      <Input value={draft[key]} maxLength={160} onChange={(e) => set(key, e.target.value)} />
    );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={tt(`${label} in Thai`, `${label} (ไทย)`)} twin={twin(draft[en], draft[th], "th", what, (v) => set(th, v))}>
        {box(th)}
      </Field>
      <Field
        label={tt(`${label} in English`, `${label} (อังกฤษ)`) + (required ? " *" : "")}
        // a journey named in Thai first has that name standing in for the English one
        hint={required && hasThai(draft[en]) ? tt("This is still in Thai.", "ช่องนี้ยังเป็นภาษาไทยอยู่") : undefined}
        twin={twin(draft[th], draft[en], "en", what, (v) => set(en, v))}
      >
        {box(en)}
      </Field>
    </div>
  );
}

/** Like "Add videos" on a playlist: search, tick as many as wanted, add. */
export function AddCourses({
  open,
  onClose,
  courses,
  on,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  courses: JourneyCourse[];
  /** the ones on the journey already */
  on: string[];
  onAdd: (ids: string[]) => void;
}) {
  const { t, tt, lang } = useT();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    setPicked([]);
    setQuery("");
  }, [open]);

  const q = query.trim().toLowerCase();
  const found = courses.filter(
    (c) =>
      c.status !== "ARCHIVED" &&
      (category === "all" || c.category === category) &&
      (!q || `${c.titleEn} ${c.titleTh ?? ""}`.toLowerCase().includes(q)),
  );
  return (
    <Modal
      open={open}
      onClose={onClose}
      fixedHeight
      width="max-w-2xl"
      title={tt("Add courses", "เพิ่มคอร์ส")}
      subtitle={tt("They join the end in the order you tick them.", "คอร์สจะต่อท้ายตามลำดับที่เลือก")}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t("action.cancel")}
          </Button>
          <Button disabled={!picked.length} onClick={() => onAdd(picked)}>
            {picked.length ? tt(`Add ${picked.length} courses`, `เพิ่ม ${picked.length} คอร์ส`) : tt("Add", "เพิ่ม")}
          </Button>
        </>
      }
    >
      <div className="sticky -top-5 z-10 -mx-1 -mt-5 flex flex-wrap gap-2 bg-white px-1 pb-3 pt-5">
        <span className="relative min-w-[200px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input
            autoFocus
            value={query}
            placeholder={tt("Search courses", "ค้นหาคอร์ส")}
            aria-label={tt("Search courses", "ค้นหาคอร์ส")}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </span>
        <Select
          value={category}
          aria-label={t("label.category")}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full sm:w-48"
        >
          <option value="all">{tt("Every category", "ทุกหมวดหมู่")}</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(CATEGORY_KEY[c])}
            </option>
          ))}
        </Select>
      </div>
      <ul className="space-y-1">
        {found.map((c) => {
          const there = on.includes(c.id);
          const nth = picked.indexOf(c.id);
          return (
            <li key={c.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={there || nth >= 0}
                disabled={there}
                onClick={() => setPicked((p) => (nth >= 0 ? p.filter((id) => id !== c.id) : [...p, c.id]))}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border-2 p-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55",
                  nth >= 0 ? "border-brand bg-brand-tint/60" : "border-transparent hover:bg-surface",
                )}
              >
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-md border-2 text-xs font-bold tabular-nums",
                    nth >= 0 ? "border-brand bg-brand text-white" : "border-line-2 bg-white",
                  )}
                >
                  {nth >= 0 ? nth + 1 : ""}
                </span>
                <span className="aspect-video w-20 shrink-0 rounded-md" style={coverStyle(c.cover ?? "")} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 text-sm font-medium text-ink">
                    {lang === "th" ? (c.titleTh ?? c.titleEn) : c.titleEn}
                  </span>
                  <span className="block text-xs text-muted">
                    {there
                      ? tt("Already on this journey", "อยู่ในเส้นทางนี้แล้ว")
                      : [
                          t(CATEGORY_KEY[c.category]),
                          tt(`${c.chapters.length} chapters`, `${c.chapters.length} บท`),
                          c.status === "DRAFT" ? tt("not published yet", "ยังไม่เผยแพร่") : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {found.length ? null : <p className="py-10 text-center text-sm text-muted">{t("admin.noMatch")}</p>}
    </Modal>
  );
}
