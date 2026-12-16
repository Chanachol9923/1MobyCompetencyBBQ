"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  ListVideo,
  Loader2,
  Lock,
  Sparkles,
} from "lucide-react";
import { Button, Card, IconSwap, PageHeading, Progress, Tabs } from "@/components/ui";
import { BackLink } from "@/components/ui/BackLink";
import { CertificateViewer } from "@/components/learning/Certificate";
import { CertificateScene } from "@/components/learning/CertificateScene";
import type { CertificateData } from "@/components/learning/certificate-art";
import { AiStudyPanel, type AiPanelHandle } from "@/components/learning/AiStudyPanel";
import { ChapterContent, TranscriptList } from "@/components/learning/ChapterContent";
import { DocumentPanel } from "@/components/learning/DocumentPanel";
import type { LessonPlace, PlaceRequest, Whereabouts } from "@/components/learning/lesson-place";
import { findQuote } from "@/components/learning/quote-match";
import { ReviewList, useReviewNotes, type ReviewNote } from "@/components/learning/ReviewList";
import { Syllabus, type LessonItem } from "@/components/learning/Syllabus";
import {
  CourseTestModal,
  TestResultPanel,
} from "@/components/learning/CourseTest";
import type { DocumentCard, ShortCard } from "@/components/learning/media-types";
import type { TestVariant } from "@/components/learning/testEngine";
import {
  coverClass,
  PASS_MARK,
  pick,
} from "@/components/learning/model";
import { badgeNotice } from "@/components/profile/badge-notice";
import { useT } from "@/lib/i18n";
import { useJustBecame } from "@/lib/motion";
import { useUi } from "@/lib/ui-state";
import { useViewer } from "@/lib/viewer";
import { cn } from "@/lib/utils";
import type { PlayerView as PlayerData } from "@/server/learning";
import {
  completeChapterAction,
  type TestOutcome,
  type LmsError,
} from "../actions";

type PlayerProps = {
  view: PlayerData;
  shorts: ShortCard[];
  documents: DocumentCard[];
  /** what passing the post-test pays */
  postTestPoints: number;
};

export function PlayerView(props: PlayerProps) {
  return (
    <Suspense fallback={<PlayerFallback />}>
      <Player {...props} />
    </Suspense>
  );
}

function PlayerFallback() {
  const { tt } = useT();
  return (
    <div className="p-6 text-sm text-muted lg:p-10">
      {tt("Loading course…", "กำลังโหลดหลักสูตร…")}
    </div>
  );
}

/** A number out of the address, or null. */
const numberOf = (v: string | null | undefined) => (v && /^\d{1,6}$/.test(v) ? Number(v) : null);

/**
 * The course page: the lesson, and beside it the contents of the course and
 * the study assistant.
 *
 * One thing is open at a time, a chapter, a document or the post-test, and the
 * address says which (`?chapter=`, `?doc=`, `?test=1`). Choosing from the
 * contents replaces the address. Following a citation to something else adds to
 * it, so going back returns to where the learner was.
 *
 * Chapter completion, the two tests and the certificate are all server actions;
 * this component holds nothing but which chapter is open and which modal is up.
 * A chapter the learner just finished is shown as done immediately and then
 * confirmed by `router.refresh()`, so the optimistic tick and the database
 * agree within one round trip rather than diverging the way a `localStorage`
 * copy used to.
 */
function Player({ view, shorts, documents, postTestPoints }: PlayerProps) {
  const { t, tt, lang } = useT();
  const router = useRouter();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();

  const courseTitle = pick(lang, view.titleEn, view.titleTh);
  const chapters = view.chapters;

  const [testOpen, setTestOpen] = useState<TestVariant | null>(null);
  /** chapters this visit finished, so the tick does not wait for the refresh */
  const [justDone, setJustDone] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<LmsError | null>(null);

  const isDone = useCallback(
    (id: string) => justDone.includes(id) || Boolean(chapters.find((c) => c.id === id)?.done),
    [justDone, chapters],
  );

  const doneCount = chapters.filter((c) => isDone(c.id)).length;
  const progress = chapters.length
    ? Math.round((doneCount / chapters.length) * 100)
    : 0;
  const allDone = chapters.length > 0 && doneCount === chapters.length;

  /* -------------------------------------------------------- what is open */

  // the first chapter still to do, decided once: finishing it must not move the page on by itself
  const [firstOpen] = useState(() => (chapters.find((c) => !c.done) ?? chapters[0])?.id ?? "");
  const wantedDoc = documents.find((d) => d.id === search?.get("doc"));
  const item: LessonItem = wantedDoc
    ? { kind: "document", id: wantedDoc.id }
    : search?.get("test")
      ? { kind: "test" }
      : { kind: "chapter", id: search?.get("chapter") ?? firstOpen };
  // the chapter stays the one last studied while a document or the test is open
  const lastChapter = useRef(firstOpen);
  const openChapter = item.kind === "chapter" ? chapters.find((c) => c.id === item.id) : undefined;
  if (openChapter) lastChapter.current = openChapter.id;
  const chapter = openChapter ?? chapters.find((c) => c.id === lastChapter.current) ?? chapters[0];

  // a place asked for in the address, then those asked for on the page
  const [place, setPlace] = useState<PlaceRequest | null>(() => {
    const sec = numberOf(search?.get("t"));
    const page = numberOf(search?.get("page"));
    if (sec === null && page === null) return null;
    return { chapterId: search?.get("chapter"), documentId: search?.get("doc"), sec, page, n: 1 };
  });
  const here = useRef<Whereabouts>({});
  const stage = useRef<HTMLDivElement>(null);
  const ai = useRef<AiPanelHandle>(null);
  const [side, setSide] = useState<"contents" | "ai">("contents");

  const openItem = useCallback((next: LessonItem, how: "replace" | "push" = "replace") => {
    const q = new URLSearchParams(
      next.kind === "test" ? { test: "1" } : next.kind === "document" ? { doc: next.id } : { chapter: next.id },
    );
    here.current = {};
    window.history[how === "push" ? "pushState" : "replaceState"](null, "", `?${q}`);
  }, []);

  /** Bring the lesson into view when it has been scrolled away. */
  const showStage = useCallback(() => {
    const top = stage.current?.getBoundingClientRect().top ?? 0;
    if (top < 60 || top > window.innerHeight * 0.5) {
      window.scrollTo({ top: Math.max(0, window.scrollY + top - 72), behavior: "smooth" });
    }
  }, []);

  const pickItem = (next: LessonItem) => {
    setPlace(null);
    openItem(next);
    showStage();
  };

  const itemId = item.kind === "test" ? "" : item.id;
  const goTo = useCallback(
    (to: LessonPlace) => {
      setPlace((prev) => ({ ...to, n: (prev?.n ?? 0) + 1 }));
      const id = to.documentId ?? to.chapterId;
      if (id && id !== itemId) openItem({ kind: to.documentId ? "document" : "chapter", id }, "push");
      // the chapter's own summary, further down, is where words without a moment or page stand
      const inSummary =
        !to.documentId && to.sec == null && to.page == null && chapters.find((c) => c.id === to.chapterId)?.kind === "VIDEO";
      if (inSummary) window.setTimeout(() => document.getElementById("lesson-summary")?.scrollIntoView({ block: "center", behavior: "smooth" }), 120);
      else showStage();
    },
    [itemId, openItem, showStage, chapters],
  );

  const askAbout = (text: string) => {
    setSide("ai");
    ai.current?.ask(tt(`Explain this part: "${text}"`, `อธิบายตรงนี้ให้หน่อย "${text}"`));
  };

  const chapterIndex = chapter
    ? chapters.findIndex((c) => c.id === chapter.id)
    : -1;
  const chapterDone = chapter ? isDone(chapter.id) : false;
  // finishing a chapter is acknowledged once, as it happens — not every time
  // a finished chapter is opened again
  const justFinished = useJustBecame(chapterDone, chapter?.id);
  const nextChapter = chapters[chapterIndex + 1];

  const errorText = (code: LmsError) =>
    ({
      not_authorised: tt(
        "Sign in again to record your progress.",
        "กรุณาเข้าสู่ระบบอีกครั้งเพื่อบันทึกความคืบหน้า",
      ),
      invalid: tt("That could not be recorded.", "ไม่สามารถบันทึกรายการนี้ได้"),
      not_found: tt(
        "This course is no longer published.",
        "หลักสูตรนี้ไม่ได้เผยแพร่แล้ว",
      ),
      not_complete: tt(
        "Finish every chapter before taking the post-test.",
        "กรุณาเรียนให้ครบทุกบทก่อนทำแบบทดสอบหลังเรียน",
      ),
      pretest_required: tt(
        "Take the pre-test first — the chapters open once it is done.",
        "กรุณาทำแบบทดสอบก่อนเรียนก่อน บทเรียนจะเปิดเมื่อทำเสร็จ",
      ),
      pretest_taken: tt(
        "The pre-test has already been taken — it counts once, as your starting point.",
        "ทำแบบทดสอบก่อนเรียนไปแล้ว ระบบนับครั้งแรกเป็นคะแนนตั้งต้นเพียงครั้งเดียว",
      ),
      paper_changed: tt(
        "The test was updated while you had it open — open it again to get the current questions.",
        "แบบทดสอบถูกแก้ไขระหว่างที่คุณเปิดอยู่ กรุณาเปิดใหม่อีกครั้งเพื่อรับชุดคำถามล่าสุด",
      ),
      prerequisites: tt(
        "Complete the courses this one builds on first.",
        "กรุณาเรียนคอร์สที่ต้องเรียนก่อนให้จบก่อน",
      ),
    })[code];

  /* ----------------------------------------------------- chapter progress */

  const completeChapter = useCallback(
    (chapterId: string) => {
      if (isDone(chapterId) || pending) return;
      setError(null);
      startTransition(async () => {
        const result = await completeChapterAction({
          slug: view.slug,
          chapterId,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setJustDone((prev) =>
          prev.includes(chapterId) ? prev : [...prev, chapterId],
        );
        const data = result.data;
        if (data.courseComplete) {
          const goal = data.goals[0];
          setMessage(
            (goal
              ? tt(
                  `Course complete${data.pointsAwarded ? ` +${data.pointsAwarded} points` : ""} — your development goal “${goal.nameEn}” is now done`,
                  `เรียนจบหลักสูตร${data.pointsAwarded ? ` +${data.pointsAwarded} คะแนน` : ""} เป้าหมายพัฒนา “${goal.nameTh ?? goal.nameEn}” เสร็จสิ้นแล้ว`,
                )
              : tt(
                  `Course complete${data.pointsAwarded ? ` +${data.pointsAwarded} points` : ""} — take the post-test to earn your certificate`,
                  `เรียนจบหลักสูตร${data.pointsAwarded ? ` +${data.pointsAwarded} คะแนน` : ""} ทำแบบทดสอบหลังเรียนเพื่อรับใบรับรอง`,
                )) + badgeNotice(data.badges, tt),
          );
        } else {
          setMessage(
            tt(
              `Chapter complete${data.pointsAwarded ? ` +${data.pointsAwarded} points` : ""} — ${data.progress}% of ${courseTitle}`,
              `เรียนจบบทเรียน${data.pointsAwarded ? ` +${data.pointsAwarded} คะแนน` : ""} — ${data.progress}% ของ ${courseTitle}`,
            ),
          );
        }
        router.refresh();
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isDone, pending, view.slug, courseTitle, tt, router],
  );

  /* ------------------------------------------------------ the certificate */

  const viewer = useViewer();
  /** one that was earned just now, shown with the scene */
  const [award, setAward] = useState<CertificateData | null>(null);
  const [viewing, setViewing] = useState(false);
  const passed = (view.postScore ?? 0) >= PASS_MARK;
  /** what the assistant marked after a failed post-test */
  const [notes, keepNotes] = useReviewNotes(view.courseId, passed);
  const toReview = useMemo(() => new Set(notes.map((n) => n.spot.documentId ?? n.spot.chapterId)), [notes]);
  const certificateOf = (c: { code: string; score: number | null; issuedAt: string }): CertificateData => ({
    recipient: viewer.employeeName ?? viewer.name,
    subject: courseTitle,
    kind: "COURSE",
    code: c.code,
    issuedAt: c.issuedAt,
    score: c.score,
    lang,
  });

  /* ------------------------------------------------------------ the tests */

  /** The server has graded and recorded the paper; say what it means. */
  const testRecorded = (variant: TestVariant, data: TestOutcome, review: ReviewNote[]) => {
    setError(null);
    const score = data.score;
    if (variant === "pre") {
      setMessage(
        tt(
          `Pre-test recorded — ${score}%${data.pointsAwarded ? ` +${data.pointsAwarded} points` : ""}`,
          `บันทึกคะแนนก่อนเรียนแล้ว — ${score}%${data.pointsAwarded ? ` +${data.pointsAwarded} คะแนน` : ""}`,
        ),
      );
    } else if (!data.passed) {
      keepNotes(review);
      setMessage(
        tt(
          `Post-test ${score}% — pass mark is ${PASS_MARK}%. Review and retake.`,
          `คะแนนหลังเรียน ${score}% เกณฑ์ผ่านคือ ${PASS_MARK}% กรุณาทบทวนแล้วทำใหม่`,
        ),
      );
    } else if (data.certificateIssued) {
      keepNotes([]);
      // the score lands in the test window first, then the certificate takes over
      window.setTimeout(
        () => setAward(certificateOf({ code: data.certificateCode ?? "", score, issuedAt: new Date().toISOString() })),
        1300,
      );
      setMessage(
        tt(
          `Passed ${score}% — certificate ${data.certificateCode} issued${data.pointsAwarded ? `, +${data.pointsAwarded} points` : ""}`,
          `ผ่าน ${score}% ระบบออกใบรับรองเลขที่ ${data.certificateCode} ให้แล้ว${data.pointsAwarded ? ` +${data.pointsAwarded} คะแนน` : ""}`,
        ) + badgeNotice(data.badges, tt),
      );
    } else {
      setMessage(
        tt(
          `Post-test passed — ${score}%. Your certificate was already issued.`,
          `ผ่านแบบทดสอบหลังเรียนแล้ว — ${score}% ระบบเคยออกใบรับรองให้คุณไปแล้ว`,
        ),
      );
    }
    router.refresh();
  };

  /* -------------------------------------------------------------- render */

  const backLink = <BackLink href="/lms" className="mb-3" />;

  // progress and problems go to the app-wide toast, like everywhere else
  const { notify } = useUi();
  useEffect(() => {
    if (error === null) return;
    notify(errorText(error), "error");
    setError(null);
    // errorText is recreated each render; the error value is the trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);
  useEffect(() => {
    if (!message) return;
    notify(message);
    setMessage(null);
  }, [message, notify]);
  const banner = null;

  if (!chapter) {
    return (
      <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
        {backLink}
        <PageHeading title={courseTitle} />
        <Card className="p-8 text-center text-sm text-muted">
          {tt("This course has no chapters yet", "หลักสูตรนี้ยังไม่มีบทเรียน")}
        </Card>
      </div>
    );
  }

  /* --------------------------------------------------- prerequisite lock */

  /* Courses build on each other: until the ones this course requires are
     completed, the page lists them in place of the pre-test. The server
     refuses the paper and the chapters too; someone already part-way through
     never sees this (the lock is empty for them). */
  if (view.lock?.locked) {
    return (
      <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
        {backLink}
        <PageHeading title={t("nav.lms")} />
        <Card className="overflow-hidden">
          <div className={cn("h-2 w-full bg-gradient-to-r", coverClass(view.cover))} />
          <div className="p-6 lg:p-8">
            <span className="grid size-12 place-items-center rounded-xl bg-surface text-muted">
              <Lock size={24} />
            </span>
            <h2 className="mt-4 text-2xl font-medium tracking-tight text-ink">{courseTitle}</h2>
            <p className="mt-2 max-w-[62ch] text-sm font-light text-muted">
              {tt(
                "This course builds on others, so it opens once you have completed the courses below. Finish them in order and the content follows on.",
                "หลักสูตรนี้ต่อยอดจากคอร์สอื่น จึงจะเปิดให้เรียนเมื่อคุณเรียนคอร์สด้านล่างจบแล้ว เรียนตามลำดับเพื่อให้เนื้อหาต่อเนื่องกัน",
              )}
            </p>
            <ul className="mt-5 space-y-2">
              {view.lock.required.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/lms/${r.slug}`}
                    className="flex items-center gap-3 rounded-lg border border-line p-3 transition-colors hover:border-brand"
                  >
                    {r.complete ? (
                      <CheckCircle2 size={18} className="shrink-0 text-success" />
                    ) : (
                      <Lock size={18} className="shrink-0 text-muted" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">
                        {pick(lang, r.titleEn, r.titleTh)}
                      </span>
                      <span className="mt-1.5 flex items-center gap-2">
                        <Progress value={r.progress} tone={r.complete ? "success" : "brand"} className="flex-1" />
                        <span className="w-16 shrink-0 text-right text-[11px] text-muted">
                          {r.complete ? tt("Completed", "เรียนจบแล้ว") : `${r.progress}%`}
                        </span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {view.lock.missing[0] ? (
              <div className="mt-6">
                <Link href={`/lms/${view.lock.missing[0].slug}`}>
                  <Button>
                    {view.lock.missing[0].progress > 0
                      ? tt("Continue the first course", "เรียนคอร์สแรกต่อ")
                      : tt("Start the first course", "เริ่มเรียนคอร์สแรก")}
                  </Button>
                </Link>
              </div>
            ) : null}
          </div>
        </Card>
      </div>
    );
  }

  /* ------------------------------------------------- pre-test gate screen */

  /* The gate stands until the learner has a pre-test score. It cannot be
     skipped; the server refuses chapter progress without it too. Someone who
     was already part-way through before it was required carries on. */
  const settled = view.preScore !== null || progress > 0;
  if (!settled || testOpen === "pre") {
    return (
      <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
        {backLink}
        <PageHeading title={t("nav.lms")} />
        {banner}
        <Card className="overflow-hidden">
          <div
            className={cn(
              "h-2 w-full bg-gradient-to-r",
              coverClass(view.cover),
            )}
          />
          <div className="p-6 lg:p-8">
            <span className="grid size-12 place-items-center rounded-xl bg-brand-tint text-brand">
              <ClipboardList size={24} />
            </span>
            <h2 className="mt-4 text-2xl font-medium tracking-tight text-ink">
              {tt("Pre-test", "แบบทดสอบก่อนเรียน")} — {courseTitle}
            </h2>
            <p className="mt-2 max-w-[62ch] text-sm font-light text-muted">
              {tt(
                "Before chapter 1 opens, take a short multiple-choice pre-test. It records where you are starting from, so the post-test can show how far you moved. It is required, and it counts once — there is no pass mark, just answer honestly.",
                "ก่อนเปิดบทเรียนที่ 1 ต้องทำแบบทดสอบก่อนเรียนแบบปรนัยสั้น ๆ เพื่อบันทึกจุดเริ่มต้นของคุณ แบบทดสอบหลังเรียนจะได้แสดงพัฒนาการได้ แบบทดสอบนี้ทำได้ครั้งเดียวและไม่มีเกณฑ์ผ่าน ตอบตามที่รู้จริงได้เลย",
              )}
            </p>
            <ul className="mt-4 space-y-1.5 text-sm text-muted">
              <li className="flex items-center gap-2">
                <Check size={14} className="text-success" />
                {tt(
                  "Questions are generated from this course's chapters",
                  "คำถามถูกสร้างจากบทเรียนของหลักสูตรนี้",
                )}
              </li>
              <li className="flex items-center gap-2">
                <Check size={14} className="text-success" />
                {tt(
                  `Pass mark for the post-test is ${PASS_MARK}%`,
                  `เกณฑ์ผ่านของแบบทดสอบหลังเรียนคือ ${PASS_MARK}%`,
                )}
              </li>
              <li className="flex items-center gap-2">
                <Check size={14} className="text-success" />
                {tt(
                  "Passing the post-test issues your certificate automatically",
                  "เมื่อผ่านแบบทดสอบหลังเรียน ระบบจะออกใบรับรองให้อัตโนมัติ",
                )}
              </li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={() => setTestOpen("pre")}>
                <ClipboardCheck size={16} />{" "}
                {tt("Start pre-test", "เริ่มทำแบบทดสอบก่อนเรียน")}
              </Button>
            </div>
          </div>
        </Card>

        <CourseTestModal
          open={testOpen === "pre"}
          onClose={() => setTestOpen(null)}
          title={courseTitle}
          slug={view.slug}
          variant="pre"
          onRecorded={(data, review) => testRecorded("pre", data, review)}
          onError={setError}
        />
      </div>
    );
  }

  /* ------------------------------------------------------------- player */

  const summary = pick(
    lang,
    chapter.summaryEn ?? chapter.titleEn,
    chapter.summaryTh,
  );
  const bullets =
    lang === "th" && chapter.bulletsTh.length
      ? chapter.bulletsTh
      : chapter.bulletsEn;

  const openDoc = item.kind === "document" ? wantedDoc! : null;
  const quote = item.kind === "chapter" && place?.chapterId === chapter.id ? (place.quote ?? null) : null;
  /** the line of the summary that was cited, when the video has no moment for it */
  const marked = (text: string) => {
    const at = quote && place?.sec == null ? findQuote(text, quote) : null;
    return at ? (
      <>
        {text.slice(0, at[0])}
        <mark key={place?.n} className="marker-text">
          {text.slice(at[0], at[1])}
        </mark>
        {text.slice(at[1])}
      </>
    ) : (
      text
    );
  };
  const title =
    item.kind === "test"
      ? tt("Post-test and certificate", "แบบทดสอบหลังเรียนและใบรับรอง")
      : openDoc
        ? pick(lang, openDoc.titleEn, openDoc.titleTh)
        : pick(lang, chapter.titleEn, chapter.titleTh);
  const placeHere =
    place && (openDoc ? place.documentId === openDoc.id : !place.documentId && place.chapterId === chapter.id) ? place : null;
  // a written document is its own summary
  const summed = item.kind === "chapter" && (chapter.kind === "VIDEO" || Boolean(chapter.mediaUrl)) && (bullets.length > 0 || chapter.summaryEn);

  return (
    <div className="mx-auto max-w-[1560px] px-4 pb-6 pt-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <BackLink href="/lms" className="shrink-0" />
        <span aria-hidden className="h-4 w-px shrink-0 bg-line" />
        <p className="min-w-0 truncate text-sm font-medium text-ink">{courseTitle}</p>
      </div>

      {/* Wide: the lesson on the left, the contents and the assistant beside it.
          On a phone the same parts follow one another, the assistant right
          under the lesson it talks about. */}
      <div className="mt-3 flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-6">
        <div className="max-lg:contents">
          <div
            ref={stage}
            className={cn(
              "min-w-0 max-lg:order-1",
              // the video stays in sight on a phone while the chat or the transcript is read
              item.kind === "chapter" && chapter.kind === "VIDEO" && "max-lg:sticky max-lg:top-[60px] max-lg:z-20 max-lg:-mx-4 max-lg:bg-white sm:max-lg:mx-0",
            )}
          >
            {item.kind === "test" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="text-balance text-xl font-bold leading-snug tracking-tight text-ink sm:text-2xl">{title}</h1>
                  <Button variant="outline" onClick={() => pickItem({ kind: "chapter", id: chapter.id })}>
                    <ArrowLeft size={16} /> {tt(`Chapter ${chapterIndex + 1}`, `กลับไปบทที่ ${chapterIndex + 1}`)}
                  </Button>
                </div>
                <ReviewList notes={notes} onGo={goTo} />
                <TestResultPanel pre={view.preScore} post={view.postScore} />
                <Card className="p-5 sm:p-6">
                  <p className="max-w-[62ch] text-[15px] leading-relaxed text-ink">
                    {allDone
                      ? tt(
                          `Score ${PASS_MARK}% or more and the system issues your certificate automatically${postTestPoints ? ` and awards ${postTestPoints} points` : ""}.`,
                          `ได้ ${PASS_MARK}% ขึ้นไป ระบบจะออกใบรับรองให้อัตโนมัติ${postTestPoints ? `พร้อมมอบ ${postTestPoints} คะแนน` : ""}`,
                        )
                      : tt(
                          `Finish the remaining ${chapters.length - doneCount} chapters and the test opens here.`,
                          `เรียนอีก ${chapters.length - doneCount} บทให้ครบ แบบทดสอบจะเปิดที่นี่`,
                        )}
                  </p>
                  {view.certificate ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-success">
                      <Award size={16} />
                      {tt(`Certificate ${view.certificate.code} issued`, `ออกใบรับรองเลขที่ ${view.certificate.code} แล้ว`)}
                    </p>
                  ) : null}
                  <div className="mt-4 flex flex-wrap gap-3">
                    {allDone ? (
                      <Button variant={passed ? "outline" : "primary"} disabled={pending} onClick={() => setTestOpen("post")}>
                        <ClipboardCheck size={16} />
                        {view.postScore !== null
                          ? tt("Retake the post-test", "ทำแบบทดสอบหลังเรียนอีกครั้ง")
                          : tt("Take the post-test", "ทำแบบทดสอบหลังเรียน")}
                      </Button>
                    ) : (
                      <Button onClick={() => pickItem({ kind: "chapter", id: (chapters.find((c) => !isDone(c.id)) ?? chapter).id })}>
                        {tt("Continue learning", "เรียนต่อ")} <ArrowRight size={16} />
                      </Button>
                    )}
                    {view.certificate ? (
                      <>
                        <Button onClick={() => setViewing(true)}>
                          <Award size={16} /> {tt("View certificate", "ดูใบรับรอง")}
                        </Button>
                        <CertificateViewer data={certificateOf(view.certificate)} open={viewing} onClose={() => setViewing(false)} />
                      </>
                    ) : null}
                  </div>
                </Card>
              </div>
            ) : openDoc ? (
              <DocumentPanel key={openDoc.id} doc={openDoc} place={placeHere} here={here} onAsk={askAbout} onFinished={() => router.refresh()} />
            ) : (
              <ChapterContent
                key={chapter.id}
                course={view}
                chapter={chapter}
                index={chapterIndex}
                complete={chapterDone}
                place={placeHere}
                here={here}
                onComplete={() => completeChapter(chapter.id)}
                onAsk={askAbout}
              />
            )}
          </div>

          {/* ------------------------------------- its name, and what is next */}
          <div className={cn("min-w-0 max-lg:order-2 lg:mt-4", item.kind === "test" && "hidden")}>
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
              <div className="min-w-0 flex-1 basis-64">
                <h1 className="text-balance text-xl font-bold leading-snug tracking-tight text-ink sm:text-2xl">{title}</h1>
                <p className="mt-1 text-sm text-muted">
                  {openDoc
                    ? tt(`Document · ${openDoc.pages} pages`, `เอกสาร · ${openDoc.pages} หน้า`)
                    : tt(
                        `Chapter ${chapterIndex + 1} of ${chapters.length} · ${chapter.minutes} min`,
                        `บทที่ ${chapterIndex + 1} จาก ${chapters.length} · ${chapter.minutes} นาที`,
                      )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {item.kind === "chapter" ? (
                  <>
                    <Button
                      variant="outline"
                      aria-label={tt("Previous chapter", "บทก่อนหน้า")}
                      onClick={() => pickItem({ kind: "chapter", id: chapters[chapterIndex - 1]!.id })}
                      disabled={chapterIndex <= 0}
                    >
                      <ArrowLeft size={16} />
                    </Button>
                    {chapterDone ? (
                      <>
                        <span
                          className={cn(
                            "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-success",
                            justFinished && "animate-success-ring bg-success/10",
                          )}
                        >
                          <CheckCircle2 size={17} className={cn(justFinished && "animate-celebrate")} /> {tt("Done", "เรียนจบแล้ว")}
                        </span>
                        <Button onClick={() => pickItem(nextChapter ? { kind: "chapter", id: nextChapter.id } : { kind: "test" })}>
                          {nextChapter ? tt("Next chapter", "บทถัดไป") : tt("Go to the post-test", "ไปทำแบบทดสอบหลังเรียน")}
                          <ArrowRight size={16} />
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button disabled={pending} onClick={() => completeChapter(chapter.id)}>
                          <IconSwap on={pending} whenOn={<Loader2 size={16} className="animate-spin" />} whenOff={<Check size={16} />} />
                          {tt("Mark as done", "เรียนจบบทนี้แล้ว")}
                        </Button>
                        <Button
                          variant="outline"
                          aria-label={tt("Next chapter", "บทถัดไป")}
                          disabled={!nextChapter}
                          onClick={() => nextChapter && pickItem({ kind: "chapter", id: nextChapter.id })}
                        >
                          <ArrowRight size={16} />
                        </Button>
                      </>
                    )}
                  </>
                ) : (
                  <Button variant="outline" onClick={() => pickItem({ kind: "chapter", id: chapter.id })}>
                    <ArrowLeft size={16} /> {tt(`Chapter ${chapterIndex + 1}`, `กลับไปบทที่ ${chapterIndex + 1}`)}
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* -------------------------------------------- what it was about */}
          <div className="min-w-0 space-y-5 max-lg:order-4 lg:mt-6">
            {item.kind !== "test" ? <ReviewList notes={notes} onGo={goTo} /> : null}
            {summed ? (
              <div id="lesson-summary" className="flex gap-3">
                <span
                  className="mt-1.5 size-0 shrink-0 border-x-[9px] border-t-[13px] border-x-transparent border-t-accent"
                  aria-hidden
                />
                <div className="min-w-0 max-w-[75ch]">
                  <p className="font-bold leading-relaxed text-ink">{marked(summary)}</p>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-muted">
                    {bullets.map((b) => (
                      <li key={b}>{marked(b)}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}
            {openDoc?.descriptionEn ? (
              <p className="max-w-[75ch] text-[15px] leading-relaxed text-muted">
                {pick(lang, openDoc.descriptionEn, openDoc.descriptionTh)}
              </p>
            ) : null}
            {item.kind === "chapter" ? <TranscriptList key={chapter.id} chapter={chapter} quote={placeHere} /> : null}

            {view.goals.length ? (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-4 text-sm text-muted">
                {tt("In your development plan:", "อยู่ในแผนพัฒนาของคุณ:")}
                {view.goals.map((g) => (
                  <Link key={g.id} href={`/idp?goal=${g.id}`} className="font-medium text-brand hover:underline">
                    {tt(
                      `${g.competencyNameEn}, level ${g.fromLevel} to ${g.toLevel}`,
                      `${g.competencyNameTh ?? g.competencyNameEn} ระดับ ${g.fromLevel} ไป ${g.toLevel}`,
                    )}
                  </Link>
                ))}
              </p>
            ) : null}
          </div>
        </div>

        {/* -------------------------------------- contents and the assistant */}
        <aside className="flex min-h-0 flex-col gap-2.5 max-lg:order-3 max-lg:h-[min(72dvh,620px)] lg:sticky lg:top-[72px] lg:h-[calc(100dvh-120px)]">
          <Tabs
            value={side}
            onChange={setSide}
            className="flex shrink-0 [&>button]:flex-1"
            options={[
              {
                value: "contents",
                label: (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <ListVideo size={15} /> {tt("Contents", "เนื้อหาคอร์ส")}
                  </span>
                ),
              },
              {
                value: "ai",
                label: (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <Sparkles size={15} /> {tt("Ask AI", "ถาม AI")}
                  </span>
                ),
              },
            ]}
          />
          {/* both stay in place, so a conversation is still there after a look at the contents */}
          <div className="relative min-h-0 flex-1">
            <div inert={side !== "contents"} className={cn("absolute inset-0 transition-opacity duration-200", side !== "contents" && "opacity-0")}>
              <Syllabus
                slug={view.slug}
                chapters={chapters}
                shorts={shorts}
                documents={documents}
                open={item.kind === "chapter" ? { kind: "chapter", id: chapter.id } : item}
                isDone={isDone}
                toReview={toReview}
                progress={progress}
                doneCount={doneCount}
                allDone={allDone}
                passed={passed || view.certificate !== null}
                onOpen={pickItem}
              />
            </div>
            <div inert={side !== "ai"} className={cn("absolute inset-0 transition-opacity duration-200", side !== "ai" && "opacity-0")}>
              <AiStudyPanel course={view} chapter={chapter} document={openDoc} here={here} onGo={goTo} handle={ai} />
            </div>
          </div>
        </aside>
      </div>

      {award ? <CertificateScene data={award} onClose={() => setAward(null)} /> : null}

      <CourseTestModal
        open={testOpen === "post"}
        onClose={() => setTestOpen(null)}
        title={courseTitle}
        slug={view.slug}
        variant="post"
        onReview={(to) => {
          setTestOpen(null);
          goTo(to);
        }}
        onRecorded={(data, review) => testRecorded("post", data, review)}
        onError={setError}
      />
    </div>
  );
}
