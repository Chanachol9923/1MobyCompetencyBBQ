"use client";

import type { ReactNode } from "react";
import { Layers, ListPlus } from "lucide-react";
import { Modal } from "@/components/ui";
import type { ChapterDraft } from "@/components/admin/studio/chapter-draft";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Where do these files go? Asked once for a batch that was not dropped on a
 * chapter, so several clips never become several chapters without a word
 * (owner, 2026-12-19). Each answer is one press.
 */
export function WhereTo({
  files,
  chapters,
  numberOf,
  next,
  onClose,
  onNew,
  onInto,
}: {
  files: File[];
  chapters: ChapterDraft[];
  numberOf: (uid: string) => number;
  /** the number a new chapter would have */
  next: number;
  onClose: () => void;
  onNew: (together: boolean) => void;
  onInto: (uid: string) => void;
}) {
  const { tt, lang } = useT();
  const n = files.length;
  return (
    <Modal
      open={n > 0}
      onClose={onClose}
      title={n === 1 ? tt("Where does this file go?", "จะให้ไฟล์นี้อยู่ที่ไหน") : tt(`Where do these ${n} files go?`, `จะให้ ${n} ไฟล์นี้อยู่ที่ไหน`)}
      subtitle={
        files
          .slice(0, 3)
          .map((f) => f.name)
          .join(", ") + (n > 3 ? tt(` and ${n - 3} more`, ` และอีก ${n - 3} ไฟล์`) : "")
      }
      width="max-w-xl"
    >
      <div className="space-y-2.5">
        <Choice
          main
          icon={<Layers size={19} />}
          title={tt("One new chapter", "บทใหม่ 1 บท")}
          text={
            n === 1
              ? tt(`It becomes chapter ${next}. More can be added to it later.`, `กลายเป็นบทที่ ${next} เพิ่มเนื้อหาในบทนี้ทีหลังได้`)
              : tt(`All of them inside chapter ${next}, as ${next}.1 to ${next}.${n}.`, `อยู่ในบทที่ ${next} ทั้งหมด เป็น ${next}.1 ถึง ${next}.${n}`)
          }
          onPress={() => onNew(true)}
        />
        {n > 1 ? (
          <Choice
            icon={<ListPlus size={19} />}
            title={tt(`${n} new chapters`, `บทใหม่ ${n} บท`)}
            text={tt("Each file is a chapter of its own.", "แยกไฟล์ละ 1 บท")}
            onPress={() => onNew(false)}
          />
        ) : null}
        {chapters.length ? (
          <div className="pt-2">
            <p className="mb-1.5 text-sm font-bold text-ink">{tt("Or into a chapter that is here already", "หรือเพิ่มเข้าบทที่มีอยู่แล้ว")}</p>
            <ul className="max-h-56 divide-y divide-line/60 overflow-y-auto rounded-xl border border-line">
              {chapters.map((c) => (
                <li key={c.uid}>
                  <button
                    type="button"
                    onClick={() => onInto(c.uid)}
                    className="flex min-h-11 w-full items-center gap-3 px-3.5 py-2 text-left text-sm outline-none transition-colors hover:bg-brand-tint/60 focus-visible:bg-brand-tint/60"
                  >
                    <b className="w-5 shrink-0 text-center tabular-nums text-muted">{numberOf(c.uid)}</b>
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">
                      {(lang === "th" ? c.titleTh || c.titleEn : c.titleEn || c.titleTh) || tt("Untitled chapter", "บทที่ยังไม่มีชื่อ")}
                    </span>
                    <span className="shrink-0 text-xs text-muted">{tt(`holds ${c.items.length}`, `มี ${c.items.length} ชิ้น`)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

function Choice({ icon, title, text, onPress, main = false }: { icon: ReactNode; title: string; text: string; onPress: () => void; main?: boolean }) {
  return (
    <button
      type="button"
      onClick={onPress}
      className={cn(
        "flex w-full items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-brand/25",
        main ? "border-brand bg-brand-tint/50 hover:bg-brand-tint" : "border-line hover:border-brand hover:bg-brand-tint/40",
      )}
    >
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", main ? "bg-brand text-white" : "bg-surface text-ink")}>{icon}</span>
      <span className="min-w-0">
        <span className="block font-bold text-ink">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
    </button>
  );
}
