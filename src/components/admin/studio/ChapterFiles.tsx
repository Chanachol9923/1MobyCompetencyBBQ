"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, RefreshCw, UploadCloud, X } from "lucide-react";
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

  const [shown, setShown] = useState(files.length > 0);
  if (!shown && !files.length)
    return (
      <div className="sm:col-span-2">
        <button
          type="button"
          onClick={() => setShown(true)}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-brand hover:bg-brand-tint max-lg:min-h-11"
        >
          <Plus size={15} /> {tt("Add files to download (handouts, slides)", "เพิ่มไฟล์ให้ดาวน์โหลด (เอกสาร สไลด์)")}
        </button>
      </div>
    );

  return (
    <div className="sm:col-span-2">
      <p className="text-sm font-medium text-ink">
        {tt("Files to download", "ไฟล์ให้ดาวน์โหลด")} <span className="font-normal text-muted">{tt("· optional", "· ไม่บังคับ")}</span>
      </p>
      <p className="mb-1.5 mt-0.5 text-xs text-muted">
        {ownPdf ? tt("The chapter's PDF is downloadable already. ", "PDF ของบทดาวน์โหลดได้อยู่แล้ว ") : ""}
        {tt("PDF slides also open in the learner's whiteboard.", "สไลด์ PDF จะเปิดในกระดานของผู้เรียนด้วย")}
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
 * More clips or PDFs inside one chapter (owner, 2026-12-18), shown right under
 * the chapter's own file, which is part 1: a plain numbered list and one
 * button to add another. They are `ChapterFile`s marked `inLesson`.
 */
export function ChapterParts({
  parts,
  room,
  onAdd,
  onChange,
  onRetry,
}: {
  parts: FileDraft[];
  /** how many more files the chapter can hold */
  room: number;
  onAdd: (files: File[]) => void;
  onChange: (parts: FileDraft[]) => void;
  onRetry: (key: string) => void;
}) {
  const { tt } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [refused, setRefused] = useState<string[]>([]);

  function add(list: FileList | null) {
    const bad: string[] = [];
    const good: File[] = [];
    for (const f of Array.from(list ?? [])) {
      const kind = f.type.startsWith("video/") ? "video" : "pdf";
      const problem = (PART_TYPES as readonly string[]).includes(f.type) ? checkFile(f, kind) : { en: "only a video or a PDF can be added here.", th: "เพิ่มได้เฉพาะวิดีโอหรือ PDF" };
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

  return (
    <div className="mt-2">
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
      {parts.length ? (
        <ol className="mb-2 divide-y divide-line/60 rounded-lg border border-line bg-white">
          {parts.map((f, i) => (
            <li key={f.key} className="px-3 py-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-[11px] font-bold text-ink">{i + 2}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{f.name}</span>
                  <span className={cn("block text-[11px]", f.error ? "text-accent" : "text-muted")}>
                    {f.error
                      ? tt(f.error.en, f.error.th)
                      : f.progress !== null
                        ? tt(`Uploading ${f.progress}%`, `กำลังอัปโหลด ${f.progress}%`)
                        : formatBytes(f.bytes)}
                  </span>
                </span>
                {f.error ? (
                  <Button size="sm" variant="outline" onClick={() => onRetry(f.key)}>
                    <RefreshCw size={14} /> {tt("Try again", "ลองอีกครั้ง")}
                  </Button>
                ) : null}
                {parts.length > 1 ? (
                  <span className="flex max-sm:hidden">
                    <button type="button" className={small} disabled={i === 0} aria-label={tt(`Move ${f.name} up`, `เลื่อน ${f.name} ขึ้น`)} onClick={() => move(i, -1)}>
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" className={small} disabled={i === parts.length - 1} aria-label={tt(`Move ${f.name} down`, `เลื่อน ${f.name} ลง`)} onClick={() => move(i, 1)}>
                      <ArrowDown size={14} />
                    </button>
                  </span>
                ) : null}
                <button
                  type="button"
                  className={cn(small, "hover:bg-accent/10 hover:text-accent")}
                  aria-label={tt(`Remove ${f.name}`, `นำ ${f.name} ออก`)}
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
      ) : null}
      {room > 0 ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-brand hover:bg-brand-tint max-lg:min-h-11"
        >
          <Plus size={14} /> {tt("Add another video or PDF to this chapter", "เพิ่มวิดีโอหรือ PDF อีกไฟล์ในบทนี้")}
        </button>
      ) : null}
      {parts.length ? (
        <p className="px-2 text-[11px] text-muted">{tt("Learners go through them in this order; the chapter is done after the last one.", "ผู้เรียนจะดูเรียงตามลำดับนี้ และบทจะจบเมื่อดูไฟล์สุดท้ายจบ")}</p>
      ) : null}
      {refused.length ? (
        <ul role="alert" className="mt-1 space-y-0.5 px-2 text-xs text-accent">
          {refused.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
