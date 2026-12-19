"use client";

import { useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { CheckCircle2, ChevronDown, ExternalLink, FileText, GripVertical, RefreshCw, UploadCloud, Video, X } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { IconAction } from "@/components/admin/shared";
import { checkFile } from "@/components/admin/media-upload";
import { MAX_CHAPTER_ITEMS, MEDIA_LIMITS } from "@/components/learning/model";
import { formatBytes } from "@/components/learning/media-types";
import { isEmptyItem, type ChapterDraft, type ChapterUploader, type ItemDraft } from "@/components/admin/studio/chapter-draft";
import { twin } from "@/components/ui/TranslateOffer";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const GRIP =
  "grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink active:cursor-grabbing disabled:invisible max-lg:w-10";

/** One video or document of a chapter: a row to put in order, opening for its name, length and file. */
export function ItemRow({
  item,
  number,
  position,
  of,
  rowRef,
  style,
  lifted,
  grip,
  open,
  chapter,
  chapters,
  uploader,
  subtitles,
  onToggle,
  onPatch,
  onRemove,
  onMove,
}: {
  item: ItemDraft;
  /** "2.1" */
  number: string;
  position: number;
  of: number;
  rowRef: (el: HTMLElement | null) => void;
  style?: CSSProperties;
  lifted: boolean;
  grip: HTMLAttributes<HTMLButtonElement>;
  open: boolean;
  chapter: ChapterDraft;
  chapters: ChapterDraft[];
  uploader: ChapterUploader;
  subtitles: ReactNode;
  onToggle: () => void;
  onPatch: (p: Partial<ItemDraft>) => void;
  onRemove: () => void;
  onMove: (to: string) => void;
}) {
  const { tt, lang } = useT();
  const input = useRef<HTMLInputElement>(null);
  const pdf = item.kind === "PDF";
  const Icon = pdf ? FileText : Video;
  const title = (lang === "th" ? item.titleTh || item.titleEn : item.titleEn || item.titleTh) || "";
  const nameOf = (c: ChapterDraft) => (lang === "th" ? c.titleTh || c.titleEn : c.titleEn || c.titleTh) || tt("Untitled chapter", "บทที่ยังไม่มีชื่อ");

  return (
    <li ref={rowRef} style={style} className={cn("bg-white", lifted && "relative z-10 shadow-[0_10px_26px_rgb(16_24_40/.18)]")}>
      <input
        ref={input}
        type="file"
        accept={(pdf ? MEDIA_LIMITS.pdf.types : MEDIA_LIMITS.video.types).join(",")}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const problem = checkFile(f, pdf ? "pdf" : "video");
          if (problem) onPatch({ uploadError: problem });
          else uploader.start(item.uid, f);
        }}
      />
      <div className="flex items-center gap-2 py-1.5 pl-1 pr-2">
        <button
          type="button"
          data-handle
          {...grip}
          disabled={of < 2}
          aria-label={tt(
            `Move ${title || number}, ${position} of ${of}. Use the up and down arrows.`,
            `ย้าย ${title || number} ลำดับที่ ${position} จาก ${of} ใช้ลูกศรขึ้นลง`,
          )}
          title={tt("Drag to reorder", "ลากเพื่อสลับลำดับ")}
          className={GRIP}
        >
          <GripVertical size={16} />
        </button>
        <span className="w-8 shrink-0 text-sm font-bold tabular-nums text-muted">{number}</span>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg max-sm:hidden", pdf ? "bg-brand-tint text-brand" : "bg-accent/10 text-accent")}>
          <Icon size={16} />
        </span>
        <button type="button" onClick={onToggle} aria-expanded={open} className="min-h-11 min-w-0 flex-1 text-left">
          <span className={cn("line-clamp-2 break-words text-sm font-medium leading-snug", title ? "text-ink" : "text-muted")}>
            {title || tt("Untitled", "ยังไม่มีชื่อ")}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted">
            <span>
              {pdf
                ? item.media || item.upload
                  ? tt(`PDF · ${item.pages || "?"} pages`, `PDF · ${item.pages || "?"} หน้า`)
                  : tt(`Document · ${item.minutes || 0} min read`, `เอกสาร · อ่าน ${item.minutes || 0} นาที`)
                : tt(`Video · ${item.minutes || 0} min`, `วิดีโอ · ${item.minutes || 0} นาที`)}
            </span>
            {item.upload ? (
              <span className="tabular-nums text-brand">
                {tt("Uploading", "กำลังอัปโหลด")} {item.upload.progress}%
              </span>
            ) : item.uploadError ? (
              <span className="text-accent">{tt(item.uploadError.en, item.uploadError.th)}</span>
            ) : isEmptyItem(item) ? (
              <span className="text-amber">{tt("No file yet", "ยังไม่มีไฟล์")}</span>
            ) : null}
          </span>
        </button>
        {item.upload ? null : item.uploadError && uploader.canRetry(item.uid) ? (
          <Button size="sm" variant="outline" className="shrink-0" onClick={() => uploader.retry(item.uid)}>
            <RefreshCw size={14} /> {tt("Try again", "ลองอีกครั้ง")}
          </Button>
        ) : isEmptyItem(item) ? (
          <Button size="sm" variant="outline" className="shrink-0" onClick={() => input.current?.click()}>
            <UploadCloud size={14} />
            <span className="max-sm:sr-only">{pdf ? tt("Upload PDF", "อัปโหลด PDF") : tt("Upload video", "อัปโหลดวิดีโอ")}</span>
          </Button>
        ) : null}
        <IconAction tone="brand" aria-label={open ? tt(`Close ${number}`, `ปิด ${number}`) : tt(`Edit ${number}`, `แก้ไข ${number}`)} onClick={onToggle}>
          <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} />
        </IconAction>
        <IconAction tone="danger" aria-label={tt(`Remove ${number}`, `นำ ${number} ออก`)} onClick={onRemove}>
          <X size={15} />
        </IconAction>
      </div>

      {item.upload ? (
        <div className="h-1 w-full overflow-hidden bg-line/60">
          <div className="h-full origin-left bg-brand transition-transform duration-300" style={{ transform: `scaleX(${item.upload.progress / 100})` }} />
        </div>
      ) : null}

      {open ? (
        <div className="grid gap-3 border-t border-line/60 bg-surface/40 p-4 sm:grid-cols-2">
          <Field twin={twin(item.titleTh, item.titleEn, "en", "lesson title", (v) => onPatch({ titleEn: v }))} label={tt("Name (English)", "ชื่อเนื้อหา (อังกฤษ)")}>
            <Input value={item.titleEn} maxLength={160} onChange={(e) => onPatch({ titleEn: e.target.value })} />
          </Field>
          <Field twin={twin(item.titleEn, item.titleTh, "th", "lesson title", (v) => onPatch({ titleTh: v }))} label={tt("Name (Thai)", "ชื่อเนื้อหา (ไทย)")}>
            <Input value={item.titleTh} maxLength={160} placeholder={tt("Optional", "ไม่บังคับ")} onChange={(e) => onPatch({ titleTh: e.target.value })} />
          </Field>
          <div className={cn("grid gap-3", pdf && (item.media || item.upload) && "grid-cols-2")}>
            <Field label={pdf ? tt("Reading minutes", "นาทีในการอ่าน") : tt("Minutes", "นาที")}>
              <Input type="number" min={0} value={item.minutes} onChange={(e) => onPatch({ minutes: e.target.value })} />
            </Field>
            {pdf && (item.media || item.upload) ? (
              <Field label={tt("Pages", "จำนวนหน้า")}>
                <Input type="number" min={0} value={item.pages} onChange={(e) => onPatch({ pages: e.target.value })} />
              </Field>
            ) : null}
          </div>
          {chapters.length > 1 ? (
            <Field label={tt("In chapter", "อยู่ในบท")}>
              <Select value={chapter.uid} onChange={(e) => e.target.value !== chapter.uid && onMove(e.target.value)}>
                {chapters.map((c, i) => (
                  <option key={c.uid} value={c.uid} disabled={c.uid !== chapter.uid && c.items.length >= MAX_CHAPTER_ITEMS}>
                    {i + 1}. {nameOf(c)}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          {item.media ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-white px-3 py-2.5 sm:col-span-2">
              <CheckCircle2 size={18} className="shrink-0 text-success" />
              <div className="min-w-0 flex-1 basis-44">
                <p className="truncate text-sm font-medium text-ink">{item.media.name}</p>
                <p className="text-xs text-muted">{formatBytes(item.media.bytes)}</p>
                {subtitles ? <div className="mt-1">{subtitles}</div> : null}
              </div>
              <a
                href={item.media.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted hover:bg-surface hover:text-ink max-lg:min-h-11"
              >
                <ExternalLink size={14} /> {tt("Open", "เปิดดู")}
              </a>
              <button
                type="button"
                onClick={() => input.current?.click()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-brand hover:bg-brand-tint max-lg:min-h-11"
              >
                <RefreshCw size={14} /> {tt("Replace", "เปลี่ยนไฟล์")}
              </button>
            </div>
          ) : pdf && !item.upload ? (
            <>
              <Field
                twin={twin(item.bodyTh, item.bodyEn, "en", "text of the chapter", (v) => onPatch({ bodyEn: v }))}
                className="sm:col-span-2"
                label={tt("Document text (English)", "เนื้อหาเอกสาร (อังกฤษ)")}
                hint={tt("Leave a blank line between paragraphs.", "เว้นบรรทัดว่างระหว่างย่อหน้า")}
              >
                <Textarea rows={8} value={item.bodyEn} onChange={(e) => onPatch({ bodyEn: e.target.value })} />
              </Field>
              <Field
                twin={twin(item.bodyEn, item.bodyTh, "th", "text of the chapter", (v) => onPatch({ bodyTh: v }))}
                className="sm:col-span-2"
                label={tt("Document text (Thai)", "เนื้อหาเอกสาร (ไทย)")}
              >
                <Textarea rows={8} value={item.bodyTh} placeholder={tt("Optional", "ไม่บังคับ")} onChange={(e) => onPatch({ bodyTh: e.target.value })} />
              </Field>
            </>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
