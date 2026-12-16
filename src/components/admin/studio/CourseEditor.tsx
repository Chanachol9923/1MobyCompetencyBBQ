"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ClipboardCheck,
  Clapperboard,
  FileText,
  Info,
  ListVideo,
  Redo2,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { Button, Card, Modal, Select } from "@/components/ui";
import { BackLink, useGoBack } from "@/components/ui/BackLink";
import { SmoothPanel } from "@/components/ui/SmoothPanel";
import { ChapterEditor, isBlankChapter, useChapterUploader, type ChapterDraft } from "@/components/admin/ChapterEditor";
import { PAPER_SIZE, QuestionBankPanel, useQuestionBank } from "@/components/admin/CourseTestEditor";
import { DocumentsAdmin, ShortsAdmin } from "@/components/admin/MediaAdminScreen";
import { coverStyle } from "@/components/admin/shared";
import type { AdminCourseRow, LmsAdminData } from "@/components/admin/content-types";
import { isPicture } from "@/components/learning/model";
import type { MediaAdminData } from "@/components/learning/media-types";
import { CourseDetails } from "@/components/admin/studio/CourseDetails";
import { draftOf, hasThai, payloadOf, takeFiles, type CourseDraft } from "@/components/admin/studio/course-draft";
import { editHref, type CourseSection } from "@/components/admin/studio/sections";
import { saveCourse, setCourseStatus } from "@/server/admin-content";
import { discardUpload } from "@/server/learning-media";
import { useCourseHistory } from "@/components/admin/studio/useCourseHistory";
import { isUndoKey, undoable, useUndo } from "@/lib/undo";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";

type Readiness = { key: string; done: boolean; text: string; section: CourseSection };

/**
 * One course and everything in it, edited in one place the way YouTube Studio
 * edits a video: a rail of sections on the left, the section in the middle and
 * one Save for all of it. Details, chapters and test questions are held here
 * until they are saved, so going from one section to another loses nothing.
 * Shorts and documents are files of their own with their own published state,
 * so each is saved in its own dialog.
 */
export function CourseEditor({
  course,
  data,
  media,
  section: asked,
}: {
  course: AdminCourseRow;
  data: LmsAdminData;
  media: MediaAdminData;
  section: CourseSection;
}) {
  const { t, tt, lang } = useT();
  const { notify } = useUi();
  const { report, latestAt } = useUndo();
  const router = useRouter();

  /* ---------------------------------------------------------- what is held */

  const [section, setSection] = useState<CourseSection>(asked);
  const [draft, setDraft] = useState<CourseDraft>(() => draftOf(course));
  const ready = data.prerequisitesReady;
  /** the draft as it was last saved: what "unsaved" is measured against */
  const [saved, setSaved] = useState<CourseDraft>(draft);
  const [busy, setBusy] = useState<"save" | "publish" | "status" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const title = lang === "th" ? draft.titleTh || draft.titleEn : draft.titleEn || draft.titleTh;
  const bank = useQuestionBank({ id: course.id, title: title || course.titleEn });

  const savedKey = useMemo(() => JSON.stringify(payloadOf(course.id, saved, ready)), [course.id, saved, ready]);
  const courseDirty = JSON.stringify(payloadOf(course.id, draft, ready)) !== savedKey;
  const uploading = draft.chapters.filter((c) => c.upload).length;
  const dirty = courseDirty || bank.dirty;

  const patch = (p: Partial<CourseDraft>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...p }));
  };

  /* --------------------------------------------------------------- uploads */

  // files uploaded here and not saved yet: deleted on leaving if they never are.
  // Until then they stay, because undo can bring back what used them
  const fresh = useRef(new Set<string>());
  const session = useRef(0);
  const alive = useRef(false);
  const forget = (url: string | undefined) => {
    if (url && fresh.current.delete(url)) void discardUpload({ url }).catch(() => {});
  };
  useEffect(() => {
    alive.current = true;
    const files = fresh.current;
    return () => {
      alive.current = false;
      window.setTimeout(() => {
        // React runs effects twice in development; only a real goodbye counts
        if (alive.current) return;
        session.current++;
        for (const url of files) void discardUpload({ url }).catch(() => {});
        files.clear();
      }, 0);
    };
  }, []);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const updateChapters = (fn: (chapters: ChapterDraft[]) => ChapterDraft[]) => {
    setError(null);
    setDraft((d) => ({ ...d, chapters: fn(d.chapters) }));
  };
  const history = useCourseHistory({
    draft,
    rows: bank.rows,
    section,
    restore: (snap, where) => {
      setError(null);
      setDraft(snap.draft);
      bank.restore(snap.rows);
      go(where);
    },
  });
  const uploader = useChapterUploader({
    session,
    // a chapter that was undone while its file was on the way still gets it
    getChapters: () => [...draftRef.current.chapters, ...history.chapters()],
    update: (fn) => {
      history.everywhere(fn);
      updateChapters(fn);
    },
    remember: (url) => fresh.current.add(url),
    forget,
  });

  /* ------------------------------------------------------------ navigation */

  const go = useCallback(
    (next: CourseSection) => {
      setSection(next);
      window.history.replaceState(null, "", editHref(course.id, next));
      // a long section left scrolled down starts the next one at its top
      if (window.scrollY > 120) window.scrollTo({ top: 0 });
    },
    [course.id],
  );

  // on a phone the sections are a row to swipe: the open one is kept in view
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = rail.current;
    const on = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.clientWidth) / 2 });
  }, [section]);

  // leaving with something unsaved asks first, whichever link is pressed
  const [leavingTo, setLeavingTo] = useState<{ href: string; back: boolean } | null>(null);
  const goBack = useGoBack();
  const unsaved = dirty || uploading > 0;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    const catchLink = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank" || a.origin !== window.location.origin) return;
      if (a.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setLeavingTo({ href: a.pathname + a.search + a.hash, back: a.hasAttribute("data-back") });
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", catchLink, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", catchLink, true);
    };
  }, [unsaved]);

  /* ---------------------------------------------------------------- saving */

  const refuse = (where: CourseSection, message: string) => {
    go(where);
    setError(message);
    return false;
  };

  /** Everything that changed, in one go. False when something was refused. */
  async function saveAll(): Promise<boolean> {
    setError(null);
    if (courseDirty) {
      const sent = draft;
      if (!sent.titleEn.trim()) {
        return refuse("details", tt("The course needs an English name.", "คอร์สต้องมีชื่อภาษาอังกฤษ"));
      }
      const kept = sent.chapters.filter((ch) => !isBlankChapter(ch));
      const untitled = sent.chapters.findIndex((ch) => !isBlankChapter(ch) && !ch.titleEn.trim());
      if (untitled >= 0) {
        return refuse(
          "chapters",
          tt(`Chapter ${untitled + 1} needs an English title.`, `บทที่ ${untitled + 1} ต้องมีชื่อภาษาอังกฤษ`),
        );
      }
      const res = await saveCourse(payloadOf(course.id, sent, ready)).catch(() => null);
      if (!res?.ok) {
        setError(
          res
            ? tt(res.error.en, res.error.th)
            : tt("Could not save. Check the connection and try again.", "บันทึกไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง"),
        );
        return false;
      }
      // a chapter that was new has an id now; typing done meanwhile is kept
      const idOf = new Map(kept.map((ch, i) => [ch.uid, res.chapterIds[i] ?? ch.id]));
      const withIds = (d: CourseDraft): CourseDraft => ({
        ...d,
        chapters: d.chapters.map((ch) => ({ ...ch, id: idOf.get(ch.uid) ?? ch.id })),
      });
      // what the save removed is gone from the server, files included, so there
      // is nothing to go back to
      const sentFiles = new Set([...sent.chapters.map((ch) => ch.media?.url), sent.cover]);
      const sentIds = new Set(kept.map((ch) => ch.id));
      const gone =
        (isPicture(saved.cover) && !sentFiles.has(saved.cover)) ||
        saved.chapters.some((ch) => !sentIds.has(ch.id) || (ch.media && !sentFiles.has(ch.media.url)));
      if (gone) history.clear();
      else history.everywhere((chs) => chs.map((ch) => ({ ...ch, id: idOf.get(ch.uid) ?? ch.id })));
      setDraft(withIds);
      setSaved(withIds(sent));
      for (const ch of kept) if (ch.media) fresh.current.delete(ch.media.url);
      fresh.current.delete(sent.cover);
    }
    if (bank.dirty && !(await bank.save())) {
      go("test");
      return false;
    }
    return true;
  }

  async function save() {
    setBusy("save");
    const ok = await saveAll();
    setBusy(null);
    if (!ok) return;
    notify(tt("Saved", "บันทึกแล้ว"));
    router.refresh();
  }

  /** Publishing takes what is on screen; hiding or archiving leaves edits as they are. */
  async function setStatus(status: AdminCourseRow["status"]) {
    if (status === "PUBLISHED" && !chapters.length) {
      refuse("chapters", tt("Add at least one chapter before publishing.", "เพิ่มบทเรียนอย่างน้อย 1 บทก่อนเผยแพร่"));
      return;
    }
    setBusy(status === "PUBLISHED" ? "publish" : "status");
    if (status === "PUBLISHED" && dirty && !(await saveAll())) return setBusy(null);
    const was = course.status;
    const res = await undoable(
      () => setCourseStatus({ courseId: course.id, status }),
      () => setCourseStatus({ courseId: course.id, status: was }),
    )().catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      setError(
        res
          ? tt(res.error.en, res.error.th)
          : tt("Could not change it. Please try again.", "เปลี่ยนไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"),
      );
      return;
    }
    report(res);
    router.refresh();
  }

  // Ctrl+Z and Ctrl+Shift+Z (or Ctrl+Y) over the whole course, from inside a
  // field too. Shorts and documents are saved one by one and have the undo every
  // admin screen has, and so does publishing when it is the latest thing done.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const again = (e.ctrlKey || e.metaKey) && !e.altKey && (e.shiftKey ? e.code === "KeyZ" : e.code === "KeyY");
    if (!again && !isUndoKey(e)) return;
    if (busy || section === "shorts" || section === "documents") return;
    if (document.querySelector("[role=dialog]")) return;
    if (again ? !history.canRedo : !history.canUndo || latestAt() > history.changedAt()) return;
    e.preventDefault();
    if (again) history.redo();
    else history.undo();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /* ------------------------------------------------------- what is missing */

  const chapters = draft.chapters.filter((ch) => !isBlankChapter(ch));
  const empty = chapters.filter((ch) =>
    !ch.media && !ch.upload && !(ch.kind === "PDF" && (ch.bodyEn.trim() || ch.bodyTh.trim())),
  ).length;
  const shorts = media.shorts.filter((s) => s.courseId === course.id).length;
  const documents = media.documents.filter((d) => d.courseId === course.id).length;
  const questions = bank.rows === null ? course.questionCount : bank.count;
  const checks: Readiness[] = [
    {
      key: "names",
      done: Boolean(draft.titleTh.trim() && draft.titleEn.trim() && !hasThai(draft.titleEn)),
      text: tt("A name in Thai and English", "มีชื่อทั้งไทยและอังกฤษ"),
      section: "details",
    },
    {
      key: "target",
      done: Boolean(draft.competencyId && draft.level),
      text: tt("A competency and a level, so it gets assigned", "ระบุสมรรถนะและระดับ เพื่อให้ระบบมอบหมายได้"),
      section: "details",
    },
    {
      key: "chapters",
      done: chapters.length > 0,
      text: chapters.length
        ? tt(`${chapters.length} chapters`, `มีบทเรียน ${chapters.length} บท`)
        : tt("At least one chapter", "มีบทเรียนอย่างน้อย 1 บท"),
      section: "chapters",
    },
    {
      key: "files",
      done: chapters.length > 0 && empty === 0,
      text: empty
        ? tt(`${empty} chapters have nothing in them yet`, `ยังไม่มีเนื้อหา ${empty} บท`)
        : tt("Every chapter has its content", "มีเนื้อหาครบทุกบท"),
      section: "chapters",
    },
    {
      key: "test",
      done: questions >= PAPER_SIZE,
      text: questions
        ? tt(`${questions} test questions (a full test has ${PAPER_SIZE})`, `มีข้อสอบ ${questions} ข้อ (เต็มชุด ${PAPER_SIZE} ข้อ)`)
        : tt("Test questions", "มีข้อสอบ"),
      section: "test",
    },
  ];
  /** the course's videos, chapters first, for a cover taken from one of them */
  const clips = [
    ...chapters.flatMap((ch) =>
      ch.kind === "VIDEO" && ch.media ? [{ url: ch.media.url, title: (lang === "th" && ch.titleTh) || ch.titleEn }] : [],
    ),
    ...media.shorts.flatMap((s) =>
      s.courseId === course.id ? [{ url: s.videoUrl, title: `Shorts: ${(lang === "th" && s.titleTh) || s.titleEn}` }] : [],
    ),
  ];
  const missing = (s: CourseSection) => checks.some((c) => c.section === s && !c.done);

  const nav: { key: CourseSection; label: string; icon: LucideIcon; count?: number }[] = [
    { key: "details", label: tt("Details", "รายละเอียด"), icon: Info },
    { key: "chapters", label: tt("Chapters", "บทเรียน"), icon: ListVideo, count: chapters.length },
    { key: "test", label: tt("Test questions", "คลังข้อสอบ"), icon: ClipboardCheck, count: questions },
    { key: "shorts", label: "Shorts", icon: Clapperboard, count: shorts },
    { key: "documents", label: tt("Documents", "เอกสาร"), icon: FileText, count: documents },
  ];

  const isDraft = course.status === "DRAFT";
  const locked = busy !== null;
  const home = { id: course.id, title: title || course.titleEn, competencyId: course.competencyId };
  const statusText =
    course.status === "PUBLISHED"
      ? t("status.published")
      : isDraft
        ? t("status.draft")
        : tt("Archived", "เก็บเข้าคลัง");

  return (
    <div className="mx-auto max-w-[1280px]">
      {/* ------------------------------------------------ always in reach */}
      <div className="sticky top-14 z-20 border-b border-line/70 bg-white max-lg:top-[60px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-10">
          <BackLink
            bare
            href="/admin/lms"
            className="-ml-2 grid size-9 shrink-0 place-items-center rounded-full text-ink transition-colors hover:bg-surface max-lg:size-11"
          >
            <ArrowLeft size={19} />
          </BackLink>
          <div className="min-w-0 flex-1 max-sm:basis-[60%]">
            <h1 className="truncate text-lg font-bold leading-snug text-ink">
              {title || tt("Untitled course", "คอร์สที่ยังไม่มีชื่อ")}
            </h1>
            <p role="status" className="truncate text-xs text-muted">
              {statusText} ·{" "}
              {uploading
                ? tt(`Uploading ${uploading} files…`, `กำลังอัปโหลด ${uploading} ไฟล์…`)
                : busy === "save" || busy === "publish"
                  ? tt("Saving…", "กำลังบันทึก…")
                  : dirty
                    ? tt("Not saved yet", "มีการแก้ไขที่ยังไม่ได้บันทึก")
                    : tt("All changes saved", "บันทึกครบแล้ว")}
            </p>
          </div>
          <div className="flex items-center gap-2 max-sm:w-full">
            {(
              [
                [Undo2, tt("Undo", "เลิกทำ"), "Ctrl+Z", history.canUndo, history.undo],
                [Redo2, tt("Redo", "ทำซ้ำ"), "Ctrl+Shift+Z", history.canRedo, history.redo],
              ] as const
            ).map(([Icon, name, key, can, run]) => (
              <button
                key={key}
                type="button"
                aria-label={name}
                title={`${name} (${key})`}
                disabled={locked || !can}
                onClick={run}
                className="grid size-10 shrink-0 place-items-center rounded-full text-ink transition-[background-color,opacity,transform] hover:bg-surface active:scale-95 disabled:pointer-events-none disabled:opacity-30 max-lg:size-11"
              >
                <Icon size={18} />
              </button>
            ))}
            <Button
              variant={isDraft ? "outline" : "primary"}
              className="max-sm:flex-1"
              disabled={locked || !dirty || uploading > 0}
              onClick={() => void save()}
            >
              {busy === "save" ? tt("Saving…", "กำลังบันทึก…") : t("action.save")}
            </Button>
            {isDraft ? (
              <Button
                className="max-sm:flex-1"
                disabled={locked || uploading > 0}
                onClick={() => void setStatus("PUBLISHED")}
              >
                {busy === "publish" ? tt("Publishing…", "กำลังเผยแพร่…") : tt("Publish", "เผยแพร่")}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-x-10 px-4 pt-3 sm:px-6 lg:grid-cols-[212px_minmax(0,1fr)] lg:px-10 lg:pt-7">
        {/* ---------------------------------------------------- sections */}
        <div className="min-w-0 lg:sticky lg:top-[148px] lg:self-start">
          <div
            className="hidden aspect-video w-full items-end rounded-xl p-3 text-white lg:flex"
            style={coverStyle(draft.cover)}
          >
            {isPicture(draft.cover) ? null : <p className="line-clamp-2 text-sm font-bold leading-snug">{title}</p>}
          </div>
          <nav
            ref={rail}
            aria-label={tt("Parts of the course", "ส่วนต่าง ๆ ของคอร์ส")}
            className="relative flex gap-1 overflow-x-auto [scrollbar-width:none] max-lg:-mx-4 max-lg:border-b max-lg:border-line/70 max-lg:px-4 max-lg:pb-2 sm:max-lg:-mx-6 sm:max-lg:px-6 lg:mt-4 lg:flex-col"
          >
            {nav.map(({ key, label, icon: Icon, count }) => {
              const on = section === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-current={on ? "page" : undefined}
                  onClick={() => go(key)}
                  className={cn(
                    "flex h-11 shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand",
                    on ? "bg-brand-tint font-bold text-brand" : "font-medium text-ink hover:bg-surface",
                  )}
                >
                  <Icon size={18} className="shrink-0" />
                  <span className="lg:flex-1">{label}</span>
                  {count !== undefined ? (
                    <span
                      className={cn(
                        "tabular-nums",
                        on ? "text-brand" : missing(key) ? "font-bold text-[#9a5b00]" : "text-muted",
                      )}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        {/* -------------------------------------------------- the section */}
        <div className="min-w-0 pt-5 lg:pt-0">
          {error ? (
            <p
              role="alert"
              className="mb-5 flex items-start gap-2 rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-ink"
            >
              <TriangleAlert size={17} className="mt-0.5 shrink-0 text-accent" />
              {error}
            </p>
          ) : null}
          <SmoothPanel swapKey={section}>
            <h2 className="mb-4 text-xl font-bold text-ink">{nav.find((n) => n.key === section)!.label}</h2>
            {section === "details" ? (
              <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_272px]">
                <CourseDetails
                  draft={draft}
                  onChange={patch}
                  data={data}
                  selfId={course.id}
                  clips={clips}
                  remember={(url) => fresh.current.add(url)}
                />
                <div className="space-y-5 xl:sticky xl:top-[148px]">
                  <Card className="p-4">
                    <label htmlFor="course-visibility" className="text-sm font-bold text-ink">
                      {tt("Who can see it", "การมองเห็น")}
                    </label>
                    <Select
                      id="course-visibility"
                      className="mt-2"
                      value={course.status}
                      disabled={locked || uploading > 0}
                      onChange={(e) => void setStatus(e.target.value as AdminCourseRow["status"])}
                    >
                      <option value="DRAFT">{tt("Draft, administrators only", "ฉบับร่าง เห็นเฉพาะผู้ดูแล")}</option>
                      <option value="PUBLISHED">{tt("Published to staff", "เผยแพร่ให้พนักงาน")}</option>
                      <option value="ARCHIVED">{tt("Archived, no new learners", "เก็บเข้าคลัง ไม่รับผู้เรียนใหม่")}</option>
                    </Select>
                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line/70 pt-3 text-sm">
                      <div>
                        <dt className="text-xs text-muted">{tt("Enrolled", "ผู้ลงทะเบียน")}</dt>
                        <dd className="font-bold tabular-nums text-ink">{course.enrolledCount}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">{tt("Finished", "เรียนจบแล้ว")}</dt>
                        <dd className="font-bold tabular-nums text-ink">{course.completedCount}</dd>
                      </div>
                    </dl>
                  </Card>
                  <Card className="p-4">
                    <p className="text-sm font-bold text-ink">
                      {tt("Ready for learners", "ความพร้อมของคอร์ส")}{" "}
                      <span className="font-medium tabular-nums text-muted">
                        {checks.filter((c) => c.done).length}/{checks.length}
                      </span>
                    </p>
                    <ul className="mt-2">
                      {checks.map((c) => (
                        <li key={c.key}>
                          <button
                            type="button"
                            onClick={() => go(c.section)}
                            className="flex w-full items-start gap-2.5 rounded-lg px-1 py-1.5 text-left text-sm text-ink hover:bg-surface max-lg:min-h-11 max-lg:items-center"
                          >
                            <span
                              className={cn(
                                "mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full max-lg:mt-0",
                                c.done ? "bg-success text-white" : "border-2 border-dashed border-line-2",
                              )}
                            >
                              {c.done ? <Check size={12} strokeWidth={3} /> : null}
                            </span>
                            <span className={c.done ? "text-muted" : undefined}>{c.text}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </Card>
                </div>
              </div>
            ) : section === "chapters" ? (
              <div className="space-y-4">
                <ChapterEditor
                  chapters={draft.chapters}
                  update={updateChapters}
                  uploader={uploader}
                  takeIncoming={() => takeFiles(course.id)}
                />
                {draft.chapters.length ? (
                  <p className="text-sm leading-relaxed text-muted">
                    {tt(
                      "Reordering keeps what people have finished. Removing a chapter removes their progress in it.",
                      "สลับลำดับได้โดยไม่กระทบบทที่ผู้เรียนเรียนจบแล้ว แต่ถ้าลบบทใด ความคืบหน้าของบทนั้นจะหายไปด้วย",
                    )}
                  </p>
                ) : null}
              </div>
            ) : section === "test" ? (
              <>
                <p className="-mt-2 mb-4 max-w-[60ch] text-sm leading-relaxed text-muted">
                  {tt(
                    `The pre-test and the post-test each draw up to ${PAPER_SIZE} questions from here, in a different order.`,
                    `แบบทดสอบก่อนและหลังเรียนสุ่มจากคลังนี้ครั้งละไม่เกิน ${PAPER_SIZE} ข้อ และสลับลำดับต่างกัน`,
                  )}
                </p>
                <QuestionBankPanel bank={bank} />
              </>
            ) : section === "shorts" ? (
              <ShortsAdmin data={media} course={home} />
            ) : (
              <DocumentsAdmin data={media} course={home} />
            )}
          </SmoothPanel>
        </div>
      </div>

      <Modal
        open={leavingTo !== null}
        onClose={() => setLeavingTo(null)}
        title={tt("Leave without saving?", "ออกโดยไม่บันทึกใช่ไหม")}
        width="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                const to = leavingTo;
                setLeavingTo(null);
                if (to?.back) goBack(to.href);
                else if (to) router.push(to.href);
              }}
            >
              {tt("Leave without saving", "ออกโดยไม่บันทึก")}
            </Button>
            <Button onClick={() => setLeavingTo(null)}>{tt("Keep editing", "แก้ไขต่อ")}</Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          {uploading
            ? tt("Files are still uploading. Leaving stops them.", "ยังอัปโหลดไฟล์ไม่เสร็จ ถ้าออกตอนนี้การอัปโหลดจะหยุด")
            : tt("What you changed in this course will be lost.", "สิ่งที่แก้ไขไว้ในคอร์สนี้จะหายไป")}
        </p>
      </Modal>
    </div>
  );
}
