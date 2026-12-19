"use client";

import { useRef, type MutableRefObject } from "react";
import { readVideo, uploadMedia, type PickedFile } from "@/components/admin/media-upload";
import { countPdfPages } from "@/components/learning/PdfReader";
import type { FileDraft } from "@/components/admin/studio/ChapterFiles";
import type { AdminChapterRow, Bilingual, ChapterKindValue } from "@/components/admin/content-types";
import { chapterNameAt, isPlainChapterName } from "@/lib/chapter-name";
import { discardUpload } from "@/server/learning-media";

/* ------------------------------------------------------------------ model */

/** One piece of a chapter's content: a video, a PDF, or a document written as text. */
export type ItemDraft = {
  /** the real id when it already exists: keeping it keeps what learners did in it */
  id: string;
  /** stable key for React while a new one has no id yet */
  uid: string;
  kind: ChapterKindValue;
  titleEn: string;
  titleTh: string;
  bodyEn: string;
  bodyTh: string;
  minutes: string;
  pages: string;
  /** the uploaded video or PDF */
  media: PickedFile | null;
  /** a file on its way up */
  upload: { progress: number; name: string } | null;
  uploadError: Bilingual | null;
};

export type ChapterDraft = {
  /** the real chapter id when it already exists — keeping it keeps its progress */
  id: string;
  /** stable key for React while a brand new chapter has no id yet */
  uid: string;
  titleEn: string;
  titleTh: string;
  summaryEn: string;
  summaryTh: string;
  /** what it holds, in order */
  items: ItemDraft[];
  /** files a learner can take away; one without an address is still on its way up */
  files: FileDraft[];
};

let uidCounter = 0;
const nextUid = () => `new-${++uidCounter}`;

export const newChapter = (): ChapterDraft => ({
  id: "",
  uid: nextUid(),
  titleEn: "",
  titleTh: "",
  summaryEn: "",
  summaryTh: "",
  items: [],
  files: [],
});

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

export const kindOfFile = (f: File): ChapterKindValue | null =>
  f.type === "application/pdf" ? "PDF" : f.type.startsWith("video/") ? "VIDEO" : null;

/** A piece of content named after its file, which then goes up into it. */
export function itemFromFile(f: File): ItemDraft {
  const title = titleFromFile(f.name).slice(0, 160);
  return {
    id: "",
    uid: nextUid(),
    kind: kindOfFile(f) ?? "VIDEO",
    titleEn: title,
    // a Thai name is the Thai title too; the English one can be written from it
    titleTh: /[\u0E00-\u0E7F]/.test(title) ? title : "",
    bodyEn: "",
    bodyTh: "",
    minutes: "10",
    pages: "",
    media: null,
    upload: { progress: 0, name: f.name },
    uploadError: null,
  };
}

/** "Chapter 3" is no name of its own: left empty here, it follows the order. */
const ownName = (name: string | null) => (isPlainChapterName(name) ? "" : (name ?? ""));

/** What a chapter is called, by its number while it has no name. */
export const chapterName = (ch: ChapterDraft, n: number, lang: string) =>
  (lang === "th" ? ch.titleTh.trim() || ch.titleEn.trim() : ch.titleEn.trim() || ch.titleTh.trim()) || chapterNameAt(n)[lang === "th" ? "th" : "en"];

export const chapterFromRow = (ch: AdminChapterRow): ChapterDraft => ({
  id: ch.id,
  uid: ch.id,
  titleEn: ownName(ch.titleEn),
  titleTh: ownName(ch.titleTh),
  summaryEn: ch.summaryEn ?? "",
  summaryTh: ch.summaryTh ?? "",
  items: ch.items.map((i) => ({
    id: i.id,
    uid: i.id,
    kind: i.kind,
    titleEn: ownName(i.titleEn),
    titleTh: ownName(i.titleTh),
    bodyEn: i.bodyEn ?? "",
    bodyTh: i.bodyTh ?? "",
    minutes: String(i.minutes),
    pages: i.pages === null ? "" : String(i.pages),
    media: i.mediaUrl
      ? { url: i.mediaUrl, bytes: i.mediaBytes ?? 0, name: decodeURIComponent(i.mediaUrl.split("/").pop() ?? "file") }
      : null,
    upload: null,
    uploadError: null,
  })),
  files: ch.files.map((f) => ({ ...f, key: f.url, progress: null, error: null })),
});

/** English is always written; Thai only when there is a name, or neither has one. */
const named = (d: { titleEn: string; titleTh: string }, or: { en: string; th: string }) => ({
  titleEn: d.titleEn.trim() || or.en,
  titleTh: d.titleTh.trim() || (d.titleEn.trim() ? "" : or.th),
});

/** What `saveCourse` takes for one chapter, the `n`th of its course. */
export const chapterPayload = (ch: ChapterDraft, n: number) => ({
  id: ch.id,
  ...named(ch, chapterNameAt(n)),
  summaryEn: ch.summaryEn,
  summaryTh: ch.summaryTh,
  items: ch.items.map((i) => ({
    id: i.id,
    kind: i.kind,
    // a name left empty falls back on one that is there
    ...named(i, i.titleTh.trim() ? { en: i.titleTh.trim(), th: "" } : { en: ch.titleEn.trim() || chapterNameAt(n).en, th: ch.titleTh.trim() || chapterNameAt(n).th }),
    bodyEn: i.bodyEn,
    bodyTh: i.bodyTh,
    minutes: i.minutes,
    pages: i.pages || undefined,
    mediaUrl: i.media?.url ?? "",
    mediaBytes: i.media?.bytes ?? 0,
  })),
  files: ch.files.filter((f) => f.url).map(({ name, url, bytes }) => ({ name, url, bytes })),
});

/** Files of this chapter that are still on their way up. */
export const filesOnTheWay = (ch: ChapterDraft) =>
  ch.items.filter((i) => i.upload).length + ch.files.filter((f) => f.progress !== null).length;

/** Nothing to watch or read in it yet. */
export const isEmptyItem = (i: ItemDraft) => !i.media && !(i.kind === "PDF" && (i.bodyEn.trim() || i.bodyTh.trim()));

/** A new chapter with nothing in it at all — safe to drop on save. */
export const isBlankChapter = (ch: ChapterDraft) =>
  !ch.id && !ch.titleEn.trim() && !ch.titleTh.trim() && !ch.summaryEn.trim() && !ch.summaryTh.trim() && !ch.items.length && !ch.files.length;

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

  const patch = (uid: string, p: Partial<ItemDraft>) =>
    update((chs) =>
      chs.map((c) => (c.items.some((i) => i.uid === uid) ? { ...c, items: c.items.map((i) => (i.uid === uid ? { ...i, ...p } : i)) } : c)),
    );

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

  /** One video or PDF of a chapter. */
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
        const item = session.current === s ? getChapters().flatMap((c) => c.items).find((i) => i.uid === uid) : undefined;
        if (!item) {
          // the editor closed or the content was removed while this was uploading
          void discardUpload({ url }).catch(() => {});
          return;
        }
        remember(url);
        forget(item.media?.url);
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
        const url = await uploadMedia(file, "file", "files", (progress) => {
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
    attach: (list: File[]): FileDraft[] => {
      const added = list.map((f) => ({ key: nextUid(), name: f.name, url: "", bytes: f.size, progress: 0, error: null }));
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
