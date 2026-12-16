"use client";

import { Suspense, useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clapperboard,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Loader2,
  Lock,
  Sparkles,
} from "lucide-react";
import { Button, Card, IconSwap, PageHeading, Pill, Progress } from "@/components/ui";
import { CertificateViewer } from "@/components/learning/Certificate";
import { CertificateScene } from "@/components/learning/CertificateScene";
import type { CertificateData } from "@/components/learning/certificate-art";
import { AiStudyPanel } from "@/components/learning/AiStudyPanel";
import {
  ChapterContent,
  KIND_ICON,
  KindBadge,
} from "@/components/learning/ChapterContent";
import {
  CourseTestModal,
  TestResultPanel,
} from "@/components/learning/CourseTest";
import { formatDuration, type DocumentCard, type ShortCard } from "@/components/learning/media-types";
import type { TestVariant } from "@/components/learning/testEngine";
import {
  FALLBACK_COVER,
  PASS_MARK,
  categoryDictKey,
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
import { SEEK_EVENT, seekTo, type SeekRequest } from "@/components/learning/lesson-seek";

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

/**
 * The Figma course player, reading and writing Postgres.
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

  const [activeId, setActiveId] = useState<string | null>(null);

  // a citation or transcript line for another chapter: open that chapter;
  // its video picks up the time as soon as it loads
  useEffect(() => {
    const onSeek = (e: Event) => {
      const { chapterId } = (e as CustomEvent<SeekRequest>).detail;
      if (view.chapters.some((c) => c.id === chapterId)) setActiveId(chapterId);
    };
    window.addEventListener(SEEK_EVENT, onSeek);
    return () => window.removeEventListener(SEEK_EVENT, onSeek);
  }, [view.chapters]);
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

  const wanted = search?.get("chapter");
  const chapter =
    chapters.find((c) => c.id === activeId) ??
    (wanted ? chapters.find((c) => c.id === wanted) : undefined) ??
    chapters[0];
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
  /** chapters the assistant marked after a failed post-test */
  const [toReview, setToReview] = useState<string[]>([]);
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
  const testRecorded = (variant: TestVariant, data: TestOutcome) => {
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
      setToReview([...new Set(data.review.flatMap((r) => (r.spot ? [r.spot.chapterId] : [])))]);
      setMessage(
        tt(
          `Post-test ${score}% — pass mark is ${PASS_MARK}%. Review and retake.`,
          `คะแนนหลังเรียน ${score}% เกณฑ์ผ่านคือ ${PASS_MARK}% กรุณาทบทวนแล้วทำใหม่`,
        ),
      );
    } else if (data.certificateIssued) {
      setToReview([]);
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

  const backLink = (
    <Link
      href="/lms"
      className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-brand max-lg:min-h-11"
    >
      <ArrowLeft size={15} /> {tt("All courses", "หลักสูตรทั้งหมด")}
    </Link>
  );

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
          <div className={cn("h-2 w-full bg-gradient-to-r", view.cover ?? FALLBACK_COVER)} />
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
              view.cover ?? FALLBACK_COVER,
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
          onRecorded={(data) => testRecorded("pre", data)}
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

  return (
    <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
      {backLink}

      <PageHeading
        title={courseTitle}
        right={
          <div className="min-w-[200px]">
            <div className="mb-1 flex items-center justify-between text-xs text-muted">
              <span>{tt("Course progress", "ความคืบหน้าของหลักสูตร")}</span>
              <span className="font-bold text-ink">{progress}%</span>
            </div>
            <Progress
              value={progress}
              tone={progress >= 100 ? "success" : "brand"}
            />
          </div>
        }
      />

      {banner}

      {/* the lesson on the left, the syllabus in its own column on the right —
          it used to float over the player and covered the video controls */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="min-w-0">
          <ChapterContent
            key={chapter.id}
            course={view}
            chapter={chapter}
            index={chapterIndex}
            complete={chapterDone}
            onComplete={() => completeChapter(chapter.id)}
          />

          {/* ---------------------------------------------------------- summary */}
          <div className="mt-6">
            <div className="flex gap-3">
              <span
                className="mt-1.5 size-0 shrink-0 border-x-[9px] border-t-[13px] border-x-transparent border-t-accent"
                aria-hidden
              />
              <div className="min-w-0">
                <p className="font-bold text-ink">{summary}</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-light text-muted">
                  {bullets.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <Pill tone={chapterDone ? "success" : "neutral"}>
                {chapterDone
                  ? tt("Chapter complete", "เรียนจบบทนี้แล้ว")
                  : tt("Not complete", "ยังไม่จบบทนี้")}
              </Pill>
              <KindBadge kind={chapter.kind} />
              <Pill tone="brand">{t(categoryDictKey(view.category))}</Pill>
              <span className="text-xs text-muted">
                {tt(
                  `${doneCount} of ${chapters.length} chapters done`,
                  `เรียนจบ ${doneCount} จาก ${chapters.length} บท`,
                )}
              </span>
            </div>
          </div>
          {/* chapter actions sit right under the lesson, where the eye and the
              thumb already are — not below the tests and the assistant */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={() => {
                const prev = chapters[chapterIndex - 1];
                if (prev) setActiveId(prev.id);
              }}
              disabled={chapterIndex <= 0}
            >
              <ArrowLeft size={16} /> {tt("Previous chapter", "บทก่อนหน้า")}
            </Button>

            <div className="flex flex-wrap gap-3">
              {chapterDone ? (
                <span
                  className={cn(
                    "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-success transition-colors duration-300 max-lg:min-h-11",
                    justFinished && "animate-success-ring bg-success/10",
                  )}
                >
                  <CheckCircle2 size={16} className={cn(justFinished && "animate-celebrate")} />{" "}
                  {tt("Chapter complete", "เรียนจบบทนี้แล้ว")}
                </span>
              ) : (
                <Button
                  disabled={pending}
                  onClick={() => completeChapter(chapter.id)}
                >
                  <IconSwap on={pending} whenOn={<Loader2 size={16} className="animate-spin" />} whenOff={<Check size={16} />} />{" "}
                  {tt("Mark chapter complete", "เรียนจบบทนี้แล้ว")}
                </Button>
              )}
              {nextChapter ? (
                <Button
                  variant={chapterDone ? "primary" : "outline"}
                  onClick={() => setActiveId(nextChapter.id)}
                >
                  {tt("Next chapter", "บทถัดไป")}
                </Button>
              ) : (
                <Link href="/lms">
                  <Button variant="outline">
                    {tt("Back to courses", "กลับไปหน้าหลักสูตร")}
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* ------------------------------------------------- chapter list */}
        <aside className="rounded-xl bg-brand p-3 shadow-lg lg:sticky lg:top-20">
          <p className="px-1 pb-2 text-[11px] font-bold uppercase tracking-wide text-white/70">
            {tt("Chapters", "บทเรียน")}
          </p>
          <ul className="space-y-2">
            {chapters.map((c, i) => {
              const active = c.id === chapter.id;
              const Icon = KIND_ICON[c.kind];
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(c.id)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-white transition-colors max-lg:min-h-11",
                      active
                        ? "border-2 border-accent bg-brand-dark"
                        : "border-2 border-transparent bg-brand-dark/70 hover:bg-brand-dark",
                    )}
                  >
                    <Icon size={14} className="shrink-0 text-white/80" />
                    <span className="min-w-0 flex-1">
                      {tt("Chapter", "บทที่")} {i + 1} |{" "}
                      {pick(lang, c.titleEn, c.titleTh)}
                    </span>
                    {toReview.includes(c.id) ? (
                      <span className="shrink-0 rounded-full bg-amber px-2 py-0.5 text-[11px] font-bold text-ink">
                        {tt("Review", "ทบทวน")}
                      </span>
                    ) : isDone(c.id) ? (
                      <Check size={15} className="shrink-0 text-white" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* the shorts of this course, beside its chapters */}
          {shorts.length ? (
            <>
              <p className="mt-4 border-t border-white/20 px-1 pb-2 pt-3 text-[11px] font-bold uppercase tracking-wide text-white/70">
                Shorts
              </p>
              <ul className="space-y-2">
                {shorts.map((s) => (
                  <li key={s.id}>
                    <Link
                      href={`/lms/shorts?course=${view.slug}&s=${s.id}`}
                      className="flex w-full items-center gap-2 rounded-lg border-2 border-transparent bg-brand-dark/70 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-dark max-lg:min-h-11"
                    >
                      <Clapperboard size={14} className="shrink-0 text-white/80" />
                      <span className="min-w-0 flex-1">{pick(lang, s.titleEn, s.titleTh)}</span>
                      {s.completed ? (
                        <Check size={15} className="shrink-0 text-white" />
                      ) : (
                        <span className="shrink-0 text-xs tabular-nums text-white/80">{formatDuration(s.durationSec)}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          {/* and its documents */}
          {documents.length ? (
            <>
              <p className="mt-4 border-t border-white/20 px-1 pb-2 pt-3 text-[11px] font-bold uppercase tracking-wide text-white/70">
                {tt("Documents", "เอกสาร")}
              </p>
              <ul className="space-y-2">
                {documents.map((d) => (
                  <li key={d.id}>
                    <Link
                      href={`/lms/documents/${d.id}`}
                      className="flex w-full items-center gap-2 rounded-lg border-2 border-transparent bg-brand-dark/70 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-dark max-lg:min-h-11"
                    >
                      <FileText size={14} className="shrink-0 text-white/80" />
                      <span className="min-w-0 flex-1">{pick(lang, d.titleEn, d.titleTh)}</span>
                      {d.completed ? (
                        <Check size={15} className="shrink-0 text-white" />
                      ) : (
                        <span className="shrink-0 text-xs tabular-nums text-white/80">
                          {tt(`${d.pages} pages`, `${d.pages} หน้า`)}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </aside>
      </div>

      {/* ------------------------------------------------- linked IDP goals */}
      {view.goals.length ? (
        <Card className="mt-6 p-4">
          <p className="text-sm font-bold text-ink">
            {tt(
              "This course is in your development plan",
              "หลักสูตรนี้อยู่ในแผนพัฒนาของคุณ",
            )}
          </p>
          <ul className="mt-2 space-y-1 text-xs text-muted">
            {view.goals.map((g) => (
              <li key={g.id}>
                {tt(
                  `${g.competencyNameEn}: level ${g.fromLevel} → ${g.toLevel}`,
                  `${g.competencyNameTh ?? g.competencyNameEn}: ระดับ ${g.fromLevel} → ${g.toLevel}`,
                )}
                {progress >= 100
                  ? ` · ${tt("goal complete", "เป้าหมายเสร็จสิ้น")}`
                  : ` · ${progress}%`}
              </li>
            ))}
          </ul>
          <Link href="/idp" className="mt-3 inline-block">
            <Button size="sm" variant="outline">
              {tt("Open your plan", "เปิดแผนพัฒนาของคุณ")}
            </Button>
          </Link>
        </Card>
      ) : null}

      {/* -------------------------------------------------------- post-test */}
      <section className="mt-8 lg:mt-10">
        <TestResultPanel
          pre={view.preScore}
          post={view.postScore}
          onRetakePost={allDone ? () => setTestOpen("post") : undefined}
        />

        <Card className="mt-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-ink">
                {tt(
                  "Post-test and certificate",
                  "แบบทดสอบหลังเรียนและใบรับรอง",
                )}
              </h3>
              <p className="mt-1 max-w-[62ch] text-xs text-muted">
                {allDone
                  ? tt(
                      `Finish with the post-test. Score ${PASS_MARK}% or more and the system issues your certificate automatically${postTestPoints ? ` and awards ${postTestPoints} points` : ""}.`,
                      `ปิดท้ายด้วยแบบทดสอบหลังเรียน หากได้ ${PASS_MARK}% ขึ้นไป ระบบจะออกใบรับรองให้อัตโนมัติ${postTestPoints ? `พร้อมมอบ ${postTestPoints} คะแนน` : ""}`,
                    )
                  : tt(
                      "The post-test unlocks once every chapter is complete.",
                      "แบบทดสอบหลังเรียนจะเปิดให้ทำเมื่อเรียนครบทุกบทแล้ว",
                    )}
              </p>
              {view.certificate ? (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-success">
                  <Award size={14} />
                  {tt(
                    `Certificate ${view.certificate.code} already issued for this course`,
                    `ออกใบรับรองเลขที่ ${view.certificate.code} สำหรับหลักสูตรนี้ให้แล้ว`,
                  )}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!allDone || pending}
                onClick={() => setTestOpen("post")}
              >
                <ClipboardCheck size={16} />
                {view.postScore !== null
                  ? tt("Retake post-test", "ทำแบบทดสอบหลังเรียนอีกครั้ง")
                  : tt("Take post-test", "ทำแบบทดสอบหลังเรียน")}
              </Button>
              {view.certificate ? (
                <>
                  <Button variant="outline" onClick={() => setViewing(true)}>
                    <Award size={16} /> {tt("View certificate", "ดูใบรับรอง")}
                  </Button>
                  <CertificateViewer
                    data={certificateOf(view.certificate)}
                    open={viewing}
                    onClose={() => setViewing(false)}
                  />
                </>
              ) : null}
            </div>
          </div>
        </Card>
      </section>

      {award ? <CertificateScene data={award} onClose={() => setAward(null)} /> : null}

      {/* --------------------------------------------------------- ask AI */}
      <div className="mt-8 lg:mt-10">
        <p className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">
          <Sparkles size={12} /> {tt("Built-in assistant", "ผู้ช่วยในตัว")}
        </p>
        <AiStudyPanel course={view} chapter={chapter} />
      </div>

      <CourseTestModal
        open={testOpen === "post"}
        onClose={() => setTestOpen(null)}
        title={courseTitle}
        slug={view.slug}
        variant="post"
        chapters={chapters}
        onReview={(chapterId, sec) => {
          setTestOpen(null);
          seekTo(chapterId, sec ?? -1);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onRecorded={(data) => testRecorded("post", data)}
        onError={setError}
      />
    </div>
  );
}
