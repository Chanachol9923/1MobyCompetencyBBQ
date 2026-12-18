"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, RefreshCw, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui";
import { FileTile } from "@/components/learning/LessonFiles";
import { FILE_TYPES, MAX_CHAPTER_FILES, MEDIA_LIMITS } from "@/components/learning/model";
import { formatBytes } from "@/components/learning/media-types";
import { checkFile } from "@/components/admin/media-upload";
import type { Bilingual } from "@/components/admin/content-types";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type FileDraft = {
  key: string;
  name: string;
  /** "" until it has arrived */
  url: string;
  bytes: number;
  /** 0-100 on its way up, null otherwise */
  progress: number | null;
  error: Bilingual | null;
  /** a further part of the lesson rather than a file to take away */
  inLesson?: boolean;
};

const split = (name: string): [string, string] => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
};

const small =
  "grid size-8 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink disabled:pointer-events-none disabled:opacity-30 max-lg:size-11";

/**
 * The files learners can take away from one chapter: any number, of any of the
 * usual kinds, dropped here together. The name is what the learner will see
 * and what the file is called on their computer, so it can be put right.
 */
export function ChapterFiles({
  files,
  ownPdf,
  onAdd,
  onChange,
  onRetry,
}: {
  files: FileDraft[];
  /** the chapter is itself a PDF, which learners can download already */
  ownPdf: boolean;
  onAdd: (files: File[]) => void;
  onChange: (files: FileDraft[]) => void;
  onRetry: (key: string) => void;
}) {
  const { tt } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [refused, setRefused] = useState<string[]>([]);
  const room = MAX_CHAPTER_FILES - files.length;

  function add(list: FileList | null) {
    const bad: string[] = [];
    const good: File[] = [];
    for (const f of Array.from(list ?? [])) {
      const problem = checkFile(f, "file");
      if (problem) bad.push(`${f.name}: ${tt(problem.en, problem.th)}`);
      else if (good.length >= room) {
        bad.push(`${f.name}: ${tt(`a chapter holds up to ${MAX_CHAPTER_FILES} files.`, `1 บทแนบได้ไม่เกิน ${MAX_CHAPTER_FILES} ไฟล์`)}`);
      } else good.push(f);
    }
    setRefused(bad);
    if (good.length) onAdd(good);
  }

  const rename = (key: string, name: string) => onChange(files.map((x) => (x.key === key ? { ...x, name } : x)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...files];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    onChange(next);
  };

  return (
    <div className="sm:col-span-2">
      <p className="text-sm font-medium text-ink">{tt("Files learners can download", "ไฟล์ให้ผู้เรียนดาวน์โหลด")}</p>
      <p className="mb-1.5 mt-0.5 text-xs text-muted">
        {ownPdf
          ? tt("The PDF of this chapter can be downloaded already. Add anything else here.", "ผู้เรียนดาวน์โหลด PDF ของบทนี้ได้อยู่แล้ว เพิ่มไฟล์อื่นได้ที่นี่")
          : tt("Handouts, slides, templates. They stand under the lesson.", "เอกสารประกอบ สไลด์ เทมเพลต จะอยู่ใต้บทเรียน")}{" "}
        {tt("PDF slides also go into the learner's whiteboard, chapter after chapter. Slides are added as PDF, not PowerPoint.", "สไลด์ที่เป็น PDF จะเข้าไปต่อกันในกระดานของผู้เรียนให้เอง สไลด์รับเฉพาะ PDF ไม่รับ PowerPoint")}
      </p>
      <input
        ref={input}
        type="file"
        multiple
        data-chapter-files
        accept={Object.keys(FILE_TYPES)
          .map((e) => `.${e}`)
          .join(",")}
        className="hidden"
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        }}
        className={cn("rounded-lg border border-dashed border-line bg-white transition-colors", over && "border-brand bg-brand-tint/50")}
      >
        {files.length ? (
          <ul className="divide-y divide-line/60">
            {files.map((f, i) => {
              const [base, ext] = split(f.name);
              return (
                <li key={f.key} className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <FileTile name={f.name} small />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-baseline gap-0.5">
                        <input
                          value={base}
                          maxLength={180}
                          aria-label={tt(`Name of file ${i + 1}`, `ชื่อไฟล์ที่ ${i + 1}`)}
                          onChange={(e) => rename(f.key, e.target.value + ext)}
                          onBlur={(e) => {
                            if (!e.target.value.trim()) rename(f.key, `file-${i + 1}${ext}`);
                          }}
                          className="-ml-1.5 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-medium text-ink outline-none transition-colors hover:border-line focus:border-brand focus:bg-white max-sm:text-base"
                        />
                        <span className="shrink-0 text-xs text-muted">{ext}</span>
                      </div>
                      <p className={cn("text-xs", f.error ? "text-accent" : "text-muted")}>
                        {f.error
                          ? tt(f.error.en, f.error.th)
                          : f.progress !== null
                            ? tt(`Uploading ${f.progress}%`, `กำลังอัปโหลด ${f.progress}%`)
                            : formatBytes(f.bytes)}
                      </p>
                    </div>
                    {f.error ? (
                      <Button size="sm" variant="outline" onClick={() => onRetry(f.key)}>
                        <RefreshCw size={14} /> {tt("Try again", "ลองอีกครั้ง")}
                      </Button>
                    ) : null}
                    {files.length > 1 ? (
                      <span className="flex max-sm:hidden">
                        <button type="button" className={small} disabled={i === 0} aria-label={tt(`Move ${f.name} up`, `เลื่อน ${f.name} ขึ้น`)} onClick={() => move(i, -1)}>
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          className={small}
                          disabled={i === files.length - 1}
                          aria-label={tt(`Move ${f.name} down`, `เลื่อน ${f.name} ลง`)}
                          onClick={() => move(i, 1)}
                        >
                          <ArrowDown size={14} />
                        </button>
                      </span>
                    ) : null}
                    <button
                      type="button"
                      className={cn(small, "hover:bg-accent/10 hover:text-accent")}
                      aria-label={tt(`Remove ${f.name}`, `นำ ${f.name} ออก`)}
                      onClick={() => onChange(files.filter((x) => x.key !== f.key))}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  {f.progress !== null ? (
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line/60">
                      <div className="h-full origin-left bg-brand transition-transform duration-300" style={{ transform: `scaleX(${f.progress / 100})` }} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        <div className={cn("flex flex-wrap items-center gap-3 px-3 py-2.5", files.length > 0 && "border-t border-dashed border-line")}>
          <span className="min-w-0 flex-1 basis-56 text-xs text-muted">
            {room > 0
              ? tt(
                  `Drop several at once: PDF, Word, Excel, pictures or ZIP, up to ${MEDIA_LIMITS.file.maxMB} MB each.`,
                  `ลากมาวางได้หลายไฟล์พร้อมกัน: PDF, Word, Excel, รูปภาพ หรือ ZIP ไฟล์ละไม่เกิน ${MEDIA_LIMITS.file.maxMB} MB`,
                )
              : tt(`That is all ${MAX_CHAPTER_FILES} a chapter can hold.`, `ครบ ${MAX_CHAPTER_FILES} ไฟล์ต่อบทแล้ว`)}
          </span>
          {room > 0 ? (
            <Button size="sm" variant="outline" onClick={() => input.current?.click()}>
              <UploadCloud size={14} /> {files.length ? tt("Add more files", "เพิ่มไฟล์") : tt("Choose files", "เลือกไฟล์")}
            </Button>
          ) : null}
        </div>
      </div>
      {refused.length ? (
        <ul role="alert" className="mt-1.5 space-y-0.5 text-xs text-accent">
          {refused.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const PART_TYPES = [...MEDIA_LIMITS.video.types, ...MEDIA_LIMITS.pdf.types];

/**
 * More clips or PDFs inside one chapter (owner, 2026-12-18): the chapter's own
 * file is part 1 and these follow it, played or read one after another in the
 * lesson. They are `ChapterFile`s marked `inLesson`.
 */
export function ChapterParts({
  parts,
  first,
  room,
  onAdd,
  onChange,
  onRetry,
}: {
  parts: FileDraft[];
  /** the chapter's own video or PDF, part 1; null until there is one */
  first: { name: string; kind: "VIDEO" | "PDF" } | null;
  /** how many more files the chapter can hold */
  room: number;
  onAdd: (files: File[]) => void;
  onChange: (parts: FileDraft[]) => void;
  onRetry: (key: string) => void;
}) {
  const { tt } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [refused, setRefused] = useState<string[]>([]);

  function add(list: FileList | null) {
    const bad: string[] = [];
    const good: File[] = [];
    for (const f of Array.from(list ?? [])) {
      const kind = f.type.startsWith("video/") ? "video" : "pdf";
      const problem = (PART_TYPES as readonly string[]).includes(f.type) ? checkFile(f, kind) : { en: "only a video or a PDF can be a part of the lesson.", th: "ส่วนของบทเรียนต้องเป็นวิดีโอหรือ PDF" };
      if (problem) bad.push(`${f.name}: ${tt(problem.en, problem.th)}`);
      else if (good.length >= room) bad.push(`${f.name}: ${tt(`a chapter holds up to ${MAX_CHAPTER_FILES} files.`, `1 บทมีไฟล์ได้ไม่เกิน ${MAX_CHAPTER_FILES} ไฟล์`)}`);
      else good.push(f);
    }
    setRefused(bad);
    if (good.length) onAdd(good);
  }
  const move = (i: number, by: -1 | 1) => {
    const next = [...parts];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    onChange(next);
  };
  const kindOf = (name: string) => (/\.pdf$/i.test(name) ? "PDF" : tt("Video", "วิดีโอ"));

  return (
    <div className="sm:col-span-2">
      <p className="text-sm font-medium text-ink">{tt("Parts of this lesson", "ส่วนต่างๆ ของบทนี้")}</p>
      <p className="mb-1.5 mt-0.5 text-xs text-muted">
        {tt(
          "A chapter can hold several clips or PDFs. Learners go through them in this order, and the chapter is done after the last one.",
          "1 บทมีได้หลายคลิปหรือหลาย PDF ผู้เรียนจะดูตามลำดับนี้ และบทจะจบเมื่อดูส่วนสุดท้ายจบ",
        )}
      </p>
      <input
        ref={input}
        type="file"
        multiple
        accept={PART_TYPES.join(",")}
        className="hidden"
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      <div
        onDragOver={(e) => {
          if (!first) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          if (!first) return;
          e.preventDefault();
          e.stopPropagation();
          setOver(false);
          add(e.dataTransfer.files);
        }}
        className={cn("rounded-lg border border-line bg-white transition-colors", over && "border-brand bg-brand-tint/50")}
      >
        <ol className="divide-y divide-line/60">
          <li className="flex items-center gap-2.5 px-3 py-2">
            <b className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[11px] text-white">1</b>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink">
                {first ? first.name : tt("The chapter's own video or PDF, above", "วิดีโอหรือ PDF หลักของบทนี้ (ด้านบน)")}
              </span>
              <span className="block text-xs text-muted">
                {first ? (first.kind === "PDF" ? "PDF" : tt("Video", "วิดีโอ")) + tt(" · the chapter's own file", " · ไฟล์หลักของบท") : tt("Upload it first, then add more parts here.", "อัปโหลดไฟล์หลักก่อน แล้วค่อยเพิ่มส่วนต่อที่นี่")}
              </span>
            </span>
          </li>
          {parts.map((f, i) => (
            <li key={f.key} className="px-3 py-2">
              <div className="flex items-center gap-2.5">
                <b className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-[11px] text-white">{i + 2}</b>
                <span className="min-w-0 flex-1">
                  <input
                    value={f.name}
                    maxLength={180}
                    aria-label={tt(`Name of part ${i + 2}`, `ชื่อส่วนที่ ${i + 2}`)}
                    onChange={(e) => onChange(parts.map((x) => (x.key === f.key ? { ...x, name: e.target.value } : x)))}
                    onBlur={(e) => {
                      if (!e.target.value.trim()) onChange(parts.map((x) => (x.key === f.key ? { ...x, name: `part-${i + 2}` } : x)));
                    }}
                    className="-ml-1.5 w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-medium text-ink outline-none hover:border-line focus:border-brand focus:bg-white max-sm:text-base"
                  />
                  <span className={cn("block text-xs", f.error ? "text-accent" : "text-muted")}>
                    {f.error
                      ? tt(f.error.en, f.error.th)
                      : f.progress !== null
                        ? tt(`Uploading ${f.progress}%`, `กำลังอัปโหลด ${f.progress}%`)
                        : `${kindOf(f.name)} · ${formatBytes(f.bytes)}`}
                  </span>
                </span>
                {f.error ? (
                  <Button size="sm" variant="outline" onClick={() => onRetry(f.key)}>
                    <RefreshCw size={14} /> {tt("Try again", "ลองอีกครั้ง")}
                  </Button>
                ) : null}
                {parts.length > 1 ? (
                  <span className="flex max-sm:hidden">
                    <button type="button" className={small} disabled={i === 0} aria-label={tt(`Move part ${i + 2} up`, `เลื่อนส่วนที่ ${i + 2} ขึ้น`)} onClick={() => move(i, -1)}>
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" className={small} disabled={i === parts.length - 1} aria-label={tt(`Move part ${i + 2} down`, `เลื่อนส่วนที่ ${i + 2} ลง`)} onClick={() => move(i, 1)}>
                      <ArrowDown size={14} />
                    </button>
                  </span>
                ) : null}
                <button
                  type="button"
                  className={cn(small, "hover:bg-accent/10 hover:text-accent")}
                  aria-label={tt(`Remove part ${i + 2}`, `นำส่วนที่ ${i + 2} ออก`)}
                  onClick={() => onChange(parts.filter((x) => x.key !== f.key))}
                >
                  <X size={15} />
                </button>
              </div>
              {f.progress !== null ? (
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line/60">
                  <div className="h-full origin-left bg-brand transition-transform duration-300" style={{ transform: `scaleX(${f.progress / 100})` }} />
                </div>
              ) : null}
            </li>
          ))}
        </ol>
        {first ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-dashed border-line px-3 py-2.5">
            <span className="min-w-0 flex-1 basis-56 text-xs text-muted">
              {tt(
                `Drop clips or PDFs here: video up to ${MEDIA_LIMITS.video.maxMB} MB, PDF up to ${MEDIA_LIMITS.pdf.maxMB} MB.`,
                `ลากคลิปหรือ PDF มาวางได้ วิดีโอไม่เกิน ${MEDIA_LIMITS.video.maxMB} MB, PDF ไม่เกิน ${MEDIA_LIMITS.pdf.maxMB} MB`,
              )}
            </span>
            {room > 0 ? (
              <Button size="sm" variant="outline" onClick={() => input.current?.click()}>
                <UploadCloud size={14} /> {tt("Add a part", "เพิ่มส่วนต่อ")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {refused.length ? (
        <ul role="alert" className="mt-1.5 space-y-0.5 text-xs text-accent">
          {refused.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
