"use client";

import { useRef, type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { CheckCircle2, ChevronDown, ExternalLink, FileText, GripVertical, RefreshCw, UploadCloud, Video, X } from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { IconAction } from "@/components/admin/shared";
import { checkFile } from "@/components/admin/media-upload";
import { MAX_CHAPTER_ITEMS, MEDIA_LIMITS } from "@/components/learning/model";
import { formatBytes } from "@/components/learning/media-types";
import { Drop } from "@/components/admin/studio/Drop";
import { chapterName, isEmptyItem, type ChapterDraft, type ChapterUploader, type ItemDraft } from "@/components/admin/studio/chapter-draft";
import { twin } from "@/components/ui/TranslateOffer";
import { useT } from "@/lib/i18n";
import { numberedChapter } from "@/lib/chapter-name";
import { cn } from "@/lib/utils";

export const GRIP =
  "grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink active:cursor-grabbing disabled:invisible max-lg:w-10";

/** The press was on the box itself, not on a button or a field in it. */
export const onEmptySpot = (e: MouseEvent<HTMLElement>) => {
  const hit = (e.target as Element).closest("button, a, input, textarea, select, label, [data-item]");
  return !hit || hit === e.currentTarget;
};

/** The tools of a row fade in when its chapter opens; hidden, they keep their place. */
const TOOL = "transition-[opacity,visibility] duration-200";
const AWAY = "invisible opacity-0";

/**
 * One video or document of a chapter, on the chapter's line as in the learner's
 * course overview. While its chapter is closed it is one plain line to read;
 * once the chapter is open the same line has an edge and its tools, and opens
 * for its name, length and file.
 */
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
  editing,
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
  /** its chapter is open */
  editing: boolean;
  chapter: ChapterDraft;
  chapters: ChapterDraft[];
  uploader: ChapterUploader;
  subtitles: ReactNode;
  /** with the row, which is to stay where it is */
  onToggle: (row: Element) => void;
  onPatch: (p: Partial<ItemDraft>) => void;
  onRemove: () => void;
  onMove: (to: string) => void;
}) {
  const { tt, lang } = useT();
  const input = useRef<HTMLInputElement>(null);
  const pdf = item.kind === "PDF";
  const Icon = pdf ? FileText : Video;
  const row = useRef<HTMLDivElement>(null);
  const press = () => row.current && onToggle(row.current);
  const movable = editing && of > 1;
  const title = (lang === "th" ? item.titleTh || item.titleEn : item.titleEn || item.titleTh) || "";

  return (
    <li ref={rowRef} style={style} className="relative flex items-stretch gap-2.5 max-sm:gap-1.5">
      {/* the line it is on, from the chapter's number down */}
      <span className="relative w-8 shrink-0">
        <span
          aria-hidden
          className={cn(
            "absolute -top-2 left-1/2 w-px -translate-x-1/2 border-l border-dashed border-ink/25 transition-opacity",
            position === of ? "bottom-auto h-8" : "-bottom-2",
            lifted && "opacity-0",
          )}
        />
        <span
          aria-hidden
          className={cn(
            "absolute left-1/2 top-[22px] size-2.5 -translate-x-1/2 rounded-full border-2 bg-card",
            isEmptyItem(item) && !item.upload ? "border-line-2" : "border-brand",
            TOOL,
            movable && AWAY,
          )}
        />
        {/* while the chapter is open its dot is the handle, in the same place */}
        {of > 1 ? (
          <button
            type="button"
            data-handle
            {...grip}
            aria-label={tt(
              `Move ${title || number}, ${position} of ${of}. Use the up and down arrows.`,
              `ย้าย ${title || number} ลำดับที่ ${position} จาก ${of} ใช้ลูกศรขึ้นลง`,
            )}
            title={tt("Drag to reorder", "ลากเพื่อสลับลำดับ")}
            className={cn(GRIP, "absolute left-0 top-[9px] h-9 bg-card transition-[opacity,visibility,color,background-color] max-lg:w-8", !movable && AWAY)}
          >
            <GripVertical size={16} />
          </button>
        ) : null}
      </span>
      <div
        ref={row}
        className={cn(
          "min-w-0 flex-1 rounded-xl border bg-white transition-[border-color,background-color] duration-200",
          !editing ? "border-transparent hover:bg-brand-tint/60" : open ? "border-brand/40" : "border-line hover:border-brand/50",
          lifted && "shadow-[0_10px_26px_rgb(16_24_40/.18)]",
        )}
      >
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
      <div
        data-item
        onClick={(e) => onEmptySpot(e) && press()}
        className="flex min-h-13 cursor-pointer items-center gap-3 pl-4 pr-2.5 max-sm:gap-2 max-sm:pl-3 max-sm:pr-1.5">
        <span className="min-w-7 shrink-0 text-sm font-bold tabular-nums text-brand">{number}</span>
        <Icon size={16} className={cn("shrink-0", pdf ? "text-brand" : "text-accent")} />
        <button
          type="button"
          onClick={press}
          aria-expanded={open}
          className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-3 text-left max-sm:min-h-11 max-sm:gap-2"
        >
          <span className={cn("line-clamp-1 min-w-0 break-all text-sm font-medium leading-snug", title ? "text-ink" : "text-muted")}>
            {title || (pdf ? tt("Document", "เอกสาร") : tt("Video", "วิดีโอ"))}
          </span>
          {/* the icon says what it is, so this only says how long */}
          <span className="shrink-0 whitespace-nowrap text-xs text-muted">
            {item.upload ? (
              <span className="tabular-nums text-brand">
                {tt("Uploading", "กำลังอัปโหลด")} {item.upload.progress}%
              </span>
            ) : item.uploadError ? (
              <span className="text-accent">{tt("Not uploaded", "อัปโหลดไม่สำเร็จ")}</span>
            ) : isEmptyItem(item) ? (
              <span className="text-amber">{tt("No file yet", "ยังไม่มีไฟล์")}</span>
            ) : pdf && Number(item.pages) ? (
              tt(`${item.pages} pages`, `${item.pages} หน้า`)
            ) : Number(item.minutes) ? (
              tt(`${item.minutes} min`, `${item.minutes} นาที`)
            ) : null}
          </span>
        </button>
        {/* they keep their place while the chapter is closed, so nothing moves when it opens */}
        <span className={cn("flex shrink-0 items-center gap-2", TOOL, !editing && `${AWAY} max-sm:hidden`)}>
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
          <IconAction tone="brand" aria-label={open ? tt(`Close ${number}`, `ปิด ${number}`) : tt(`Edit ${number}`, `แก้ไข ${number}`)} onClick={press} className="size-9">
            <ChevronDown size={16} className={cn("transition-transform", open && "rotate-180")} />
          </IconAction>
          <IconAction
            tone="danger"
            aria-label={tt(`Remove ${number}`, `นำ ${number} ออก`)}
            className="size-9"
            onClick={onRemove}
          >
            <X size={16} />
          </IconAction>
        </span>
      </div>

      {item.upload ? (
        <div className="h-1 w-full overflow-hidden rounded-b-xl bg-line/60">
          <div className="h-full origin-left bg-brand transition-transform duration-300" style={{ transform: `scaleX(${item.upload.progress / 100})` }} />
        </div>
      ) : null}

      {item.uploadError && editing ? <p className="px-3 pb-2.5 text-xs text-accent">{tt(item.uploadError.en, item.uploadError.th)}</p> : null}

      <Drop open={open}>
        <div className="grid grid-cols-1 gap-x-6 gap-y-6 rounded-b-xl border-t border-line/60 bg-surface/40 p-6 max-sm:gap-y-5 max-sm:p-4 sm:grid-cols-2">
          <Field twin={twin(item.titleTh, item.titleEn, "en", "lesson title", (v) => onPatch({ titleEn: v }))} label={tt("Name (English)", "ชื่อเนื้อหา (อังกฤษ)")}>
            <Input value={item.titleEn} maxLength={160} onChange={(e) => onPatch({ titleEn: e.target.value })} />
          </Field>
          <Field twin={twin(item.titleEn, item.titleTh, "th", "lesson title", (v) => onPatch({ titleTh: v }))} label={tt("Name (Thai)", "ชื่อเนื้อหา (ไทย)")}>
            <Input value={item.titleTh} maxLength={160} placeholder={tt("Optional", "ไม่บังคับ")} onChange={(e) => onPatch({ titleTh: e.target.value })} />
          </Field>
          <div className={cn("grid items-end gap-3", pdf && (item.media || item.upload) && "grid-cols-2")}>
            <Field label={pdf ? tt("Reading minutes", "เวลาอ่าน (นาที)") : tt("Minutes", "นาที")}>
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
                    {numberedChapter(`${i + 1}`, chapterName(c, i + 1, lang), ". ")}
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
      </Drop>
      </div>
    </li>
  );
}
