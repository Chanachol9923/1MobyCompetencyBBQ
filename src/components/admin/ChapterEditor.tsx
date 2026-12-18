"use client";

import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type HTMLAttributes, type MutableRefObject, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileText,
  GripVertical,
  Paperclip,
  Plus,
  RefreshCw,
  Trash2,
  UploadCloud,
  Video,
  X,
} from "lucide-react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { IconAction } from "@/components/admin/shared";
import { checkFile, readVideo, uploadMedia, type PickedFile } from "@/components/admin/media-upload";
import { countPdfPages } from "@/components/learning/PdfReader";
import { MAX_CHAPTER_FILES, MEDIA_LIMITS } from "@/components/learning/model";
import { ChapterFiles, ChapterParts, type FileDraft } from "@/components/admin/studio/ChapterFiles";
import { useSortable } from "@/components/admin/studio/useSortable";
import { useUi } from "@/lib/ui-state";
import { formatBytes } from "@/components/learning/media-types";
import type { AdminChapterRow, Bilingual, ChapterKindValue } from "@/components/admin/content-types";
import { discardUpload } from "@/server/learning-media";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AiWork, TranscriptBadge, useReadingStates, useTranscriptStates } from "@/components/admin/TranscriptControls";
import { twin } from "@/components/ui/TranslateOffer";

/* ------------------------------------------------------------------ model */

export type ChapterDraft = {
  /** the real chapter id when it already exists — keeping it keeps its progress */
  id: string;
  /** stable key for React while a brand new chapter has no id yet */
  uid: string;
  kind: ChapterKindValue;
  titleEn: string;
  titleTh: string;
  summaryEn: string;
  summaryTh: string;
  bodyEn: string;
  bodyTh: string;
  minutes: string;
  pages: string;
  /** the uploaded video or PDF; none means the built-in preview */
  media: PickedFile | null;
  /** a file on its way up */
  upload: { progress: number; name: string } | null;
  uploadError: Bilingual | null;
  /** files a learner can take away; one without an address is still on its way up */
  files: FileDraft[];
};

let uidCounter = 0;
const nextUid = () => `new-${++uidCounter}`;

export const newChapter = (kind: ChapterKindValue = "VIDEO"): ChapterDraft => ({
  id: "",
  uid: nextUid(),
  kind,
  titleEn: "",
  titleTh: "",
  summaryEn: "",
  summaryTh: "",
  bodyEn: "",
  bodyTh: "",
  minutes: "10",
  pages: "",
  media: null,
  upload: null,
  uploadError: null,
  files: [],
});

export const chapterFromRow = (ch: AdminChapterRow): ChapterDraft => ({
  id: ch.id,
  uid: ch.id,
  kind: ch.kind,
  titleEn: ch.titleEn,
  titleTh: ch.titleTh ?? "",
  summaryEn: ch.summaryEn ?? "",
  summaryTh: ch.summaryTh ?? "",
  bodyEn: ch.bodyEn ?? "",
  bodyTh: ch.bodyTh ?? "",
  minutes: String(ch.minutes),
  pages: ch.pages === null ? "" : String(ch.pages),
  media: ch.mediaUrl
    ? {
        url: ch.mediaUrl,
        bytes: ch.mediaBytes ?? 0,
        name: decodeURIComponent(ch.mediaUrl.split("/").pop() ?? "file"),
      }
    : null,
  upload: null,
  uploadError: null,
  files: ch.files.map((f) => ({ ...f, key: f.url, progress: null, error: null })),
});

/** What `saveCourse` takes for one chapter. */
export const chapterPayload = (ch: ChapterDraft) => ({
  id: ch.id,
  kind: ch.kind,
  titleEn: ch.titleEn,
  titleTh: ch.titleTh,
  summaryEn: ch.summaryEn,
  summaryTh: ch.summaryTh,
  bodyEn: ch.bodyEn,
  bodyTh: ch.bodyTh,
  minutes: ch.minutes,
  pages: ch.pages || undefined,
  mediaUrl: ch.media?.url ?? "",
  mediaBytes: ch.media?.bytes ?? 0,
  files: ch.files.filter((f) => f.url).map(({ name, url, bytes, inLesson }) => ({ name, url, bytes, inLesson: Boolean(inLesson) })),
});

/** Files of this chapter that are still on their way up. */
export const filesOnTheWay = (ch: ChapterDraft) => ch.files.filter((f) => f.progress !== null).length;

/** A chapter with nothing in it at all — safe to drop on save. */
export const isBlankChapter = (ch: ChapterDraft) =>
  !ch.titleEn.trim() &&
  !ch.titleTh.trim() &&
  !ch.summaryEn.trim() &&
  !ch.bodyEn.trim() &&
  !ch.media &&
  !ch.upload &&
  !ch.files.length;

/** "03_code-review basics.mp4" → "Code review basics" */
export function titleFromFile(name: string) {
  const base = name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/^\s*\d+[\s.)]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return base ? base[0]!.toUpperCase() + base.slice(1) : name;
}

const kindOfFile = (f: File): ChapterKindValue | null =>
  f.type === "application/pdf" ? "PDF" : f.type.startsWith("video/") ? "VIDEO" : null;

const KIND_ICON: Record<ChapterKindValue, typeof Video> = {
  VIDEO: Video,
  PDF: FileText,
};

/* ---------------------------------------------------------------- uploads */

/**
 * Runs chapter uploads outside any one component, so a file keeps uploading
 * while the administrator flips back to step 1, and three at a time so a
 * dozen dropped videos do not all fight for the connection.
 *
 * `session` changes whenever the editor opens or closes; an upload that
 * finishes for a session that is gone deletes its own file again.
 */
export function useChapterUploader({
  session,
  getChapters,
  update,
  remember,
  forget,
}: {
  session: MutableRefObject<number>;
  getChapters: () => ChapterDraft[];
  update: (fn: (chapters: ChapterDraft[]) => ChapterDraft[]) => void;
  remember: (url: string) => void;
  forget: (url: string | undefined) => void;
}) {
  const queue = useRef<(() => Promise<void>)[]>([]);
  const running = useRef(0);
  const files = useRef(new Map<string, File>());

  const patch = (uid: string, p: Partial<ChapterDraft>) =>
    update((chs) => chs.map((c) => (c.uid === uid ? { ...c, ...p } : c)));

  const pump = () => {
    while (running.current < 3 && queue.current.length) {
      const job = queue.current.shift()!;
      running.current++;
      void job().finally(() => {
        running.current--;
        pump();
      });
    }
  };

  function start(uid: string, file: File) {
    const kind = kindOfFile(file);
    if (!kind) return;
    const s = session.current;
    files.current.set(uid, file);
    patch(uid, { upload: { progress: 0, name: file.name }, uploadError: null });

    queue.current.push(async () => {
      if (session.current !== s) return;
      // the length or page count, read locally before anything is sent
      try {
        if (kind === "VIDEO") {
          const meta = await readVideo(file);
          patch(uid, { minutes: String(Math.max(1, Math.round(meta.durationSec / 60))) });
        } else {
          patch(uid, { pages: String(await countPdfPages(file)) });
        }
      } catch {
        /* the numbers stay editable; the upload can still go ahead */
      }
      try {
        const url = await uploadMedia(file, kind === "VIDEO" ? "video" : "pdf", "chapters", (progress) => {
          if (session.current === s) patch(uid, { upload: { progress, name: file.name } });
        });
        const chapter = session.current === s ? getChapters().find((c) => c.uid === uid) : undefined;
        if (!chapter) {
          // the editor closed or the chapter was removed while this was uploading
          void discardUpload({ url }).catch(() => {});
          return;
        }
        remember(url);
        forget(chapter.media?.url);
        files.current.delete(uid);
        patch(uid, { media: { url, bytes: file.size, name: file.name }, upload: null });
      } catch (err) {
        if (session.current !== s) return;
        const msg = err instanceof Error ? err.message : "";
        patch(uid, {
          upload: null,
          uploadError: /403|permission|authori/i.test(msg)
            ? { en: "You don't have permission to upload.", th: "คุณไม่มีสิทธิ์อัปโหลดไฟล์" }
            : { en: "Upload failed — check the connection and try again.", th: "อัปโหลดไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง" },
        });
      }
    });
    pump();
  }

  const patchFile = (key: string, p: Partial<FileDraft>) =>
    update((chs) =>
      chs.map((c) =>
        c.files.some((f) => f.key === key) ? { ...c, files: c.files.map((f) => (f.key === key ? { ...f, ...p } : f)) } : c,
      ),
    );

  /** One file to take away, sent in the same line as the rest. */
  function send(key: string) {
    const file = files.current.get(key);
    if (!file) return;
    const s = session.current;
    patchFile(key, { progress: 0, error: null });
    queue.current.push(async () => {
      const wanted = () => session.current === s && getChapters().some((c) => c.files.some((f) => f.key === key));
      if (!wanted()) return;
      try {
        // a part of the lesson goes up as what it is, a video or a PDF; anything else as a file
        const part = getChapters().some((c) => c.files.some((f) => f.key === key && f.inLesson));
        const kind = part ? (file.type.startsWith("video/") ? "video" : "pdf") : "file";
        const url = await uploadMedia(file, kind, part ? "chapters" : "files", (progress) => {
          if (session.current === s) patchFile(key, { progress });
        });
        if (!wanted()) {
          void discardUpload({ url }).catch(() => {});
          return;
        }
        remember(url);
        files.current.delete(key);
        patchFile(key, { url, progress: null });
      } catch (err) {
        if (session.current !== s) return;
        patchFile(key, {
          progress: null,
          error: /403|permission|authori/i.test(err instanceof Error ? err.message : "")
            ? { en: "You don't have permission to upload.", th: "คุณไม่มีสิทธิ์อัปโหลดไฟล์" }
            : { en: "Not uploaded. Check the connection.", th: "อัปโหลดไม่สำเร็จ ตรวจสอบการเชื่อมต่อ" },
        });
      }
    });
    pump();
  }

  return {
    start,
    /** rows for files just chosen; the caller puts them in the chapter, a step that can be undone */
    attach: (list: File[], inLesson = false): FileDraft[] => {
      const added = list.map((f) => ({ key: nextUid(), name: f.name, url: "", bytes: f.size, progress: 0, error: null, inLesson }));
      added.forEach((a, i) => files.current.set(a.key, list[i]!));
      // once they are there to be told how it goes
      window.setTimeout(() => added.forEach((a) => send(a.key)), 50);
      return added;
    },
    resend: send,
    retry: (uid: string) => {
      const file = files.current.get(uid);
      if (file) start(uid, file);
    },
    canRetry: (uid: string) => files.current.has(uid),
  };
}

export type ChapterUploader = ReturnType<typeof useChapterUploader>;

/* ----------------------------------------------------------------- editor */

const ROW_GAP = 8;

/**
 * The chapters of a course. Uploading is the main way in: drop a batch of
 * videos and PDFs and each becomes a chapter, named after its file, with its
 * length or page count already filled in. Rows are put in order by their
 * handles and open for the details. There is no other way to add one (owner,
 * 2026-12-17); a document written as text before that is still edited here.
 */
export function ChapterEditor({
  chapters,
  update,
  uploader,
  takeIncoming,
}: {
  chapters: ChapterDraft[];
  update: (fn: (chapters: ChapterDraft[]) => ChapterDraft[]) => void;
  uploader: ChapterUploader;
  /** hands over files dropped before the editor opened; empty the second time */
  takeIncoming?: () => File[];
}) {
  const { tt } = useT();
  const { notify } = useUi();
  const bulkInput = useRef<HTMLInputElement>(null);
  const oneInput = useRef<HTMLInputElement>(null);
  const target = useRef<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [over, setOver] = useState(false);
  const [rejected, setRejected] = useState<string[]>([]);

  const patch = (uid: string, p: Partial<ChapterDraft>) =>
    update((chs) => chs.map((c) => (c.uid === uid ? { ...c, ...p } : c)));
  const toggle = (uid: string, force?: boolean) =>
    setOpen((s) => {
      const next = new Set(s);
      if (force ?? !next.has(uid)) next.add(uid);
      else next.delete(uid);
      return next;
    });

  function addFiles(list: FileList | File[] | null | undefined) {
    if (!list?.length) return;
    const bad: string[] = [];
    const good: File[] = [];
    for (const f of Array.from(list)) {
      const kind = kindOfFile(f);
      const problem = kind ? checkFile(f, kind === "VIDEO" ? "video" : "pdf") : null;
      if (!kind || problem) {
        bad.push(problem ? `${f.name} — ${tt(problem.en, problem.th)}` : `${f.name} — ${tt("not a video or PDF", "ไม่ใช่วิดีโอหรือ PDF")}`);
      } else good.push(f);
    }
    setRejected(bad);
    if (!good.length) return;
    // "01 intro", "02 basics", "10 wrap-up" stay in that order
    good.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const added = good.map((f) => {
      const title = titleFromFile(f.name).slice(0, 160);
      // a Thai name is the Thai title too; the English one can be written from it
      return { ...newChapter(kindOfFile(f)!), titleEn: title, titleTh: /[\u0E00-\u0E7F]/.test(title) ? title : "" };
    });
    update((chs) => [...chs.filter((c) => !isBlankChapter(c)), ...added]);
    added.forEach((ch, i) => uploader.start(ch.uid, good[i]!));
  }

  // after the first paint, so React's double run in development finds none left
  useEffect(() => {
    const files = takeIncoming?.();
    if (files?.length) addFiles(files);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { itemRef, handle, style, dragging } = useSortable(chapters.length, ROW_GAP, (from, to) =>
    update((chs) => {
      const next = [...chs];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    }),
  );

  function remove(ch: ChapterDraft) {
    update((chs) => chs.filter((c) => c.uid !== ch.uid));
    if (ch.id)
      notify(
        tt("Chapter removed. Saving also removes what learners have done in it. Ctrl+Z brings it back.", "ลบบทแล้ว เมื่อบันทึก ความคืบหน้าของผู้เรียนในบทนี้จะหายไปด้วย กด Ctrl+Z เพื่อเอากลับมา"),
      );
  }

  // subtitles for the videos that are already saved with this course
  const videoUrls = chapters.filter((c) => c.kind === "VIDEO" && c.media).map((c) => c.media!.url);
  const { states: subtitles, refresh: refreshSubtitles } = useTranscriptStates(videoUrls);
  const { states: readings } = useReadingStates(chapters.filter((c) => c.kind === "PDF" && c.media).map((c) => c.media!.url));

  const totalMinutes = chapters.reduce((a, c) => a + (Number(c.minutes) || 0), 0);
  const needFile = chapters.filter((c) => c.kind === "VIDEO" || !(c.bodyEn.trim() || c.bodyTh.trim()));
  const withFile = needFile.filter((c) => c.media).length;
  const uploading = chapters.reduce((n, c) => n + (c.upload ? 1 : 0) + filesOnTheWay(c), 0);

  const carries = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  return (
    // files may be let go anywhere in the list; the box for files to take away keeps its own
    <div
      className="space-y-4"
      onDragOver={(e) => {
        if (!carries(e)) return;
        if (e.defaultPrevented) return setOver(false);
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        setOver(false);
        if (e.defaultPrevented || !carries(e)) return;
        e.preventDefault();
        addFiles(e.dataTransfer.files);
      }}
    >
      <input
        ref={bulkInput}
        type="file"
        multiple
        accept={[...MEDIA_LIMITS.video.types, ...MEDIA_LIMITS.pdf.types].join(",")}
        className="hidden"
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={oneInput}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          const uid = target.current;
          const ch = chapters.find((c) => c.uid === uid);
          if (!f || !ch) return;
          const problem = checkFile(f, ch.kind === "VIDEO" ? "video" : "pdf");
          if (problem) return patch(ch.uid, { uploadError: problem });
          uploader.start(ch.uid, f);
        }}
      />

      <AiWork transcripts={subtitles} readings={readings} />

      {chapters.length ? (
        <p className="text-xs text-muted">
          {tt(`${chapters.length} chapters`, `${chapters.length} บท`)} · {totalMinutes} {tt("min", "นาที")}
          {needFile.length ? (
            <>
              {" · "}
              {tt(`${withFile} of ${needFile.length} files uploaded`, `อัปโหลดไฟล์แล้ว ${withFile} จาก ${needFile.length}`)}
            </>
          ) : null}
          {uploading ? (
            <span className="ml-1 font-medium text-brand">
              · {tt(`${uploading} uploading…`, `กำลังอัปโหลด ${uploading} ไฟล์…`)}
            </span>
          ) : null}
        </p>
      ) : null}

      <ol className="flex flex-col empty:hidden" style={{ gap: ROW_GAP }}>
        {chapters.map((ch, i) => (
          <ChapterRow
            key={ch.uid}
            ch={ch}
            index={i}
            of={chapters.length}
            rowRef={itemRef(i)}
            style={style(i)}
            lifted={dragging === i}
            grip={handle(i)}
            open={open.has(ch.uid)}
            onToggle={() => toggle(ch.uid)}
            onPatch={(p) => patch(ch.uid, p)}
            onRemove={() => remove(ch)}
            onPickFile={() => {
              target.current = ch.uid;
              if (oneInput.current) {
                oneInput.current.accept = (ch.kind === "VIDEO" ? MEDIA_LIMITS.video.types : MEDIA_LIMITS.pdf.types).join(",");
                oneInput.current.click();
              }
            }}
            onRemoveFile={() => {
              patch(ch.uid, { media: null });
            }}
            onRetry={uploader.canRetry(ch.uid) ? () => uploader.retry(ch.uid) : undefined}
            onAttach={(list, part) => patch(ch.uid, { files: [...ch.files, ...uploader.attach(list, part)] })}
            onResend={uploader.resend}
            subtitles={
              ch.kind === "VIDEO" && ch.media ? (
                <TranscriptBadge url={ch.media.url} state={subtitles[ch.media.url]} onChanged={() => void refreshSubtitles()} />
              ) : null
            }
          />
        ))}
      </ol>

      {rejected.length ? (
        <div role="alert" className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-ink">
          <p className="font-medium">{tt("These files were skipped:", "ไฟล์เหล่านี้ไม่ถูกเพิ่ม:")}</p>
          <ul className="mt-1 list-disc pl-4">
            {rejected.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* the one way in: whatever is dropped is told apart and joins the end of the list */}
      <button
        type="button"
        onClick={() => bulkInput.current?.click()}
        className={cn(
          "group flex w-full items-center justify-center gap-4 rounded-xl border-2 border-dashed px-5 text-left outline-none transition-colors duration-200 focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-brand/25",
          chapters.length ? "min-h-28 py-5" : "min-h-56 flex-col py-10 text-center",
          over ? "border-brand bg-brand-tint" : "border-line-2 bg-surface/50 hover:border-brand hover:bg-brand-tint/50",
        )}
      >
        <span className={cn("grid size-12 shrink-0 place-items-center rounded-full bg-brand text-white transition-transform duration-200", over ? "scale-110" : "group-hover:scale-105")}>
          <Plus size={24} />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-bold text-ink">
            {over ? tt("Let go to add them", "ปล่อยเพื่อเพิ่มเป็นบทเรียน") : tt("Add videos or PDFs", "เพิ่มวิดีโอหรือ PDF")}
          </span>
          <span className="mt-0.5 block text-sm leading-relaxed text-muted">
            {tt("Drop files here or press to choose. Each one becomes the next chapter.", "ลากไฟล์มาวาง หรือกดเพื่อเลือก ไฟล์ละ 1 บท ต่อท้ายให้ตามลำดับ")}
          </span>
          <span className="mt-0.5 block text-xs text-muted">
            {tt(`Video up to ${MEDIA_LIMITS.video.maxMB} MB, PDF up to ${MEDIA_LIMITS.pdf.maxMB} MB`, `วิดีโอไม่เกิน ${MEDIA_LIMITS.video.maxMB} MB, PDF ไม่เกิน ${MEDIA_LIMITS.pdf.maxMB} MB`)}
          </span>
        </span>
      </button>
    </div>
  );
}

/* -------------------------------------------------------------- one row */

function ChapterRow({
  ch,
  index,
  of,
  rowRef,
  style,
  lifted,
  grip,
  open,
  onToggle,
  onPatch,
  onRemove,
  onPickFile,
  onRemoveFile,
  onRetry,
  onAttach,
  onResend,
  subtitles,
}: {
  subtitles?: ReactNode;
  ch: ChapterDraft;
  index: number;
  of: number;
  rowRef: (el: HTMLElement | null) => void;
  style?: CSSProperties;
  /** it is being carried to another place */
  lifted: boolean;
  grip: HTMLAttributes<HTMLButtonElement>;
  open: boolean;
  onToggle: () => void;
  onPatch: (p: Partial<ChapterDraft>) => void;
  onRemove: () => void;
  onPickFile: () => void;
  onRemoveFile: () => void;
  onRetry?: () => void;
  onAttach: (files: File[], part?: boolean) => void;
  onResend: (key: string) => void;
}) {
  const { tt, lang } = useT();
  const Icon = KIND_ICON[ch.kind];
  const n = index + 1;
  const title = (lang === "th" ? ch.titleTh || ch.titleEn : ch.titleEn) || "";
  const written = Boolean(ch.bodyEn.trim() || ch.bodyTh.trim());
  const missingTitle = !ch.titleEn.trim() && !isBlankChapter(ch);
  const parts = ch.media ? ch.files.filter((f) => f.inLesson).length : 0;
  const downloads = ch.files.filter((f) => !f.inLesson).length;

  const kindLabel =
    ch.kind === "VIDEO"
      ? tt(`Video · ${ch.minutes || 0} min`, `วิดีโอ · ${ch.minutes || 0} นาที`)
      : ch.media || ch.upload
        ? tt(`PDF · ${ch.pages || "?"} pages`, `PDF · ${ch.pages || "?"} หน้า`)
        : tt(`Document · ${ch.minutes || 0} min read`, `เอกสาร · อ่าน ${ch.minutes || 0} นาที`);

  const status = ch.upload ? (
    <span className="text-brand">
      {tt("Uploading", "กำลังอัปโหลด")} {ch.upload.progress}%
    </span>
  ) : ch.uploadError ? (
    <span className="text-accent">{tt(ch.uploadError.en, ch.uploadError.th)}</span>
  ) : ch.media ? (
    <span className="inline-flex items-center gap-1 text-success">
      <CheckCircle2 size={12} /> {tt("Uploaded", "อัปโหลดแล้ว")}
    </span>
  ) : ch.kind === "PDF" && written ? (
    <span>{tt("Text written here", "พิมพ์เนื้อหาไว้ในระบบ")}</span>
  ) : (
    <span className="text-amber">{tt("No file yet", "ยังไม่มีไฟล์")}</span>
  );

  return (
    <li
      ref={rowRef}
      style={style}
      className={cn(
        "overflow-hidden rounded-xl border bg-white transition-[border-color,box-shadow]",
        lifted && "shadow-[0_14px_34px_rgb(16_24_40/.2)]",
        open ? "border-brand/40 shadow-sm" : "border-line/70",
        missingTitle && "border-accent/50",
      )}
    >
      <div className="flex items-center gap-2.5 p-3 pl-1.5 max-sm:gap-1.5 max-sm:pl-0 max-sm:pr-2">
        <button
          type="button"
          data-handle
          {...grip}
          disabled={of < 2}
          aria-label={tt(
            `Move ${title || "chapter"}, number ${n} of ${of}. Use the up and down arrows.`,
            `ย้าย ${title || "บทนี้"} ลำดับที่ ${n} จาก ${of} ใช้ลูกศรขึ้นลง`,
          )}
          title={tt("Drag to reorder", "ลากเพื่อสลับลำดับ")}
          className="grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink active:cursor-grabbing disabled:invisible max-lg:w-10"
        >
          <GripVertical size={18} />
        </button>
        <span className="w-5 shrink-0 text-center text-sm font-bold tabular-nums text-muted">{n}</span>
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-lg max-sm:hidden",
            ch.kind === "VIDEO" && "bg-accent/10 text-accent",
            ch.kind === "PDF" && "bg-brand-tint text-brand",
          )}
        >
          <Icon size={16} />
        </span>
        <button type="button" onClick={onToggle} className="min-w-0 flex-1 text-left" aria-expanded={open}>
          <span className={cn("line-clamp-2 break-words text-sm font-bold leading-snug", title ? "text-ink" : "text-muted")}>
            {title || tt("Untitled chapter", "บทที่ยังไม่มีชื่อ")}
          </span>
          <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 text-xs text-muted">
            <span>{kindLabel}</span>
            {status}
            {parts ? <span>{tt(`${parts + 1} parts`, `${parts + 1} ส่วน`)}</span> : null}
            {downloads ? (
              <span className="inline-flex items-center gap-1">
                <Paperclip size={11} /> {tt(`${downloads} to download`, `ไฟล์แนบ ${downloads}`)}
              </span>
            ) : null}
          </span>
        </button>
        <div className="flex shrink-0 gap-1.5">
          <IconAction
            tone="brand"
            aria-label={open ? tt(`Close chapter ${n}`, `ปิดบทที่ ${n}`) : tt(`Edit chapter ${n}`, `แก้ไขบทที่ ${n}`)}
            onClick={onToggle}
          >
            <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} />
          </IconAction>
          <IconAction tone="danger" aria-label={tt(`Remove chapter ${n}`, `ลบบทที่ ${n}`)} onClick={onRemove}>
            <Trash2 size={14} />
          </IconAction>
        </div>
      </div>

      {ch.upload ? (
        <div className="h-1 w-full bg-line/60">
          <div className="h-full bg-brand transition-[width]" style={{ width: `${ch.upload.progress}%` }} />
        </div>
      ) : null}

      {open ? (
        <div className="grid gap-3 border-t border-line/70 bg-surface/30 p-4 sm:grid-cols-2">
          <Field twin={twin(ch.titleTh, ch.titleEn, "en", "chapter title", (v) => onPatch({ titleEn: v }))} label={`${tt("Chapter title (English)", "ชื่อบทเรียน (อังกฤษ)")} *`}>
            <Input value={ch.titleEn} maxLength={160} onChange={(e) => onPatch({ titleEn: e.target.value })} />
          </Field>
          <Field twin={twin(ch.titleEn, ch.titleTh, "th", "chapter title", (v) => onPatch({ titleTh: v }))} label={tt("Chapter title (Thai)", "ชื่อบทเรียน (ไทย)")}>
            <Input
              value={ch.titleTh}
              maxLength={160}
              placeholder={tt("Optional", "ไม่บังคับ")}
              onChange={(e) => onPatch({ titleTh: e.target.value })}
            />
          </Field>
          <Field
            label={tt("Content type", "ประเภทเนื้อหา")}
            hint={
              ch.media || ch.upload
                ? tt("Remove the file to change the type.", "นำไฟล์ออกก่อนจึงจะเปลี่ยนประเภทได้")
                : undefined
            }
          >
            <Select
              value={ch.kind}
              disabled={Boolean(ch.media || ch.upload)}
              onChange={(e) => onPatch({ kind: e.target.value as ChapterKindValue })}
            >
              <option value="VIDEO">{tt("Video", "วิดีโอ")}</option>
              <option value="PDF">{tt("Document", "เอกสาร")}</option>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={ch.kind === "PDF" ? tt("Reading minutes", "นาทีในการอ่าน") : tt("Minutes", "นาที")}>
              <Input
                type="number"
                min={0}
                value={ch.minutes}
                onChange={(e) => onPatch({ minutes: e.target.value })}
              />
            </Field>
            {ch.kind === "PDF" && (ch.media || ch.upload) ? (
              <Field label={tt("Pages", "จำนวนหน้า")}>
                <Input type="number" min={0} value={ch.pages} onChange={(e) => onPatch({ pages: e.target.value })} />
              </Field>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-medium text-ink">
              {ch.kind === "VIDEO" ? tt("Video file", "ไฟล์วิดีโอ") : tt("PDF file", "ไฟล์ PDF")}
            </p>
            {ch.upload ? (
              <div className="rounded-lg border border-line bg-white px-3 py-2.5 text-xs text-muted">
                {tt("Uploading", "กำลังอัปโหลด")} {ch.upload.name} · {ch.upload.progress}%
              </div>
            ) : ch.media ? (
              <div className="flex items-center gap-3 rounded-lg border border-success/40 bg-success/5 px-3 py-2.5">
                {ch.files.some((f) => f.inLesson) ? (
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-success text-[11px] font-bold text-white">1</span>
                ) : (
                  <CheckCircle2 size={18} className="shrink-0 text-success" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{ch.media.name}</p>
                  <p className="text-[11px] text-muted">{formatBytes(ch.media.bytes)}</p>
                  {subtitles ? <div className="mt-1">{subtitles}</div> : null}
                </div>
                <a
                  href={ch.media.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={tt("Open the file", "เปิดไฟล์")}
                  className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink max-lg:size-11"
                >
                  <ExternalLink size={14} />
                </a>
                <button
                  type="button"
                  onClick={onPickFile}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand hover:bg-brand-tint"
                >
                  <RefreshCw size={13} /> {tt("Replace", "เปลี่ยนไฟล์")}
                </button>
                <button
                  type="button"
                  onClick={onRemoveFile}
                  aria-label={tt("Remove file", "นำไฟล์ออก")}
                  className="grid size-7 place-items-center rounded-md text-muted hover:bg-accent/10 hover:text-accent max-lg:size-11"
                >
                  <X size={15} />
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-line bg-white px-3 py-2.5">
                <span className="min-w-0 flex-1 text-xs text-muted">
                  {ch.uploadError ? (
                    <span className="inline-flex items-center gap-1 text-accent">
                      <AlertTriangle size={13} /> {tt(ch.uploadError.en, ch.uploadError.th)}
                    </span>
                  ) : (
                    ch.kind === "PDF" ? (
                      tt("Upload a PDF, or leave it out and write the text below.", "อัปโหลด PDF หรือไม่ใส่ไฟล์แล้วพิมพ์เนื้อหาด้านล่าง")
                    ) : (
                      tt(
                        "Optional. Without a file, learners see a preview built from the summary.",
                        "ไม่บังคับ ถ้าไม่มีไฟล์ ผู้เรียนจะเห็นตัวอย่างที่สร้างจากสรุปเนื้อหา",
                      )
                    )
                  )}
                </span>
                {ch.uploadError && onRetry ? (
                  <Button size="sm" variant="outline" onClick={onRetry}>
                    <RefreshCw size={14} /> {tt("Try again", "ลองอีกครั้ง")}
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" onClick={onPickFile}>
                  <UploadCloud size={14} />
                  {ch.kind === "VIDEO" ? tt("Upload video", "อัปโหลดวิดีโอ") : tt("Upload PDF", "อัปโหลด PDF")}
                </Button>
              </div>
            )}
            {ch.media ? (
              <ChapterParts
                parts={ch.files.filter((f) => f.inLesson)}
                room={MAX_CHAPTER_FILES - ch.files.length}
                onAdd={(list) => onAttach(list, true)}
                onChange={(parts) => onPatch({ files: [...parts, ...ch.files.filter((f) => !f.inLesson)] })}
                onRetry={onResend}
              />
            ) : null}
          </div>

          <ChapterFiles
            files={ch.files.filter((f) => !f.inLesson)}
            ownPdf={ch.kind === "PDF" && Boolean(ch.media || ch.upload)}
            onAdd={onAttach}
            onChange={(files) => onPatch({ files: [...ch.files.filter((f) => f.inLesson), ...files] })}
            onRetry={onResend}
          />

          <Field twin={twin(ch.summaryTh, ch.summaryEn, "en", "chapter summary", (v) => onPatch({ summaryEn: v }))} label={tt("Summary (English)", "สรุปเนื้อหา (อังกฤษ)")}>
            <Textarea
              value={ch.summaryEn}
              placeholder={tt("What this chapter covers", "บทนี้ครอบคลุมเรื่องอะไร")}
              onChange={(e) => onPatch({ summaryEn: e.target.value })}
            />
          </Field>
          <Field twin={twin(ch.summaryEn, ch.summaryTh, "th", "chapter summary", (v) => onPatch({ summaryTh: v }))} label={tt("Summary (Thai)", "สรุปเนื้อหา (ไทย)")}>
            <Textarea
              value={ch.summaryTh}
              placeholder={tt("Optional", "ไม่บังคับ")}
              onChange={(e) => onPatch({ summaryTh: e.target.value })}
            />
          </Field>

          {ch.kind === "PDF" && !ch.media && !ch.upload ? (
            <>
              <Field twin={twin(ch.bodyTh, ch.bodyEn, "en", "text of the chapter", (v) => onPatch({ bodyEn: v }))}
                className="sm:col-span-2"
                label={tt("Document text (English)", "เนื้อหาเอกสาร (อังกฤษ)")}
                hint={tt("Leave a blank line between paragraphs.", "เว้นบรรทัดว่างระหว่างย่อหน้า")}
              >
                <Textarea
                  rows={8}
                  value={ch.bodyEn}
                  onChange={(e) => onPatch({ bodyEn: e.target.value })}
                />
              </Field>
              <Field twin={twin(ch.bodyEn, ch.bodyTh, "th", "text of the chapter", (v) => onPatch({ bodyTh: v }))} className="sm:col-span-2" label={tt("Document text (Thai)", "เนื้อหาเอกสาร (ไทย)")}>
                <Textarea
                  rows={8}
                  value={ch.bodyTh}
                  placeholder={tt("Optional", "ไม่บังคับ")}
                  onChange={(e) => onPatch({ bodyTh: e.target.value })}
                />
              </Field>
            </>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
