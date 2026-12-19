"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, ClipboardCheck, Loader2, TrendingUp, X } from "lucide-react";
import { Button, IconSwap, Modal, Pill, Progress, Skeleton } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { godStore } from "@/components/god/god-store";
import { godAnswers } from "@/server/god-actions";
import { numberedChapter } from "@/lib/chapter-name";
import { cn } from "@/lib/utils";
import { PASS_MARK } from "./model";
import { type ReviewNote } from "./ReviewList";
import type { TestVariant } from "./testEngine";
import {
  getTestPaperAction,
  recordTestAction,
  type LmsError,
  type TestOutcome,
} from "@/app/(app)/lms/actions";
import type { PublicPaper } from "@/server/course-test";

/* -------------------------------------------------------------------- modal */

/**
 * One sitting of the pre- or post-test.
 *
 * The paper comes from the server without its answers; what goes back is the
 * option picked for each question. The server grades it and returns only what
 * may be shown: the score after the pre-test, which answers were wrong after a
 * failed post-test, and the key with explanations after a pass.
 */
export function CourseTestModal({
  open,
  onClose,
  title,
  slug,
  variant,
  onRecorded,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  /** the course title, already picked by language */
  title: string;
  /** the course's LMS route key */
  slug: string;
  variant: TestVariant;
  /** called once the server has graded and recorded the paper, with what to go over again */
  onRecorded: (outcome: TestOutcome, review: ReviewNote[]) => void;
  onError: (error: LmsError) => void;
}) {
  const { tt, lang } = useT();
  const kind = variant === "pre" ? "PRE" : "POST";
  const [paper, setPaper] = useState<PublicPaper | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [outcome, setOutcome] = useState<TestOutcome | null>(null);
  const [pending, startTransition] = useTransition();

  // a fresh sitting every time the modal opens: fetch the paper, clear answers
  useEffect(() => {
    if (!open) return;
    setPaper(null);
    setOutcome(null);
    setAnswers([]);
    let live = true;
    startTransition(async () => {
      const result = await getTestPaperAction({ slug, kind });
      if (!live) return;
      if (!result.ok) {
        onError(result.error);
        onClose();
        return;
      }
      setPaper(result.data);
      setAnswers(result.data.questions.map(() => null));
      // god mode fills in the right answers (the server refuses anyone else)
      if (godStore.read().autoPass) {
        const right = await godAnswers(slug, kind);
        if (live && right) setAnswers(right);
      }
    });
    return () => {
      live = false;
    };
    // the paper depends on the course and the kind only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, slug, kind]);

  const questions = paper?.questions ?? [];
  const answered = answers.filter((a) => a !== null).length;
  // a course with nothing to ask (no bank, no chapter indicators) can still be
  // handed in, so the pre-test never locks the chapters for good
  const ready = paper !== null && answered === questions.length;

  const heading =
    variant === "pre"
      ? tt("Pre-test", "แบบทดสอบก่อนเรียน")
      : tt("Post-test", "แบบทดสอบหลังเรียน");

  const submit = () => {
    if (!paper) return;
    startTransition(async () => {
      const result = await recordTestAction({
        slug,
        kind,
        paperKey: paper.key,
        answers,
      });
      if (!result.ok) {
        onError(result.error);
        // a stale paper cannot be graded: close so the next open fetches anew
        if (result.error === "paper_changed") onClose();
        return;
      }
      setOutcome(result.data);
      onRecorded(
        result.data,
        result.data.review.flatMap((r, i) => {
          const q = paper.questions[i];
          return r.spot && q ? [{ no: i + 1, stem: q.stem, spot: r.spot }] : [];
        }),
      );
    });
  };

  const score = outcome?.score ?? null;

  // a test under way holds the page (owner, 2026-12-19): no way back to the
  // lesson until it is handed in, by the dialog, the browser's Back or a reload
  const taking = open && paper !== null && score === null;
  useEffect(() => {
    if (!taking) return;
    const url = window.location.href;
    window.history.pushState({ test: true }, "", url);
    const stay = () => window.history.pushState({ test: true }, "", url);
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("popstate", stay);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("popstate", stay);
      window.removeEventListener("beforeunload", warn);
    };
  }, [taking]);

  // each chapter once, in the course's order
  const rewatch = [
    ...new Map(
      (outcome?.review ?? []).flatMap((r) =>
        r.spot
          ? [[r.spot.documentId ?? r.spot.chapterId, { key: r.spot.documentId ?? r.spot.chapterId, no: r.spot.chapterNo, documentId: r.spot.documentId, name: lang === "th" ? (r.spot.title.th ?? r.spot.title.en) : r.spot.title.en }] as const]
          : [],
      ),
    ).values(),
  ].sort((a, b) => a.no - b.no);

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={taking || pending}
      width="max-w-2xl"
      title={`${heading} — ${title}`}
      subtitle={
        score !== null
          ? tt("Your result", "ผลการทำแบบทดสอบ")
          : paper === null
            ? tt("Preparing the test…", "กำลังเตรียมแบบทดสอบ…")
            : paper.source === "bank"
              ? tt(`${questions.length} questions`, `${questions.length} ข้อ`)
              : tt(
                  `${questions.length} questions generated from this course's chapters`,
                  `${questions.length} ข้อ สร้างจากบทเรียนของหลักสูตรนี้`,
                )
      }
      footer={
        score === null ? (
          <>
            {/* nothing to leave by while it is under way: answer every question and hand it in */}
            {taking ? (
              <span className="mr-auto self-center text-xs text-muted">
                {tt("Stay on the test until you submit it.", "ทำแบบทดสอบให้เสร็จแล้วส่งก่อนออกจากหน้านี้")}
              </span>
            ) : (
              <Button variant="outline" onClick={onClose}>
                {tt("Cancel", "ยกเลิก")}
              </Button>
            )}
            <Button onClick={submit} disabled={!ready || pending}>
              <IconSwap
                on={pending}
                whenOn={<Loader2 size={16} className="animate-spin" />}
                whenOff={<ClipboardCheck size={16} />}
              />
              {tt("Submit answers", "ส่งคำตอบ")}
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>{tt("Done", "เสร็จสิ้น")}</Button>
        )
      }
    >
      {score === null ? (
        paper === null ? (
          // the shape of the paper while it loads, so the dialog is never blank
          <div role="status" aria-label={tt("Loading questions…", "กำลังโหลดคำถาม…")} className="space-y-4">
            <Skeleton className="h-2 w-full" />
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-xl border border-line/70 p-4">
                <Skeleton className="h-3.5 w-3/4" />
                <div className="mt-3 space-y-1.5">
                  {[0, 1, 2, 3].map((j) => (
                    <Skeleton key={j} className="h-8 w-full rounded-lg" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="mb-4">
              <div className="mb-1 flex justify-between text-xs text-muted">
                <span>{tt("Answered", "ตอบแล้ว")}</span>
                <span className="font-bold text-ink">
                  {answered} / {questions.length}
                </span>
              </div>
              <Progress value={(answered / Math.max(1, questions.length)) * 100} />
            </div>
            <ol className="space-y-4">
              {questions.map((q, qi) => (
                <li key={q.id} className="rounded-xl border border-line/70 p-4">
                  <p className="text-sm font-medium text-ink">
                    {qi + 1}. {lang === "th" ? q.stem.th : q.stem.en}
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {q.options.map((o, oi) => {
                      const picked = answers[qi] === oi;
                      return (
                        <button
                          key={oi}
                          type="button"
                          onClick={() =>
                            setAnswers((a) => a.map((v, i) => (i === qi ? oi : v)))
                          }
                          className={cn(
                            "flex w-full items-start gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors max-lg:min-h-11 max-lg:items-center max-lg:py-2.5",
                            picked
                              ? "border-brand bg-brand-tint text-ink"
                              : "border-line bg-white text-muted hover:border-line-2",
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border",
                              picked
                                ? "border-brand bg-brand text-white"
                                : "border-line-2",
                            )}
                          >
                            {picked ? <Check size={10} /> : null}
                          </span>
                          <span className="min-w-0 flex-1">
                            {String.fromCharCode(65 + oi)}.{" "}
                            {lang === "th" ? o.th : o.en}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )
      ) : (
        // the result is uncovered with a wipe; a passed post-test (the moment
        // a certificate is issued) also gets the score landing with a ring
        <div className="animate-reveal">
          <div className="flex flex-wrap items-center gap-4 rounded-xl bg-surface p-4">
            <div>
              <p className="text-xs text-muted">{tt("Score", "คะแนน")}</p>
              <p
                className={cn(
                  "text-3xl font-bold",
                  score >= PASS_MARK ? "text-success" : "text-accent",
                  variant === "post" &&
                    score >= PASS_MARK &&
                    "animate-celebrate rounded-lg [animation-delay:.25s]",
                )}
              >
                <span
                  className={cn(
                    "inline-block rounded-lg px-1 -mx-1",
                    variant === "post" &&
                      score >= PASS_MARK &&
                      "animate-success-ring [animation-delay:.4s]",
                  )}
                >
                  {score}%
                </span>
              </p>
            </div>
            <div className="min-w-0 flex-1">
              {variant === "pre" ? (
                <Pill tone="neutral">{tt("Baseline", "คะแนนตั้งต้น")}</Pill>
              ) : (
                <Pill tone={score >= PASS_MARK ? "success" : "danger"}>
                  {score >= PASS_MARK
                    ? tt("Passed", "ผ่านเกณฑ์")
                    : tt("Not passed", "ยังไม่ผ่านเกณฑ์")}
                </Pill>
              )}
              <p className="mt-1.5 text-xs text-muted">
                {variant === "pre"
                  ? tt(
                      "This is your baseline. Work through the chapters and take the post-test at the end — the answers are shown once you pass the post-test.",
                      "นี่คือคะแนนตั้งต้นของคุณ เรียนให้ครบทุกบทแล้วทำแบบทดสอบหลังเรียน เฉลยจะแสดงเมื่อคุณผ่านแบบทดสอบหลังเรียนแล้ว",
                    )
                  : score >= PASS_MARK
                    ? tt(
                        `Pass mark is ${PASS_MARK}% — your certificate has been issued.`,
                        `เกณฑ์ผ่านคือ ${PASS_MARK}% ระบบได้ออกใบรับรองให้คุณแล้ว`,
                      )
                    : tt(
                        `Pass mark is ${PASS_MARK}%. Watch the chapters below again, then retake the post-test. The correct answers are shown once you pass.`,
                        `เกณฑ์ผ่านคือ ${PASS_MARK}% กลับไปดูบทด้านล่างอีกครั้ง แล้วทำแบบทดสอบใหม่ เฉลยจะแสดงเมื่อคุณผ่านแล้ว`,
                      )}
              </p>
            </div>
          </div>

          {/* the chapters to watch again, by name only: no minute, no link (owner, 2026-12-19) */}
          {variant === "post" && score < PASS_MARK && rewatch.length ? (
            <div className="mt-4 rounded-xl border border-line/70 p-4">
              <p className="text-sm font-bold text-ink">{tt("Watch these chapters again", "กลับไปดูบทเหล่านี้อีกครั้ง")}</p>
              <ul className="mt-2 space-y-1 text-sm text-muted">
                {rewatch.map((r) => (
                  <li key={r.key} className="flex gap-2">
                    <span aria-hidden>•</span>
                    {r.documentId ? tt(`Document: ${r.name}`, `เอกสาร ${r.name}`) : numberedChapter(tt(`Chapter ${r.no}`, `บทที่ ${r.no}`), r.name, tt(": ", " "))}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <ol className="mt-4 space-y-2">
            {questions.map((q, qi) => {
              // the server sends only what may be shown: nothing after the
              // pre-test, right/wrong after a failed post-test, the key after a pass
              const r = outcome?.review[qi];
              if (!r || r.correct === null) return null;
              const key = r.answerIndex !== null ? q.options[r.answerIndex] : null;
              const mine = r.chosen !== null ? q.options[r.chosen] : null;
              return (
                <li
                  key={q.id}
                  className="flex items-start gap-2 rounded-lg border border-line/70 px-3 py-2"
                >
                  <span
                    className={cn(
                      "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-white",
                      r.correct ? "bg-success" : "bg-accent",
                    )}
                  >
                    {r.correct ? <Check size={10} /> : <X size={10} />}
                  </span>
                  <span className="min-w-0 flex-1 text-xs text-muted">
                    <span className="block font-medium text-ink">
                      {qi + 1}. {lang === "th" ? q.stem.th : q.stem.en}
                    </span>
                    {r.answerIndex !== null ? (
                      <>
                        {tt("Correct answer", "คำตอบที่ถูกต้อง")}:{" "}
                        {key ? (lang === "th" ? key.th : key.en) : "—"}
                      </>
                    ) : (
                      <>
                        {tt("Your answer", "คำตอบของคุณ")}:{" "}
                        {mine ? (lang === "th" ? mine.th : mine.en) : tt("not answered", "ไม่ได้ตอบ")}
                        {" · "}
                        {r.correct ? tt("correct", "ถูก") : tt("wrong", "ผิด")}
                      </>
                    )}
                    {r.explain ? (
                      <span className="mt-0.5 block">
                        {lang === "th" ? r.explain.th : r.explain.en}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------ result panel */

/**
 * The two scores side by side. `pre === null` only happens for someone who
 * started the course before the pre-test was required — there is no
 * `TestResult` row for it, so the baseline is genuinely unknown, not a zero.
 */
export function TestResultPanel({
  pre,
  post,
  onRetakePost,
}: {
  pre: number | null;
  post: number | null;
  onRetakePost?: () => void;
}) {
  const { tt } = useT();
  const delta = pre !== null && post !== null ? post - pre : null;

  return (
    <div className="rounded-xl border border-line/70 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-ink">
          {tt("Pre-test and post-test", "แบบทดสอบก่อนเรียนและหลังเรียน")}
        </h3>
        {post !== null ? (
          <Pill tone={post >= PASS_MARK ? "success" : "danger"}>
            {post >= PASS_MARK
              ? tt("Passed", "ผ่านเกณฑ์")
              : tt("Not passed", "ยังไม่ผ่านเกณฑ์")}
          </Pill>
        ) : null}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <ScoreTile
          label={tt("Pre-test", "ก่อนเรียน")}
          value={pre === null ? tt("Unknown", "ไม่ทราบ") : `${pre}%`}
          hint={
            pre === null
              ? tt(
                  "Baseline unknown — started before the pre-test was required",
                  "ไม่ทราบคะแนนตั้งต้น เนื่องจากเริ่มเรียนก่อนที่ระบบจะบังคับทำแบบทดสอบก่อนเรียน",
                )
              : undefined
          }
          tone="muted"
        />
        <ScoreTile
          label={tt("Post-test", "หลังเรียน")}
          value={post === null ? tt("Not taken", "ยังไม่ได้ทำ") : `${post}%`}
          tone={post !== null && post >= PASS_MARK ? "success" : "ink"}
        />
        <ScoreTile
          label={tt("Improvement", "พัฒนาการ")}
          value={
            delta === null
              ? "—"
              : `${delta > 0 ? "+" : ""}${delta} ${tt("pts", "คะแนน")}`
          }
          hint={
            delta === null
              ? tt("Needs both scores", "ต้องมีคะแนนทั้งสองครั้ง")
              : undefined
          }
          tone={delta !== null && delta > 0 ? "success" : "ink"}
          icon={delta !== null && delta > 0}
        />
      </div>

      {post !== null && post < PASS_MARK && onRetakePost ? (
        <Button className="mt-4" variant="outline" onClick={onRetakePost}>
          {tt("Retake post-test", "ทำแบบทดสอบหลังเรียนอีกครั้ง")}
        </Button>
      ) : null}
    </div>
  );
}

function ScoreTile({
  label,
  value,
  hint,
  tone,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  tone: "ink" | "success" | "muted";
  icon?: boolean;
}) {
  return (
    <div className="rounded-lg bg-surface/70 p-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p
        className={cn(
          "mt-0.5 inline-flex items-center gap-1 text-lg font-bold",
          tone === "success" && "text-success",
          tone === "muted" && "text-muted",
          tone === "ink" && "text-ink",
        )}
      >
        {icon ? <TrendingUp size={16} /> : null}
        {value}
      </p>
      {hint ? <p className="text-[11px] leading-snug text-muted">{hint}</p> : null}
    </div>
  );
}
