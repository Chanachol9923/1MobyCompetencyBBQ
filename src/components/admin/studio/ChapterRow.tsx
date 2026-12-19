"use client";

import { useRef, useState, type CSSProperties, type DragEvent, type HTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { ChevronDown, GripVertical, Paperclip, Plus, Trash2 } from "lucide-react";
import { Field, Input, Textarea } from "@/components/ui";
import { IconAction } from "@/components/admin/shared";
import { MAX_CHAPTER_ITEMS, MEDIA_LIMITS } from "@/components/learning/model";
import { ChapterFiles } from "@/components/admin/studio/ChapterFiles";
import { Drop } from "@/components/admin/studio/Drop";
import { GRIP, ItemRow, onEmptySpot } from "@/components/admin/studio/ItemRow";
import {
  filesOnTheWay,
  chapterName,
  type ChapterDraft,
  type ChapterUploader,
  type ItemDraft,
} from "@/components/admin/studio/chapter-draft";
import { useSortable } from "@/components/admin/studio/useSortable";
import { twin } from "@/components/ui/TranslateOffer";
import { useT } from "@/lib/i18n";
import { chapterNameAt } from "@/lib/chapter-name";
import { cn } from "@/lib/utils";

/** What a chapter's content can be made of, for a file picker. */
export const CONTENT_TYPES = [...MEDIA_LIMITS.video.types, ...MEDIA_LIMITS.pdf.types].join(",");
export const carriesFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");

/** Between two pieces of content. */
const ITEM_GAP = 8;
/** From the chapter's edge to the line its content is on, under its number; the
 *  same room on the right for all there is in it. */
const IN = "pl-[3.25rem] pr-6 max-lg:pl-[3.75rem] max-sm:pl-1 max-sm:pr-2.5";
/** Past that line, level with the content itself. */
const UNDER = "pl-[2.625rem] max-sm:pl-2";

export type ChapterPatch = Partial<ChapterDraft> | ((c: ChapterDraft) => Partial<ChapterDraft>);

/**
 * One chapter: a box with its content in order, which is always in sight, as in
 * the course overview a learner has. Pressed, it drops down to be edited. Files
 * dropped on it go into it, open or closed.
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
  stay,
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
  /** with what was pressed */
  onToggle: (row: Element) => void;
  /** holds it where it is while things open and close around it */
  stay: (row: Element) => void;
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
  const title = chapterName(ch, n, lang);
  const plain = chapterNameAt(n);
  const minutes = ch.items.reduce((a, i) => a + (Number(i.minutes) || 0), 0);
  const going = filesOnTheWay(ch);
  const failed = ch.items.filter((i) => i.uploadError).length;

  const press = (e: MouseEvent<HTMLElement>) => {
    setOpenItem(null);
    onToggle(e.currentTarget);
  };

  /** While a chapter holds one thing, the two share a name. */
  const rename = (key: "titleEn" | "titleTh", v: string) =>
    onPatch((c) => ({
      [key]: v,
      ...(c.items.length === 1 && c.items[0]![key] === c[key] ? { items: [{ ...c.items[0]!, [key]: v }] } : {}),
    }));
  const patchItem = (uid: string, p: Partial<ItemDraft>) =>
    onPatch((c) => ({ items: c.items.map((i) => (i.uid === uid ? { ...i, ...p } : i)) }));

  const { itemRef, handle, style: itemStyle, dragging } = useSortable(ch.items.length, ITEM_GAP, (from, to) =>
    onPatch((c) => {
      const next = [...c.items];
      next.splice(to, 0, ...next.splice(from, 1));
      return { items: next };
    }),
  );

  return (
    <li
      ref={rowRef}
      style={{ ...style, "--i": Math.min(index, 8) } as CSSProperties}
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
      // closed, the whole box opens it; open, only its first line closes it again
      onClick={(e) => !open && onEmptySpot(e) && press(e)}
      className={cn(
        "chapter-in rounded-xl pb-4 max-sm:pb-2 border bg-white transition-[border-color,box-shadow,background-color]",
        lifted && "shadow-[0_14px_34px_rgb(16_24_40/.2)]",
        open ? "border-brand/40 shadow-sm" : "cursor-pointer border-line/70 hover:border-brand/40 hover:shadow-sm",
        over && "border-brand bg-brand-tint ring-3 ring-brand/20",
      )}
    >
      <div
        onClick={(e) => open && onEmptySpot(e) && press(e)}
        className="flex cursor-pointer items-center gap-3 rounded-t-xl py-5 pl-2 pr-6 max-sm:gap-1.5 max-sm:py-3 max-sm:pl-0 max-sm:pr-2"
      >
        <button
          type="button"
          data-handle
          {...grip}
          disabled={chapters.length < 2}
          aria-label={tt(
            `Move ${title}, number ${n} of ${chapters.length}. Use the up and down arrows.`,
            `ย้าย ${title} ลำดับที่ ${n} จาก ${chapters.length} ใช้ลูกศรขึ้นลง`,
          )}
          title={tt("Drag to reorder", "ลากเพื่อสลับลำดับ")}
          className={GRIP}
        >
          <GripVertical size={18} />
        </button>
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ink text-sm font-bold tabular-nums text-white">{n}</span>
        <button type="button" onClick={press} className="min-h-11 min-w-0 flex-1 cursor-pointer text-left" aria-expanded={open}>
          <span className="line-clamp-2 break-words text-sm font-bold leading-snug text-ink">
            {over ? tt(`Let go to add to chapter ${n}`, `ปล่อยเพื่อเพิ่มเข้าบทที่ ${n}`) : title}
          </span>
          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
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
            {going ? <span className="text-brand">{tt(`${going} uploading`, `กำลังอัปโหลด ${going} ไฟล์`)}</span> : null}
            {failed ? <span className="text-accent">{tt(`${failed} not uploaded`, `อัปโหลดไม่สำเร็จ ${failed} ไฟล์`)}</span> : null}
            {ch.files.length ? (
              <span className="inline-flex items-center gap-1">
                <Paperclip size={11} /> {tt(`${ch.files.length} to download`, `ไฟล์ดาวน์โหลด ${ch.files.length}`)}
              </span>
            ) : null}
          </span>
        </button>
        <div className="flex shrink-0 gap-2">
          {/* keeps its place while hidden, so the name never wraps anew */}
          <IconAction
            tone="danger"
            className={cn("size-10 transition-[opacity,visibility] duration-200", !open && "invisible opacity-0")}
            aria-label={tt(`Remove chapter ${n}`, `ลบบทที่ ${n}`)}
            onClick={onRemove}
          >
            <Trash2 size={16} />
          </IconAction>
          <IconAction tone="brand" aria-label={open ? tt(`Close chapter ${n}`, `ปิดบทที่ ${n}`) : tt(`Edit chapter ${n}`, `แก้ไขบทที่ ${n}`)} onClick={press} className="size-10">
            <ChevronDown size={18} className={cn("transition-transform", open && "rotate-180")} />
          </IconAction>
        </div>
      </div>

      {/* what is in it is seen at once, open or closed, and stands still as the
          chapter opens: all there is to edit drops down under it (owner, 2026-12-20) */}
      <ol className={cn("flex flex-col pb-2 empty:hidden", IN)} style={{ gap: ITEM_GAP }}>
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
            open={open && openItem === item.uid}
            editing={open}
            chapter={ch}
            chapters={chapters}
            uploader={uploader}
            subtitles={subtitles(item)}
            onToggle={(row) => {
              setOpenItem((o) => (open && o === item.uid ? null : item.uid));
              // straight to this one, from a chapter that is closed
              if (open) stay(row);
              else onToggle(row);
            }}
            onPatch={(p) => patchItem(item.uid, p)}
            onRemove={() => onRemoveItem(item)}
            onMove={(to) => onMoveItem(item, to)}
          />
        ))}
      </ol>

      <Drop open={open}>
        {/* one more line of the list, in line with the ones above it */}
        <div className={cn("pb-8 max-sm:pb-6", IN)}>
          <div className={UNDER}>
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
                className="flex min-h-13 w-full items-center gap-3 rounded-xl border border-dashed border-line-2 px-4 py-3 text-left text-sm font-medium text-brand outline-none transition-colors hover:border-brand hover:bg-brand-tint/60 focus-visible:bg-brand-tint/60"
              >
                <Plus size={16} className="shrink-0" /> {tt("Add videos or PDFs to this chapter", "เพิ่มวิดีโอหรือ PDF ในบทนี้")}
                <span className="font-normal text-muted max-sm:hidden">{tt("or drop them here", "หรือลากมาวางตรงนี้")}</span>
              </button>
            ) : null}
          </div>
        </div>
        <div className={cn("border-t border-line/60 pb-5 pt-8 max-sm:pb-4 max-sm:pt-6", IN)}>
          <div className={cn("space-y-8 max-sm:space-y-6", UNDER)}>
            <div className="grid grid-cols-1 gap-x-6 gap-y-8 max-sm:gap-y-6 sm:grid-cols-2">
              <Field
                twin={twin(ch.titleTh, ch.titleEn, "en", "chapter title", (v) => rename("titleEn", v))}
                label={tt("Chapter title (English)", "ชื่อบท (อังกฤษ)")}
              >
                <Input autoFocus={fresh} value={ch.titleEn} maxLength={160} placeholder={plain.en} onChange={(e) => rename("titleEn", e.target.value)} />
              </Field>
              <Field twin={twin(ch.titleEn, ch.titleTh, "th", "chapter title", (v) => rename("titleTh", v))} label={tt("Chapter title (Thai)", "ชื่อบท (ไทย)")}>
                <Input value={ch.titleTh} maxLength={160} placeholder={ch.titleEn.trim() ? tt("Optional", "ไม่บังคับ") : plain.th} onChange={(e) => rename("titleTh", e.target.value)} />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-x-6 gap-y-8 max-sm:gap-y-6 sm:grid-cols-2">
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
        </div>
      </Drop>
    </li>
  );
}
