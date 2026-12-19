"use client";

import { useRef, useState, type CSSProperties, type DragEvent, type HTMLAttributes, type ReactNode } from "react";
import { ChevronDown, GripVertical, Paperclip, Plus, Trash2 } from "lucide-react";
import { Field, Input, Textarea } from "@/components/ui";
import { IconAction } from "@/components/admin/shared";
import { MAX_CHAPTER_ITEMS, MEDIA_LIMITS } from "@/components/learning/model";
import { ChapterFiles } from "@/components/admin/studio/ChapterFiles";
import { GRIP, ItemRow } from "@/components/admin/studio/ItemRow";
import {
  filesOnTheWay,
  isBlankChapter,
  isEmptyItem,
  type ChapterDraft,
  type ChapterUploader,
  type ItemDraft,
} from "@/components/admin/studio/chapter-draft";
import { useSortable } from "@/components/admin/studio/useSortable";
import { twin } from "@/components/ui/TranslateOffer";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** What a chapter's content can be made of, for a file picker. */
export const CONTENT_TYPES = [...MEDIA_LIMITS.video.types, ...MEDIA_LIMITS.pdf.types].join(",");
export const carriesFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");

export type ChapterPatch = Partial<ChapterDraft> | ((c: ChapterDraft) => Partial<ChapterDraft>);

/**
 * One chapter: a box with its content in order. Files dropped on it go into it,
 * open or closed.
 */
export function ChapterRow({
  ch,
  index,
  chapters,
  rowRef,
  style,
  lifted,
  grip,
  open,
  fresh,
  uploader,
  onToggle,
  onPatch,
  onRemove,
  onFiles,
  onRemoveItem,
  onMoveItem,
  subtitles,
}: {
  ch: ChapterDraft;
  index: number;
  chapters: ChapterDraft[];
  rowRef: (el: HTMLElement | null) => void;
  style?: CSSProperties;
  /** it is being carried to another place */
  lifted: boolean;
  grip: HTMLAttributes<HTMLButtonElement>;
  open: boolean;
  /** made just now: its name comes first */
  fresh: boolean;
  uploader: ChapterUploader;
  onToggle: () => void;
  onPatch: (p: ChapterPatch) => void;
  onRemove: () => void;
  onFiles: (list: File[]) => void;
  onRemoveItem: (item: ItemDraft) => void;
  onMoveItem: (item: ItemDraft, to: string) => void;
  subtitles: (item: ItemDraft) => ReactNode;
}) {
  const { tt, lang } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [openItem, setOpenItem] = useState<string | null>(null);
  const n = index + 1;
  const title = (lang === "th" ? ch.titleTh || ch.titleEn : ch.titleEn || ch.titleTh) || "";
  const missingTitle = !ch.titleEn.trim() && !isBlankChapter(ch);
  const minutes = ch.items.reduce((a, i) => a + (Number(i.minutes) || 0), 0);
  const going = filesOnTheWay(ch);
  const failed = ch.items.filter((i) => i.uploadError).length;
  const without = ch.items.filter((i) => isEmptyItem(i) && !i.upload).length;

  /** While a chapter holds one thing, the two share a name. */
  const rename = (key: "titleEn" | "titleTh", v: string) =>
    onPatch((c) => ({
      [key]: v,
      ...(c.items.length === 1 && c.items[0]![key] === c[key] ? { items: [{ ...c.items[0]!, [key]: v }] } : {}),
    }));
  const patchItem = (uid: string, p: Partial<ItemDraft>) =>
    onPatch((c) => ({ items: c.items.map((i) => (i.uid === uid ? { ...i, ...p } : i)) }));

  const { itemRef, handle, style: itemStyle, dragging } = useSortable(ch.items.length, 0, (from, to) =>
    onPatch((c) => {
      const next = [...c.items];
      next.splice(to, 0, ...next.splice(from, 1));
      return { items: next };
    }),
  );

  return (
    <li
      ref={rowRef}
      style={style}
      onDragOver={(e) => {
        if (!carriesFiles(e) || e.defaultPrevented) return setOver(false);
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        setOver(false);
        if (!carriesFiles(e) || e.defaultPrevented) return;
        e.preventDefault();
        onFiles(Array.from(e.dataTransfer.files));
      }}
      className={cn(
        "overflow-hidden rounded-xl border bg-white transition-[border-color,box-shadow,background-color]",
        lifted && "shadow-[0_14px_34px_rgb(16_24_40/.2)]",
        open ? "border-brand/40 shadow-sm" : "border-line/70",
        missingTitle && "border-accent/50",
        over && "border-brand bg-brand-tint ring-3 ring-brand/20",
      )}
    >
      <div className="flex items-center gap-2.5 p-3 pl-1.5 max-sm:gap-1.5 max-sm:pl-0 max-sm:pr-2">
        <button
          type="button"
          data-handle
          {...grip}
          disabled={chapters.length < 2}
          aria-label={tt(
            `Move ${title || "chapter"}, number ${n} of ${chapters.length}. Use the up and down arrows.`,
            `ย้าย ${title || "บทนี้"} ลำดับที่ ${n} จาก ${chapters.length} ใช้ลูกศรขึ้นลง`,
          )}
          title={tt("Drag to reorder", "ลากเพื่อสลับลำดับ")}
          className={GRIP}
        >
          <GripVertical size={18} />
        </button>
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ink text-sm font-bold tabular-nums text-white">{n}</span>
        <button type="button" onClick={onToggle} className="min-h-11 min-w-0 flex-1 text-left" aria-expanded={open}>
          <span className={cn("line-clamp-2 break-words text-sm font-bold leading-snug", title ? "text-ink" : "text-muted")}>
            {over ? tt(`Let go to add to chapter ${n}`, `ปล่อยเพื่อเพิ่มเข้าบทที่ ${n}`) : title || tt("Untitled chapter", "บทที่ยังไม่มีชื่อ")}
          </span>
          <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 text-xs text-muted">
            {ch.items.length ? (
              <span>
                {tt(
                  `${ch.items.length} ${ch.items.length === 1 ? "item" : "items"} · ${minutes} min`,
                  `เนื้อหา ${ch.items.length} ชิ้น · ${minutes} นาที`,
                )}
              </span>
            ) : (
              <span className="text-amber">{tt("Nothing in it yet", "ยังไม่มีเนื้อหา")}</span>
            )}
            {missingTitle ? <span className="text-accent">{tt("Needs an English title", "ต้องมีชื่อภาษาอังกฤษ")}</span> : null}
            {going ? <span className="text-brand">{tt(`${going} uploading`, `กำลังอัปโหลด ${going} ไฟล์`)}</span> : null}
            {failed ? <span className="text-accent">{tt(`${failed} not uploaded`, `อัปโหลดไม่สำเร็จ ${failed} ไฟล์`)}</span> : null}
            {without && !failed ? <span className="text-amber">{tt(`${without} without a file`, `ยังไม่มีไฟล์ ${without} ชิ้น`)}</span> : null}
            {ch.files.length ? (
              <span className="inline-flex items-center gap-1">
                <Paperclip size={11} /> {tt(`${ch.files.length} to download`, `ไฟล์ดาวน์โหลด ${ch.files.length}`)}
              </span>
            ) : null}
          </span>
        </button>
        <div className="flex shrink-0 gap-1.5">
          <IconAction tone="brand" aria-label={open ? tt(`Close chapter ${n}`, `ปิดบทที่ ${n}`) : tt(`Edit chapter ${n}`, `แก้ไขบทที่ ${n}`)} onClick={onToggle}>
            <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} />
          </IconAction>
          <IconAction tone="danger" aria-label={tt(`Remove chapter ${n}`, `ลบบทที่ ${n}`)} onClick={onRemove}>
            <Trash2 size={14} />
          </IconAction>
        </div>
      </div>

      {open ? (
        <div className="space-y-5 border-t border-line/70 bg-surface/30 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              twin={twin(ch.titleTh, ch.titleEn, "en", "chapter title", (v) => rename("titleEn", v))}
              label={`${tt("Chapter title (English)", "ชื่อบท (อังกฤษ)")} *`}
            >
              <Input autoFocus={fresh} value={ch.titleEn} maxLength={160} onChange={(e) => rename("titleEn", e.target.value)} />
            </Field>
            <Field twin={twin(ch.titleEn, ch.titleTh, "th", "chapter title", (v) => rename("titleTh", v))} label={tt("Chapter title (Thai)", "ชื่อบท (ไทย)")}>
              <Input value={ch.titleTh} maxLength={160} placeholder={tt("Optional", "ไม่บังคับ")} onChange={(e) => rename("titleTh", e.target.value)} />
            </Field>
          </div>

          <section>
            <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4">
              <h4 className="text-sm font-bold text-ink">{tt("Content", "เนื้อหาในบท")}</h4>
              {ch.items.length > 1 ? (
                <p className="text-xs text-muted">{tt("The chapter is done once a learner has finished all of them.", "ผู้เรียนต้องเรียนครบทุกชิ้น บทนี้จึงจะจบ")}</p>
              ) : null}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <ol className="divide-y divide-line/60 empty:hidden">
                {ch.items.map((item, i) => (
                  <ItemRow
                    key={item.uid}
                    item={item}
                    number={`${n}.${i + 1}`}
                    position={i + 1}
                    of={ch.items.length}
                    rowRef={itemRef(i)}
                    style={itemStyle(i)}
                    lifted={dragging === i}
                    grip={handle(i)}
                    open={openItem === item.uid}
                    chapter={ch}
                    chapters={chapters}
                    uploader={uploader}
                    subtitles={subtitles(item)}
                    onToggle={() => setOpenItem((o) => (o === item.uid ? null : item.uid))}
                    onPatch={(p) => patchItem(item.uid, p)}
                    onRemove={() => onRemoveItem(item)}
                    onMove={(to) => onMoveItem(item, to)}
                  />
                ))}
              </ol>
              <input
                ref={input}
                type="file"
                multiple
                accept={CONTENT_TYPES}
                className="hidden"
                onChange={(e) => {
                  const list = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  if (list.length) onFiles(list);
                }}
              />
              {ch.items.length < MAX_CHAPTER_ITEMS ? (
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  className={cn(
                    "flex min-h-12 w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-medium text-brand outline-none transition-colors hover:bg-brand-tint/60 focus-visible:bg-brand-tint/60",
                    ch.items.length > 0 && "border-t border-dashed border-line",
                  )}
                >
                  <Plus size={16} className="shrink-0" /> {tt("Add videos or PDFs to this chapter", "เพิ่มวิดีโอหรือ PDF ในบทนี้")}
                  <span className="font-normal text-muted max-sm:hidden">{tt("or drop them here", "หรือลากมาวางตรงนี้")}</span>
                </button>
              ) : null}
            </div>
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            <ChapterFiles
              files={ch.files}
              ownPdf={ch.items.some((i) => i.kind === "PDF" && (i.media || i.upload))}
              onAdd={(list) => {
                const rows = uploader.attach(list);
                onPatch((c) => ({ files: [...c.files, ...rows] }));
              }}
              onChange={(files) => onPatch({ files })}
              onRetry={uploader.resend}
            />
            <Field
              twin={twin(ch.summaryTh, ch.summaryEn, "en", "chapter summary", (v) => onPatch({ summaryEn: v }))}
              label={tt("Summary (English)", "สรุปเนื้อหา (อังกฤษ)")}
            >
              <Textarea value={ch.summaryEn} placeholder={tt("What this chapter covers", "บทนี้ครอบคลุมเรื่องอะไร")} onChange={(e) => onPatch({ summaryEn: e.target.value })} />
            </Field>
            <Field twin={twin(ch.summaryEn, ch.summaryTh, "th", "chapter summary", (v) => onPatch({ summaryTh: v }))} label={tt("Summary (Thai)", "สรุปเนื้อหา (ไทย)")}>
              <Textarea value={ch.summaryTh} placeholder={tt("Optional", "ไม่บังคับ")} onChange={(e) => onPatch({ summaryTh: e.target.value })} />
            </Field>
          </div>
        </div>
      ) : null}
    </li>
  );
}
