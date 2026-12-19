"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui";
import { checkFile } from "@/components/admin/media-upload";
import { MAX_CHAPTER_ITEMS, MEDIA_LIMITS } from "@/components/learning/model";
import { AiWork, TranscriptBadge, useReadingStates, useTranscriptStates } from "@/components/admin/TranscriptControls";
import { CONTENT_TYPES, ChapterRow, carriesFiles, type ChapterPatch } from "@/components/admin/studio/ChapterRow";
import { WhereTo } from "@/components/admin/studio/WhereTo";
import {
  filesOnTheWay,
  isBlankChapter,
  itemFromFile,
  kindOfFile,
  newChapter,
  type ChapterDraft,
  type ChapterUploader,
  type ItemDraft,
} from "@/components/admin/studio/chapter-draft";
import { useSortable } from "@/components/admin/studio/useSortable";
import { useUi } from "@/lib/ui-state";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const ROW_GAP = 8;

/** Files told apart: those that can be a chapter's content, in the order of their names, and why the rest cannot. */
function sortOut(list: File[], tt: (en: string, th: string) => string) {
  const bad: string[] = [];
  const good: File[] = [];
  for (const f of list) {
    const kind = kindOfFile(f);
    const problem = kind ? checkFile(f, kind === "VIDEO" ? "video" : "pdf") : null;
    if (kind && !problem) good.push(f);
    else bad.push(`${f.name}: ${problem ? tt(problem.en, problem.th) : tt("not a video or PDF", "ไม่ใช่วิดีโอหรือ PDF")}`);
  }
  // "01 intro", "02 basics", "10 wrap-up" stay in that order
  good.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { good, bad };
}

/**
 * The chapters of a course and what each holds (owner, 2026-12-19): a chapter is
 * a box with any number of videos and PDFs, numbered 1.1, 1.2, ... Files dropped
 * on a chapter go into it. Dropped anywhere else, it is asked where they belong,
 * so a batch is never turned into chapters without a word. Chapters and content
 * are put in order by their handles. What each chapter holds is always in sight;
 * pressed, a chapter drops down to be edited, and the one open before it closes
 * (owner, 2026-12-20).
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
  /** the chapter being edited; a course of only one has it open */
  const [open, setOpen] = useState<string | null>(() => (chapters.length === 1 ? chapters[0]!.uid : null));
  const rows = useRef(new Map<string, HTMLElement>());
  const [over, setOver] = useState(false);
  const [rejected, setRejected] = useState<string[]>([]);
  /** files waiting for an answer to "where do they go?" */
  const [asking, setAsking] = useState<File[]>([]);
  /** a chapter made just now, whose name is asked for first */
  const [fresh, setFresh] = useState<string | null>(null);

  const patch = (uid: string, p: ChapterPatch) =>
    update((chs) => chs.map((c) => (c.uid === uid ? { ...c, ...(typeof p === "function" ? p(c) : p) } : c)));

  // The chapter above closes while this one opens, which would pull the pressed
  // row away from under the pointer: the page is held so that it stays put.
  const held = useRef(0);
  useEffect(() => () => cancelAnimationFrame(held.current), []);
  function toggle(uid: string) {
    const opening = open !== uid;
    setOpen(opening ? uid : null);
    const row = rows.current.get(uid);
    if (!row) return;
    cancelAnimationFrame(held.current);
    const top = row.getBoundingClientRect().top;
    const from = performance.now();
    // clear of the bars that stay at the top, which are taller on a phone
    const clear = window.innerWidth < 640 ? 196 : 150;
    const stop = () => cancelAnimationFrame(held.current);
    window.addEventListener("wheel", stop, { once: true, passive: true });
    window.addEventListener("touchmove", stop, { once: true, passive: true });
    const hold = () => {
      const box = row.getBoundingClientRect();
      if (Math.abs(box.top - top) >= 1) window.scrollBy({ top: box.top - top, behavior: "instant" });
      if (performance.now() - from < 360) held.current = requestAnimationFrame(hold);
      // opened low on the page: what dropped down is brought into view
      else if (opening && box.bottom > window.innerHeight)
        window.scrollBy({ top: Math.min(box.bottom - window.innerHeight + 24, Math.max(0, top - clear)), behavior: "smooth" });
    };
    held.current = requestAnimationFrame(hold);
  }
  const send = (items: ItemDraft[], files: File[]) => items.forEach((it, i) => uploader.start(it.uid, files[i]!));

  /** Into a chapter that is there already. */
  function addTo(uid: string, files: File[]) {
    const ch = chapters.find((c) => c.uid === uid);
    if (!ch) return;
    const fit = files.slice(0, Math.max(0, MAX_CHAPTER_ITEMS - ch.items.length));
    const left = files.slice(fit.length);
    if (left.length) {
      const why = tt(`a chapter holds up to ${MAX_CHAPTER_ITEMS}`, `1 บทมีเนื้อหาได้ไม่เกิน ${MAX_CHAPTER_ITEMS} ชิ้น`);
      setRejected((r) => [...r, ...left.map((f) => `${f.name}: ${why}`)]);
    }
    if (!fit.length) return;
    const items = fit.map(itemFromFile);
    // a chapter without a name yet takes that of its only content
    const name = !ch.items.length && items.length === 1 && !ch.titleEn.trim() && !ch.titleTh.trim() ? items[0]! : null;
    patch(uid, (c) => ({ items: [...c.items, ...items], ...(name ? { titleEn: name.titleEn, titleTh: name.titleTh } : {}) }));
    send(items, fit);
  }

  /** As new chapters at the end: one with all of them, or one for each. */
  function addNew(files: File[], together: boolean) {
    const groups = together ? [files.slice(0, MAX_CHAPTER_ITEMS)] : files.map((f) => [f]);
    const added = groups.map((g): ChapterDraft => {
      const items = g.map(itemFromFile);
      // one file names its chapter; several need a name of their own
      const only = items.length === 1 ? items[0]! : null;
      return { ...newChapter(), items, titleEn: only?.titleEn ?? "", titleTh: only?.titleTh ?? "" };
    });
    update((chs) => [...chs.filter((c) => !isBlankChapter(c)), ...added]);
    added.forEach((ch, i) => send(ch.items, groups[i]!));
    if (together && files.length > 1) begin(added[0]!.uid);
  }

  /** Opens a new chapter with the cursor in its name. */
  function begin(uid: string) {
    setOpen(uid);
    setFresh(uid);
  }

  function receive(list: File[]) {
    if (!list.length) return;
    const { good, bad } = sortOut(list, tt);
    setRejected(bad);
    if (!good.length) return;
    // a single first file leaves nothing to ask
    if (good.length === 1 && !chapters.some((c) => !isBlankChapter(c))) addNew(good, true);
    else setAsking(good);
  }

  // after the first paint, so React's double run in development finds none left
  useEffect(() => {
    const files = takeIncoming?.();
    if (files?.length) receive(files);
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
    if (isBlankChapter(ch)) return;
    notify(
      ch.id
        ? tt(
            "Chapter removed with all it holds. Once saved, what learners did in it goes too. Ctrl+Z brings it back.",
            "ลบบทพร้อมเนื้อหาข้างในแล้ว เมื่อบันทึก ความคืบหน้าของผู้เรียนในบทนี้จะหายไปด้วย กด Ctrl+Z เพื่อเอากลับมา",
          )
        : tt("Chapter removed. Ctrl+Z brings it back.", "ลบบทแล้ว กด Ctrl+Z เพื่อเอากลับมา"),
    );
  }
  function removeItem(ch: ChapterDraft, item: ItemDraft) {
    patch(ch.uid, (c) => ({ items: c.items.filter((i) => i.uid !== item.uid) }));
    notify(tt("Content removed. Ctrl+Z brings it back.", "นำเนื้อหาออกแล้ว กด Ctrl+Z เพื่อเอากลับมา"));
  }
  /** To the end of another chapter; what learners did in it goes along. */
  function moveItem(from: ChapterDraft, item: ItemDraft, to: string) {
    update((chs) => {
      const it = chs.find((c) => c.uid === from.uid)?.items.find((i) => i.uid === item.uid);
      if (!it) return chs;
      return chs.map((c) =>
        c.uid === from.uid ? { ...c, items: c.items.filter((i) => i.uid !== it.uid) } : c.uid === to ? { ...c, items: [...c.items, it] } : c,
      );
    });
    const n = chapters.findIndex((c) => c.uid === to) + 1;
    notify(tt(`Moved to chapter ${n}. Ctrl+Z brings it back.`, `ย้ายไปบทที่ ${n} แล้ว กด Ctrl+Z เพื่อเอากลับมา`));
  }

  const all = chapters.flatMap((c) => c.items);
  const urls = (kind: ItemDraft["kind"]) => all.flatMap((i) => (i.kind === kind && i.media ? [i.media.url] : []));
  // subtitles for the videos that are already saved with this course
  const { states: subtitles, refresh: refreshSubtitles } = useTranscriptStates(urls("VIDEO"));
  const { states: readings } = useReadingStates(urls("PDF"));
  const minutes = all.reduce((a, i) => a + (Number(i.minutes) || 0), 0);
  const uploading = chapters.reduce((n, c) => n + filesOnTheWay(c), 0);
  const filled = chapters.filter((c) => !isBlankChapter(c));

  return (
    // files may be let go anywhere in the list; a chapter and its box for downloads keep their own
    <div
      className="space-y-4"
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
        receive(Array.from(e.dataTransfer.files));
      }}
    >
      <input
        ref={bulkInput}
        type="file"
        multiple
        accept={CONTENT_TYPES}
        className="hidden"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = "";
          receive(list);
        }}
      />

      <AiWork transcripts={subtitles} readings={readings} />

      {filled.length ? (
        <p className="text-sm text-muted">
          {tt(
            `${filled.length} ${filled.length === 1 ? "chapter" : "chapters"} · ${all.length} videos and documents · ${minutes} min`,
            `${filled.length} บท · เนื้อหา ${all.length} ชิ้น · ${minutes} นาที`,
          )}
          {uploading ? <span className="ml-1 font-medium text-brand">· {tt(`${uploading} uploading…`, `กำลังอัปโหลด ${uploading} ไฟล์…`)}</span> : null}
        </p>
      ) : null}

      <ol className="flex flex-col empty:hidden" style={{ gap: ROW_GAP }}>
        {chapters.map((ch, i) => (
          <ChapterRow
            key={ch.uid}
            ch={ch}
            index={i}
            chapters={chapters}
            rowRef={(el) => {
              itemRef(i)(el);
              if (el) rows.current.set(ch.uid, el);
              else rows.current.delete(ch.uid);
            }}
            style={style(i)}
            lifted={dragging === i}
            grip={handle(i)}
            open={open === ch.uid}
            fresh={fresh === ch.uid}
            uploader={uploader}
            onToggle={() => toggle(ch.uid)}
            onPatch={(p) => patch(ch.uid, p)}
            onRemove={() => remove(ch)}
            onFiles={(list) => {
              const { good, bad } = sortOut(list, tt);
              setRejected(bad);
              if (good.length) addTo(ch.uid, good);
            }}
            onRemoveItem={(item) => removeItem(ch, item)}
            onMoveItem={(item, to) => moveItem(ch, item, to)}
            subtitles={(item) =>
              item.kind === "VIDEO" && item.media ? (
                <TranscriptBadge url={item.media.url} state={subtitles[item.media.url]} onChanged={() => void refreshSubtitles()} />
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

      <button
        type="button"
        onClick={() => bulkInput.current?.click()}
        className={cn(
          "group flex w-full items-center justify-center gap-4 rounded-xl border-2 border-dashed px-5 outline-none transition-colors duration-200 focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-brand/25",
          chapters.length ? "min-h-24 py-4 text-left" : "min-h-56 flex-col py-10 text-center",
          over ? "border-brand bg-brand-tint" : "border-line-2 bg-surface/50 hover:border-brand hover:bg-brand-tint/50",
        )}
      >
        <span
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-full bg-brand text-white transition-transform duration-200",
            over ? "scale-110" : "group-hover:scale-105",
          )}
        >
          <UploadCloud size={21} />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-bold text-ink">
            {over ? tt("Let go to add them", "ปล่อยเพื่อเพิ่มไฟล์") : tt("Add videos or PDFs", "เพิ่มวิดีโอหรือ PDF")}
          </span>
          <span className="mt-0.5 block text-sm leading-relaxed text-muted">
            {chapters.length
              ? tt("Drop files on a chapter to add to it, or here to choose where they go.", "ลากไฟล์ไปวางบนบทเพื่อเพิ่มเข้าบทนั้น หรือวางตรงนี้แล้วเลือกว่าจะให้อยู่ที่ไหน")
              : tt("Drop several at once. One chapter can hold many of them.", "วางได้หลายไฟล์พร้อมกัน และ 1 บทมีได้หลายไฟล์")}
          </span>
          <span className="mt-0.5 block text-xs text-muted">
            {tt(
              `Video up to ${MEDIA_LIMITS.video.maxMB} MB, PDF up to ${MEDIA_LIMITS.pdf.maxMB} MB`,
              `วิดีโอไม่เกิน ${MEDIA_LIMITS.video.maxMB} MB, PDF ไม่เกิน ${MEDIA_LIMITS.pdf.maxMB} MB`,
            )}
          </span>
        </span>
      </button>
      <div className="flex justify-center">
        <Button
          variant="outline"
          onClick={() => {
            const ch = newChapter();
            update((chs) => [...chs, ch]);
            begin(ch.uid);
          }}
        >
          <Plus size={15} /> {tt("New empty chapter", "เพิ่มบทเปล่า")}
        </Button>
      </div>

      <WhereTo
        files={asking}
        chapters={filled}
        numberOf={(uid) => chapters.findIndex((c) => c.uid === uid) + 1}
        next={filled.length + 1}
        onClose={() => setAsking([])}
        onNew={(together) => {
          addNew(asking, together);
          setAsking([]);
        }}
        onInto={(uid) => {
          addTo(uid, asking);
          setAsking([]);
        }}
      />
    </div>
  );
}
