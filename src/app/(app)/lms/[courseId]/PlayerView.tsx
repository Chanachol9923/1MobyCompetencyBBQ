"use client";

import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Loader2,
  Lock,
  Map as MapIcon,
  X,
} from "lucide-react";
import { Button, Card, IconSwap, PageHeading, Progress, Tabs } from "@/components/ui";
import { BackLink } from "@/components/ui/BackLink";
import { travel } from "@/components/layout/TravelVeil";
import { CertificateViewer } from "@/components/learning/Certificate";
import { CertificateScene } from "@/components/learning/CertificateScene";
import type { CertificateData } from "@/components/learning/certificate-art";
import { AiStudyPanel, type AiPanelHandle } from "@/components/learning/AiStudyPanel";
import { ChapterContent, TranscriptList, itemTitle } from "@/components/learning/ChapterContent";
import { DocumentPanel } from "@/components/learning/DocumentPanel";
import type { LessonPlace, PlaceRequest, Whereabouts } from "@/components/learning/lesson-place";
import { findQuote } from "@/components/learning/quote-match";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import type { BoardEdge, BoardMemory } from "@/components/learning/board/Whiteboard";
import { GrowButtons, ModeSwitch, PanelWindow } from "@/components/learning/board/PanelWindow";
import { Easel, LessonFiles } from "@/components/learning/LessonFiles";
import { reducedMotion } from "@/lib/motion";
import { useReviewNotes, type ReviewNote } from "@/components/learning/ReviewList";
import { CoursePath, type LessonItem } from "@/components/learning/CoursePath";
import { CourseOverview } from "@/components/learning/CourseOverview";
import { ChestScene } from "@/components/learning/journey/ChestScene";
import { Moby } from "@/components/learning/Moby";
import { QuestBar } from "@/components/learning/QuestBar";
import type { Biome } from "@/components/idp/biomes";
import { TRAILS } from "@/components/learning/trail";
import { ConquestScene, conquestSeen } from "@/components/idp/ConquestScene";
import { openPlanChestAction } from "@/app/(app)/idp/actions";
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
  fileType,
} from "@/components/learning/model";
import { badgeNotice } from "@/components/profile/badge-notice";
import { useT } from "@/lib/i18n";
import { useJustBecame } from "@/lib/motion";
import { useUi } from "@/lib/ui-state";
import { useViewer } from "@/lib/viewer";
import { cn } from "@/lib/utils";
import type { PlayerView as PlayerData } from "@/server/learning";
import type { Quest } from "@/server/plan-world";
import {
  completeItemAction,
  type TestOutcome,
  type LmsError,
} from "../actions";

/** Only loaded by someone who opens it. */
const Whiteboard = dynamic(() => import("@/components/learning/board/Whiteboard").then((m) => m.Whiteboard), { ssr: false });
const SmallBoard = dynamic(() => import("@/components/learning/board/Whiteboard").then((m) => m.SmallBoard), { ssr: false });

type PlayerProps = {
  view: PlayerData;
  /** the stronghold of the development plan this course is part of, if any */
  quest: Quest | null;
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
 * address says which (`?chapter=` with `&item=` for a piece of its content,
 * `?doc=`, `?test=1`). Choosing from the
 * contents replaces the address. Following a citation to something else adds to
 * it, so going back returns to where the learner was.
 *
 * A chapter holds one or more videos and documents, done one by one in any
 * order; it is complete with the last of them, and only then does the next
 * chapter open (owner, 2026-12-19). The server holds to the same order.
 *
 * Completion, the two tests and the certificate are all server actions;
 * this component holds nothing but which chapter is open and which modal is up.
 * A chapter the learner just finished is shown as done immediately and then
 * confirmed by `router.refresh()`, so the optimistic tick and the database
 * agree within one round trip rather than diverging the way a `localStorage`
 * copy used to.
 */
function Player({ view, quest, shorts, documents, postTestPoints }: PlayerProps) {
  const { t, tt, lang } = useT();
  const router = useRouter();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();
  const { notify } = useUi();

  const courseTitle = pick(lang, view.titleEn, view.titleTh);
  const chapters = view.chapters;
  const biome = TRAILS[quest?.group ?? view.category];

  const [testOpen, setTestOpen] = useState<TestVariant | null>(null);
  /** chapters this visit finished, so the tick does not wait for the refresh */
  const [justDone, setJustDone] = useState<string[]>([]);
  /** and the pieces of chapters */
  const [justSeen, setJustSeen] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<LmsError | null>(null);

  const isDone = useCallback(
    (id: string) => justDone.includes(id) || Boolean(chapters.find((c) => c.id === id)?.done),
    [justDone, chapters],
  );
  const isItemDone = useCallback(
    (id: string) => {
      const of = chapters.find((c) => c.items.some((i) => i.id === id));
      return justSeen.includes(id) || Boolean(of && (isDone(of.id) || of.items.find((i) => i.id === id)?.done));
    },
    [justSeen, chapters, isDone],
  );
  /** chapters open one after another; one finished before the order changed stays open */
  const reach = chapters.findIndex((c) => !isDone(c.id));
  const isLocked = useCallback(
    (id: string) => reach >= 0 && chapters.findIndex((c) => c.id === id) > reach && !isDone(id),
    [reach, chapters, isDone],
  );

  const doneCount = chapters.filter((c) => isDone(c.id)).length;
  const progress = chapters.length
    ? Math.round((doneCount / chapters.length) * 100)
    : 0;
  const allDone = chapters.length > 0 && doneCount === chapters.length;

  /** finished on this visit and not in the server's count yet: hits the guardian feels now */
  const hits = justDone.filter((id) => !chapters.find((c) => c.id === id)?.done).length;

  /* ------------------------------------------------------- going on and on */

  // the next chapter always follows by itself (owner, 2026-12-19: no switch)
  const playOn = true;
  /** the piece that just came to its end, from which the next one follows by itself */
  const [from, setFrom] = useState<string | null>(null);
  const [chestOpen, setChestOpen] = useState(false);
  /** Moby has gone to the chest on the way; it opens once it is there */
  const [atChest, setAtChest] = useState(false);
  /** it was opened on this visit, or could not be: not asked for again by itself */
  const [chestTried, setChestTried] = useState(false);
  /** a test was just passed: the stronghold may have fallen with it */
  const [toTell, setToTell] = useState(false);
  const [conquest, setConquest] = useState(false);
  const closeConquest = useCallback(() => setConquest(false), []);

  /* -------------------------------------------------------- what is open */

  // the first chapter still to do, decided once: finishing it must not move the page on by itself
  const [firstOpen] = useState(() => (chapters.find((c) => !c.done) ?? chapters[0])?.id ?? "");
  const wantedDoc = documents.find((d) => d.id === search?.get("doc"));
  // the post-test opens only once every chapter is done; an address to it before then
  // (an old link, a bookmark) opens the chapter to study next instead of a page that
  // only says to go back (owner, 2026-12-20)
  const wantedTest = search?.get("test");
  const item: LessonItem = wantedDoc
    ? { kind: "document", id: wantedDoc.id }
    : wantedTest && (wantedTest === "pre" || allDone)
      ? { kind: "test", pre: wantedTest === "pre" }
      : { kind: "chapter", id: search?.get("chapter") ?? firstOpen, item: search?.get("item") ?? undefined };
  // the chapter stays the one last studied while a document or the test is open
  const lastChapter = useRef(firstOpen);
  const wanted = item.kind === "chapter" ? chapters.find((c) => c.id === item.id) : undefined;
  // an address to a chapter still locked opens the one to finish first
  const openChapter = wanted && isLocked(wanted.id) ? chapters[reach] : wanted;
  if (openChapter) lastChapter.current = openChapter.id;
  const chapter = openChapter ?? chapters.find((c) => c.id === lastChapter.current) ?? chapters[0];
  // the piece of it that is open: the one in the address, the one last open, or the
  // first still to do, decided once so that finishing it does not move the page on
  const lastPart = useRef(new Map<string, string>());
  const parts = chapter?.items ?? [];
  const part =
    parts.find((i) => item.kind === "chapter" && i.id === item.item) ??
    parts.find((i) => i.id === lastPart.current.get(chapter!.id)) ??
    parts.find((i) => !isItemDone(i.id)) ??
    parts[0];
  if (part) lastPart.current.set(chapter!.id, part.id);

  // a place asked for in the address, then those asked for on the page
  const [place, setPlace] = useState<PlaceRequest | null>(() => {
    const sec = numberOf(search?.get("t"));
    const page = numberOf(search?.get("page"));
    // a page of a file is shown in the note, below
    if ((sec === null && page === null) || search?.get("file")) return null;
    return { chapterId: search?.get("chapter"), itemId: search?.get("item"), documentId: search?.get("doc"), sec, page, n: 1 };
  });
  const here = useRef<Whereabouts>({});
  const stage = useRef<HTMLDivElement>(null);
  const ai = useRef<AiPanelHandle>(null);
  const [side, pickSide] = useState<"contents" | "ai" | "note">("contents");
  // Moby can be switched off per course (owner, 2026-12-19): its tab and every way to it go
  const setSide = useCallback((s: "contents" | "ai" | "note") => pickSide(s === "ai" && !view.aiEnabled ? "contents" : s), [view.aiEnabled]);

  const openItem = useCallback((next: LessonItem, how: "replace" | "push" = "replace") => {
    const q = new URLSearchParams(
      next.kind === "test" ? { test: next.pre ? "pre" : "1" } : next.kind === "document" ? { doc: next.id } : { chapter: next.id, ...(next.item ? { item: next.item } : {}) },
    );
    here.current = {};
    window.history[how === "push" ? "pushState" : "replaceState"](null, "", `?${q}`);
  }, []);

  // the address says what is really open, or the page would move on by itself the
  // moment the chapter it asked for opens
  const turned = wanted && openChapter && wanted !== openChapter ? openChapter.id : null;
  useEffect(() => {
    if (turned) openItem({ kind: "chapter", id: turned });
  }, [turned, openItem]);

  /** Bring the lesson into view when it has been scrolled away. */
  const showStage = useCallback(() => {
    const top = stage.current?.getBoundingClientRect().top ?? 0;
    if (top < 60 || top > window.innerHeight * 0.5) {
      window.scrollTo({ top: Math.max(0, window.scrollY + top - 72), behavior: "smooth" });
    }
  }, []);

  const pickItem = (next: LessonItem, play = false) => {
    if (next.kind === "chapter" && isLocked(next.id)) {
      const first = chapters[reach]!;
      return notify(
        tt(
          `Finish chapter ${reach + 1} first: ${first.titleEn}`,
          `เรียนบทที่ ${reach + 1} ให้จบก่อน: ${first.titleTh ?? first.titleEn}`,
        ),
      );
    }
    setFrom(null);
    if (next.kind !== "test") setAtChest(false);
    setPlace(play && next.kind === "chapter" ? { chapterId: next.id, itemId: next.item, play: true, n: Date.now() } : null);
    openItem(next);
    showStage();
  };

  const itemId = item.kind === "test" ? "" : item.kind === "document" ? item.id : (part?.id ?? "");
  const goTo = useCallback(
    (to: LessonPlace) => {
      setPlace((prev) => ({ ...to, n: (prev?.n ?? 0) + 1 }));
      if (to.documentId) {
        if (to.documentId !== itemId) openItem({ kind: "document", id: to.documentId }, "push");
        return showStage();
      }
      const at = chapters.find((c) => c.id === to.chapterId);
      // words of the chapter itself are not in any one piece: what is open stays open
      const piece = at?.items.find((i) => i.id === to.itemId) ?? at?.items.find((i) => i.id === itemId) ?? at?.items[0];
      if (at && piece && piece.id !== itemId) openItem({ kind: "chapter", id: at.id, item: piece.id }, "push");
      // the chapter's own summary, further down, is where words without a moment or page stand
      const inSummary = to.sec == null && to.page == null && at && (piece?.kind === "VIDEO" || (!to.itemId && at.items.length > 1));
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
  const partIndex = part ? parts.indexOf(part) : -1;
  /** how much of the open video was watched, in percent */
  const [watched, setWatched] = useState({ id: "", percent: 0 });
  const partDone = part ? isItemDone(part.id) : false;
  // finishing something is acknowledged once, as it happens — not every time
  // it is opened again
  const justFinished = useJustBecame(partDone, part?.id);
  /** where the way goes from here: the rest of this chapter first, then the next one */
  const onward = ((): { to: LessonItem; label: string } => {
    const chapterTo = (c: PlayerData["chapters"][number], label: string) => ({
      to: { kind: "chapter" as const, id: c.id, item: (c.items.find((i) => !isItemDone(i.id)) ?? c.items[0])?.id },
      label,
    });
    const rest = parts[partIndex + 1] ?? (chapter && !isDone(chapter.id) ? parts.find((i) => i.id !== part?.id && !isItemDone(i.id)) : undefined);
    if (chapter && rest) return { to: { kind: "chapter", id: chapter.id, item: rest.id }, label: `${tt("Next", "ต่อไป")}: ${chapterIndex + 1}.${parts.indexOf(rest) + 1}` };
    const next = chapters[chapterIndex + 1];
    if (next && !isLocked(next.id)) return chapterTo(next, tt("Next chapter", "บทถัดไป"));
    if (reach >= 0 && reach !== chapterIndex && isDone(chapter!.id)) return chapterTo(chapters[reach]!, tt(`Go to chapter ${reach + 1}`, `ไปบทที่ ${reach + 1}`));
    return { to: { kind: "test" }, label: tt("Go to the post-test", "ไปทำแบบทดสอบหลังเรียน") };
  })();
  /** back one step: the piece before, or the last of the chapter before */
  const before = ((): LessonItem | null => {
    if (chapter && partIndex > 0) return { kind: "chapter", id: chapter.id, item: parts[partIndex - 1]!.id };
    const prev = chapters[chapterIndex - 1];
    return prev && !isLocked(prev.id) ? { kind: "chapter", id: prev.id, item: prev.items.at(-1)?.id } : null;
  })();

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
      chapter_locked: tt(
        "Finish the chapters before this one first.",
        "กรุณาเรียนบทก่อนหน้าให้จบก่อน",
      ),
      not_watched: tt(
        "The end of this video was not recorded yet. Play its last part again.",
        "ระบบยังไม่ได้บันทึกว่าดูวิดีโอนี้จบ ลองเล่นช่วงท้ายอีกครั้ง",
      ),
    })[code];

  /* ----------------------------------------------------- chapter progress */

  /** on their way to the server, so that nothing is sent twice */
  const sending = useRef(new Set<string>());
  const completeItem = useCallback(
    (id: string, again = false) => {
      if ((isItemDone(id) && !again) || sending.current.has(id)) return;
      sending.current.add(id);
      setError(null);
      startTransition(async () => {
        const result = await completeItemAction({ slug: view.slug, itemId: id }).catch(() => null);
        sending.current.delete(id);
        if (!result?.ok) {
          setError(result?.error ?? "invalid");
          return;
        }
        setJustSeen((prev) => (prev.includes(id) ? prev : [...prev, id]));
        // more of this chapter to go: its tick is enough
        if (!result.data.chapterComplete) return router.refresh();
        const chapterId = chapters.find((c) => c.items.some((i) => i.id === id))?.id ?? "";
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
    [isItemDone, chapters, view.slug, courseTitle, tt, router],
  );
  // everything in it was seen, but it never closed: what was left was taken out of
  // the course meanwhile, so it is settled now
  const settledOnce = useRef(new Set<string>());
  const stuck = chapter && !chapter.done && parts.length > 0 && parts.every((i) => i.done) ? chapter.id : null;
  useEffect(() => {
    if (!stuck || settledOnce.current.has(stuck) || isDone(stuck)) return;
    settledOnce.current.add(stuck);
    completeItem(parts[0]!.id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stuck]);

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
    // a certificate is always in English (owner, 2026-12-19)
    subject: view.titleEn,
    kind: "COURSE",
    code: c.code,
    issuedAt: c.issuedAt,
    score: c.score,
    lang: "en",
  });

  /* ------------------------------------------------------- the whiteboard */

  /** the one that is open; it stays open from one lesson to the next */
  const [board, setBoard] = useState<string | null>(null);
  /** the small board and the large one are one and the same */
  const memory = useRef<BoardMemory>({ left: new Map(), trail: new Map(), pair: null, key: null, want: null });
  /** what was asked for from the Files card, counted so that asking again goes there again */
  const [asked, setAsked] = useState({ key: "", item: "", n: 0 });
  /** Small first, beside the lesson; it is the person who makes it large. */
  const openNote = (key: string, page?: number | null) => {
    memory.current.want = page ? { key, page } : null;
    setAsked((a) => ({ key, item: itemId, n: a.n + 1 }));
    // it is large already, floating over the page
    if (board) return setBoard(key);
    memory.current.key = key;
    setSide("note");
    // one under the other: the note comes to stand right under the video, which stays in sight
    if (matchMedia("(max-width: 1023px)").matches)
      window.setTimeout(() => {
        const video = stage.current && getComputedStyle(stage.current).position === "sticky" ? stage.current.offsetHeight : 0;
        const top = (beside.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 60 - video - 10;
        window.scrollTo({ top, behavior: reducedMotion() ? "auto" : "smooth" });
      }, 60);
  };
  /** Open Slide: the note takes half the page straight away (owner, 2026-12-18) */
  const [big, setBig] = useState<"half" | "float" | undefined>();
  const openLarge = (key: string) => {
    memory.current.want = null;
    memory.current.key = key;
    setAsked((a) => ({ key, item: itemId, n: a.n + 1 }));
    setSide("note");
    setBig("half");
    setBoard(key);
  };
  /*
   * Moby can come out of its tab, large or floating, like the note (owner,
   * 2026-12-18). Its panel is drawn once into a node of its own that moves
   * between the tab and the window, so the conversation is never lost.
   */
  const [mobyOut, setMobyOut] = useState<false | "large" | "float">(false);
  const [mobyHost, setMobyHost] = useState<HTMLDivElement | null>(null);
  const [mobyTab, setMobyTab] = useState<HTMLDivElement | null>(null);
  const [mobyWin, setMobyWin] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const host = document.createElement("div");
    host.className = "h-full";
    setMobyHost(host);
    return () => host.remove();
  }, []);
  useEffect(() => {
    if (!mobyHost) return;
    const to = mobyOut ? mobyWin : mobyTab;
    if (to && mobyHost.parentNode !== to) to.appendChild(mobyHost);
    // large, it fills its window edge to edge
    mobyHost.classList.toggle("moby-out", Boolean(mobyOut));
  }, [mobyHost, mobyOut, mobyWin, mobyTab]);
  // only one large window at a time: the note going large brings Moby home
  useEffect(() => {
    if (board) setMobyOut(false);
  }, [board]);
  // a test is taken alone (owner, 2026-12-19): Moby, the note and the side panel step away while it is open
  useEffect(() => {
    if (!testOpen) return;
    setMobyOut(false);
    setBoard(null);
    setSide("contents");
  }, [testOpen, setSide]);
  const growMoby = (as?: "float") => {
    setBoard(null);
    setMobyOut(as ?? "large");
  };
  /** A page of the slides opens in the note and the lesson stays; anything else is in the lesson itself. */
  const goToPlace = (to: LessonPlace) => (to.file ? openNote(`file:${to.file}`, to.page) : goTo(to));
  // a file asked for in the address, from an answer in another course
  useEffect(() => {
    const name = search?.get("file");
    const file = name && chapter?.files.find((f) => f.name === name);
    if (file) openNote(`file:${file.url}`, numberOf(search?.get("page")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const noteKey = () => {
    const last = memory.current.key ?? "";
    if (/^(notes|doc):/.test(last)) return last;
    // a picture or a PDF of its own, for as long as its lesson is open
    if (last === asked.key && asked.key.startsWith("file:") && asked.item === itemId) return last;
    return `lesson:${chapter.id}`;
  };
  const savedNote = useCallback((key: string) => setDrawn((d) => ({ ...d, [key]: new Date().toISOString() })), []);
  /** where it stands: on the right, the lesson has one column to itself */
  const [edge, setEdge] = useState<BoardEdge>(null);
  /** Writing beside the lesson: only the lesson itself stays, the rest waits. */
  const quiet = edge !== null;
  const [more, setMore] = useState(false);
  const [drawn, setDrawn] = useState<Record<string, string>>({});
  const boards = useMemo(() => ({ ...Object.fromEntries(view.boards.map((b) => [b.key, b.updatedAt])), ...drawn }), [view.boards, drawn]);

  /** some chapter of this course has slides, so the board is all of them in a row */
  const slides = useMemo(
    () => view.chapters.some((c) => c.items.some((i) => i.kind === "PDF" && i.mediaUrl) || c.files.some((f) => fileType(f.name)?.mime === "application/pdf")),
    [view.chapters],
  );

  const column = useRef<HTMLDivElement>(null);
  const beside = useRef<HTMLElement>(null);
  const below = useRef<HTMLDivElement>(null);
  const topWas = useRef(0);
  const edgeWas = useRef<BoardEdge>(null);
  // The second column comes and goes at once; the lesson gives up or takes back
  // its width little by little, at the pace of the board.
  useLayoutEffect(() => {
    const was = edgeWas.current;
    edgeWas.current = edge;
    if (was === edge) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (edge) setMore(false);
    if (edge && !was) scrollTo({ top: 0 });
    if (calm) return;
    const time = { duration: 460, easing: "cubic-bezier(.22,.9,.28,1)" };
    // from where the lesson stood to where it stands now
    const up = topWas.current - (stage.current?.getBoundingClientRect().top ?? 0);
    if (Math.abs(up) < innerHeight) stage.current?.animate([{ transform: `translateY(${up}px)` }, { transform: "none" }], time);
    if ((edge === "right" || was === "right") && matchMedia("(min-width: 1024px)").matches) {
      const aside = 380 + 24;
      column.current?.animate([{ marginRight: `${edge === "right" ? aside : -aside}px` }, { marginRight: "0px" }], time);
    }
    const come = [{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }];
    beside.current?.animate(come, { duration: 620, easing: "ease-out" });
    below.current?.animate(come, { duration: 620, easing: "ease-out" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edge]);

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
    if (variant === "post" && data.passed) setToTell(true);
    router.refresh();
  };

  // the chest opens by itself when it is reached: at the end of the last
  // chapter, or on the way to the post-test (owner, 2026-12-17)
  const ended = from !== null && item.kind === "chapter" && part?.id === from;
  const chestWaits = !!quest?.chest?.points && quest.chest.state === "ready" && !chestTried;
  const reachesChest = chestWaits && (ended || item.kind === "test") && !testOpen && !award && !conquest;
  useEffect(() => {
    if (!reachesChest) return;
    setAtChest(true);
    const id = window.setTimeout(() => {
      setChestTried(true);
      setChestOpen(true);
    }, 1700);
    return () => window.clearTimeout(id);
  }, [reachesChest]);

  // the score, the answers and the certificate come first; then the stronghold
  useEffect(() => {
    if (!toTell || award || testOpen || quest?.state !== "cleared") return;
    setToTell(false);
    if (!conquestSeen(quest.id)) setConquest(true);
  }, [toTell, award, testOpen, quest]);

  /* -------------------------------------------------------------- render */

  const backLink = <BackLink href="/lms" className="mb-3" />;

  // progress and problems go to the app-wide toast, like everywhere else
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

  if (!chapter || !part) {
    return (
      <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
        {backLink}
        <PageHeading title={courseTitle} />
        <Card className="p-8 text-center text-sm text-muted">
          {chapters.length
            ? tt("This chapter has nothing in it yet. Please come back later.", "บทนี้ยังไม่มีเนื้อหา กรุณากลับมาใหม่ภายหลัง")
            : tt("This course has no chapters yet", "หลักสูตรนี้ยังไม่มีบทเรียน")}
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
                "Levels are taken one at a time. This course opens once you have completed the courses below, from top to bottom.",
                "เรียนไปทีละระดับ ข้ามไม่ได้ คอร์สนี้จะเปิดเมื่อคุณเรียนคอร์สด้านล่างจบ โดยเรียนจากบนลงล่าง",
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
                        <span className="mr-2 rounded-md bg-surface px-1.5 py-0.5 text-xs text-muted">{tt(`Level ${r.level}`, `ระดับ ${r.level}`)}</span>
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
  const passedNow = passed || view.certificate !== null;
  const path = (
    <CoursePath
      slug={view.slug}
      biome={biome}
      quest={quest}
      chapters={chapters}
      shorts={shorts}
      documents={documents}
      open={item.kind === "chapter" ? { kind: "chapter", id: chapter.id, item: part.id } : item}
      begun={settled}
      isDone={isDone}
      isItemDone={isItemDone}
      isLocked={isLocked}
      toReview={toReview}
      doneCount={doneCount}
      mobyAt={atChest ? "chest" : undefined}
      passed={passedNow}
      onOpen={pickItem}
      onChest={() => setChestOpen(true)}
      onConquest={() => setConquest(true)}
    />
  );
  const bar = <QuestBar biome={biome} quest={quest} title={courseTitle} hits={hits} struck={justDone.length} quiet={quiet} />;
  // the overview: before the pre-test, and when its stop is pressed afterwards
  if (!settled || testOpen === "pre" || (item.kind === "test" && item.pre)) {
    return (
      <Ground biome={biome}>
        {bar}
        {/* before the pre-test: the whole course first; once begun, the same
            overview with the trail beside it to go anywhere (owner, 2026-12-19) */}
        <div className={cn("mt-4", settled && "flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-6")}>
          <CourseOverview
            side={pick(lang, biome.nameEn, biome.nameTh)}
            passMark={PASS_MARK}
            ai={view.aiEnabled}
            title={courseTitle}
            description={pick(lang, view.descriptionEn ?? "", view.descriptionTh) || null}
            chapters={chapters}
            biome={biome}
            goal={view.goals[0] ? `${pick(lang, view.goals[0].competencyNameEn, view.goals[0].competencyNameTh)}, ${tt(`level ${view.goals[0].fromLevel} to ${view.goals[0].toLevel}`, `ระดับ ${view.goals[0].fromLevel} ถึง ${view.goals[0].toLevel}`)}` : null}
            onStart={() => setTestOpen("pre")}
            started={
              settled
                ? {
                    preScore: view.preScore,
                    cleared: doneCount + 1 + Number(passedNow),
                    isDone,
                    isLocked,
                    onContinue: () => (allDone ? pickItem({ kind: "test" }) : pickItem({ kind: "chapter", id: (chapters.find((c) => !isDone(c.id)) ?? chapters[0]!).id })),
                    onOpen: (id, it) => pickItem({ kind: "chapter", id, item: it }),
                  }
                : undefined
            }
          />
          {settled ? <aside className="max-lg:h-[min(72dvh,620px)] lg:sticky lg:top-[72px] lg:h-[calc(100dvh-170px)]">{path}</aside> : null}
        </div>

        <CourseTestModal
          open={testOpen === "pre"}
          onClose={() => setTestOpen(null)}
          title={courseTitle}
          slug={view.slug}
          variant="pre"
          onRecorded={(data, review) => testRecorded("pre", data, review)}
          onError={setError}
        />
      </Ground>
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
      ? item.pre
        ? tt("Your pre-test result", "ผลแบบทดสอบก่อนเรียน")
        : tt("Post-test and certificate", "แบบทดสอบหลังเรียนและใบรับรอง")
      : openDoc
        ? pick(lang, openDoc.titleEn, openDoc.titleTh)
        : itemTitle(lang, chapter, part);
  /** more than one thing in this chapter: each is numbered and named */
  const several = parts.length > 1;
  const partNo = `${chapterIndex + 1}.${partIndex + 1}`;
  const placeHere =
    place && (openDoc ? place.documentId === openDoc.id : !place.documentId && place.chapterId === chapter.id && (!place.itemId || place.itemId === part.id)) ? place : null;
  // a written document is its own summary
  const summed = item.kind === "chapter" && (several || part.kind === "VIDEO" || Boolean(part.mediaUrl)) && (bullets.length > 0 || chapter.summaryEn);

  return (
    <Ground biome={biome}>
      {bar}
      {board ? (
        <Whiteboard
          boardKey={board}
          onClose={() => {
            setBoard(null);
            setBig(undefined);
          }}
          start={big}
          lesson={item.kind === "chapter" ? chapter.id : null}
          finished={doneCount}
          onEdge={(to) => {
            topWas.current = stage.current?.getBoundingClientRect().top ?? 0;
            setEdge(to);
          }}
          onSaved={savedNote}
          memory={memory.current}
          asked={asked.n}
        />
      ) : null}
      {mobyOut ? (
        <PanelWindow
          store="1moby-moby-place"
          label={tt("Ask Moby", "ถามโมบี้")}
          start={mobyOut === "float" ? "float" : undefined}
          onClose={() => {
            setMobyOut(false);
            setSide("ai");
          }}
          onEdge={(to) => {
            topWas.current = stage.current?.getBoundingClientRect().top ?? 0;
            setEdge(to);
          }}
        >
          {(frame, close) => (
            <>
              <header
                {...frame.bar}
                className={cn("flex shrink-0 select-none items-center gap-2 border-b border-line py-1 pl-3 pr-1.5", frame.floating && "cursor-grab touch-none active:cursor-grabbing")}
              >
                <Moby still land={biome.id} className="-my-1 w-7" />
                <p className="min-w-0 flex-1 truncate text-sm font-bold">{tt("Ask Moby", "ถามโมบี้")}</p>
                <ModeSwitch frame={frame} label={tt("Where Moby stands", "ตำแหน่งโมบี้")} />
                <button
                  type="button"
                  onClick={close}
                  aria-label={tt("Put Moby back in its tab", "ย่อโมบี้กลับเข้าแท็บ")}
                  title={tt("Put Moby back in its tab", "ย่อโมบี้กลับเข้าแท็บ")}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink pointer-coarse:size-11"
                >
                  <X size={19} />
                </button>
              </header>
              <div ref={setMobyWin} className="min-h-0 flex-1" />
            </>
          )}
        </PanelWindow>
      ) : null}
      {mobyHost
        ? createPortal(<AiStudyPanel course={view} chapter={chapter} itemId={part.id} document={openDoc} here={here} onGo={goToPlace} handle={ai} land={biome.id} />, mobyHost)
        : null}

      {/* Wide: the lesson on the left, the contents and the assistant beside it.
          On a phone the same parts follow one another, the assistant right
          under the lesson it talks about. */}
      <div className={cn("mt-4 flex flex-col gap-4 lg:grid lg:items-start lg:gap-6", edge === "right" ? "lg:grid-cols-1" : "lg:grid-cols-[minmax(0,1fr)_380px]")}>
        <div ref={column} className="max-lg:contents">
          <div
            ref={stage}
            className={cn(
              "min-w-0 max-lg:order-1",
              // the video stays in sight on a phone while the chat or the transcript is read
              item.kind === "chapter" && part.kind === "VIDEO" && "max-lg:sticky max-lg:z-20 max-lg:-mx-4 max-lg:bg-white sm:max-lg:mx-0",
              quiet ? "max-lg:top-0" : "max-lg:top-[60px]",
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
                {passedNow && quest ? (
                  <div className="flex flex-wrap items-center gap-4 rounded-2xl p-4 text-white sm:p-5" style={{ background: `linear-gradient(120deg, ${biome.main}, ${biome.edge})` }}>
                    <Moby mood="happy" land={biome.id} className="w-[76px] shrink-0" />
                    <div className="min-w-0 flex-1 basis-52">
                      <p className="text-lg font-bold leading-snug">
                        {quest.state === "cleared"
                          ? tt(`${quest.nameEn} is yours`, `พิชิต ${quest.nameTh ?? quest.nameEn} แล้ว`)
                          : tt("This course is cleared", "เคลียร์คอร์สนี้แล้ว")}
                      </p>
                      <p className="mt-0.5 text-sm text-white/90">
                        {quest.next
                          ? `${tt("Next", "ต่อไป")}: ${pick(lang, quest.next.titleEn, quest.next.titleTh)}`
                          : quest.state === "cleared"
                            ? tt("Every stop in this stronghold is done.", "เคลียร์ครบทุกด่านในป้อมนี้แล้ว")
                            : tt(`${quest.total - quest.done} left in this stronghold`, `เหลืออีก ${quest.total - quest.done} ในป้อมนี้`)}
                      </p>
                    </div>
                    {quest.next || quest.state === "cleared" ? (
                      <button
                        type="button"
                        onClick={() => (quest.next ? travel(`/lms/${quest.next.slug}`, biome.id) : setConquest(true))}
                        className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#ffb81f] px-5 text-base font-bold text-[#4a2c00] shadow-[0_4px_0_#c98500] transition-transform active:translate-y-0.5"
                      >
                        {quest.next ? tt("Go on to the next course", "เรียนคอร์สถัดไป") : tt("See what is next", "ดูว่าไปไหนต่อ")} <ArrowRight size={18} />
                      </button>
                    ) : null}
                  </div>
                ) : null}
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
              <DocumentPanel key={openDoc.id} doc={openDoc} place={placeHere} here={here} onAsk={view.aiEnabled ? askAbout : undefined} onFinished={() => router.refresh()} />
            ) : (
              <ChapterContent
                key={part.id}
                course={view}
                chapter={chapter}
                item={part}
                number={several ? partNo : tt(`Chapter ${chapterIndex + 1}`, `บทที่ ${chapterIndex + 1}`)}
                complete={partDone}
                place={placeHere}
                here={here}
                onReach={(percent) => setWatched({ id: part.id, percent })}
                onComplete={() => completeItem(part.id)}
                onEnd={() => setFrom(part.id)}
                onAsk={view.aiEnabled ? askAbout : undefined}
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
                    : several
                      ? tt(
                          `${partNo} · Chapter ${chapterIndex + 1} of ${chapters.length} · ${part.minutes} min`,
                          `${partNo} · บทที่ ${chapterIndex + 1} จาก ${chapters.length} · ${part.minutes} นาที`,
                        )
                      : tt(
                          `Chapter ${chapterIndex + 1} of ${chapters.length} · ${part.minutes} min`,
                          `บทที่ ${chapterIndex + 1} จาก ${chapters.length} · ${part.minutes} นาที`,
                        )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {item.kind === "chapter" ? (
                  <>
                    <Button
                      variant="outline"
                      aria-label={tt("Previous", "ก่อนหน้า")}
                      onClick={() => before && pickItem(before)}
                      disabled={!before}
                    >
                      <ArrowLeft size={16} />
                    </Button>
                    {partDone ? (
                      <>
                        <span
                          className={cn(
                            "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-success",
                            justFinished && "animate-success-ring bg-success/10",
                          )}
                        >
                          <CheckCircle2 size={17} className={cn(justFinished && "animate-celebrate")} /> {tt("Done", "เรียนจบแล้ว")}
                        </span>
                        <GoOn
                          key={part.id}
                          biome={biome}
                          auto={playOn && from === part.id && !chestOpen && !chestWaits}
                          onStay={() => setFrom(null)}
                          onGo={() => pickItem(onward.to, true)}
                        >
                          {onward.label}
                        </GoOn>
                      </>
                    ) : (
                      <>
                        {part.kind === "VIDEO" && part.mediaUrl ? (
                          // a video is finished by watching it (owner, 2026-12-20): there is nothing to press
                          <WatchedSoFar percent={watched.id === part.id ? watched.percent : part.watch?.durationSec ? Math.floor((part.watch.reachedSec / part.watch.durationSec) * 100) : 0} saving={pending} />
                        ) : (
                          <Button disabled={pending} onClick={() => completeItem(part.id)}>
                            <IconSwap on={pending} whenOn={<Loader2 size={16} className="animate-spin" />} whenOff={<Check size={16} />} />
                            {tt("Mark as done", several ? `เรียน ${partNo} จบแล้ว` : "เรียนจบบทนี้แล้ว")}
                          </Button>
                        )}
                        {/* the rest of the chapter can be taken in any order; the next chapter waits for this one */}
                        {several ? (
                          <Button
                            variant="outline"
                            aria-label={tt("Next", "ถัดไป")}
                            disabled={!parts[partIndex + 1]}
                            onClick={() => pickItem({ kind: "chapter", id: chapter.id, item: parts[partIndex + 1]!.id })}
                          >
                            <ArrowRight size={16} />
                          </Button>
                        ) : null}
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

          {/* no list of the chapter's pieces under the lesson (owner, 2026-12-19):
              Next and the dots on the path are the way through them */}

          {/* -------------------------------------------- what it was about */}
          {quiet && item.kind === "chapter" ? (
            <div className="max-lg:order-4 lg:mt-4">
              <button
                type="button"
                aria-expanded={more}
                onClick={() => setMore((m) => !m)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg text-sm font-medium text-muted transition-colors hover:text-ink"
              >
                <ChevronDown size={16} className={cn("transition-transform duration-300", more && "rotate-180")} />
                {tt("Summary and transcript", "สรุปและคำบรรยาย")}
              </button>
            </div>
          ) : null}
          <div ref={below} className={cn("min-w-0 space-y-5 max-lg:order-4", quiet ? (more ? "animate-board-in lg:mt-2" : "hidden") : "lg:mt-6")}>
            <div className={cn("space-y-5 empty:hidden", quiet && "hidden")}>
            </div>
            {summed ? (
              <div id="lesson-summary" className="flex gap-3">
                <span
                  className="mt-1.5 size-0 shrink-0 border-x-[9px] border-t-[13px] border-x-transparent border-t-accent"
                  aria-hidden
                />
                <div className="min-w-0 max-w-[75ch]">
                  {several ? <p className="text-sm text-muted">{tt(`About chapter ${chapterIndex + 1}`, `สรุปบทที่ ${chapterIndex + 1}`)}</p> : null}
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
            <div className={cn("empty:hidden", quiet && "hidden")}>
            {openDoc ? (
              <LessonFiles key={`files-${openDoc.id}`} title={title} own={{ url: openDoc.fileUrl, bytes: openDoc.fileBytes }} files={[]} boards={boards} onBoard={openNote} />
            ) : item.kind === "chapter" ? (
              <LessonFiles
                key={`files-${part.id}`}
                title={title}
                own={part.kind === "PDF" && part.mediaUrl ? { url: part.mediaUrl, bytes: part.mediaBytes ?? 0 } : null}
                files={chapter.files}
                board={`lesson:${chapter.id}`}
                boards={boards}
                slides={slides}
                onBoard={openNote}
                onSlides={openLarge}
              />
            ) : null}
            </div>
            {item.kind === "chapter" ? <TranscriptList key={part.id} item={part} quote={placeHere} /> : null}

            {view.goals.length && !quiet ? (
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
        <aside
          ref={beside}
          className={cn(
            "flex min-h-0 flex-col gap-2.5 max-lg:isolate max-lg:order-3 lg:sticky lg:top-[72px] lg:h-[calc(100dvh-164px)]",
            // the video, the bar above and the menu below leave the note this much, so its tools are in sight
            side === "note" && item.kind === "chapter" && part.kind === "VIDEO"
              ? "max-lg:h-[clamp(350px,calc(100dvh-56.25vw-190px),620px)]"
              : "max-lg:h-[min(72dvh,620px)]",
            (quiet || testOpen) && "hidden",
          )}
        >
          <Tabs
            value={side}
            onChange={setSide}
            className="flex shrink-0 [&>button]:flex-1 [&>button]:whitespace-nowrap [&>button]:px-1 [&>button:last-child]:flex-[.5]"
            options={[
              {
                value: "contents",
                label: (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <MapIcon size={15} /> {tt("The way", "เส้นทาง")}
                  </span>
                ),
              },
              ...(view.aiEnabled ? [{
                value: "ai" as const,
                label: (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <Moby still land={biome.id} className="-my-1 w-6" /> {tt("Ask Moby", "ถามโมบี้")}
                  </span>
                ),
              }] : []),
              {
                value: "note",
                label: (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <Easel className="-my-1 h-[22px] w-[18px]" /> {tt("Note", "โน้ต")}
                  </span>
                ),
              },
            ]}
          />
          {/* both stay in place, so a conversation is still there after a look at the contents */}
          <div className="relative min-h-0 flex-1">
            <div inert={side !== "contents"} className={cn("absolute inset-0 transition-opacity duration-200", side !== "contents" && "opacity-0")}>
              {path}
            </div>
            <div inert={side !== "ai"} className={cn("absolute inset-0 flex flex-col gap-1.5 transition-opacity duration-200", side !== "ai" && "opacity-0")}>
              {mobyOut ? (
                <div className="grid flex-1 place-content-center justify-items-center gap-3 rounded-xl border border-line bg-white p-6 text-center text-sm text-muted">
                  {mobyOut === "float" ? tt("Moby is floating over the page.", "โมบี้ลอยอยู่เหนือหน้า") : tt("Moby is open large.", "โมบี้เปิดอยู่แบบใหญ่")}
                  <Button variant="outline" size="sm" onClick={() => setMobyOut(false)}>
                    {tt("Bring it back here", "ย่อกลับมาตรงนี้")}
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex shrink-0 items-center justify-end gap-1.5">
                    <GrowButtons onGrow={growMoby} />
                  </div>
                  <div ref={setMobyTab} className="min-h-0 flex-1" />
                </>
              )}
            </div>
            {/* one board at a time: while the large one is open this waits for it */}
            {side === "note" && !board ? (
              <div className="animate-board-in absolute inset-0 flex flex-col overflow-hidden rounded-xl border border-line bg-white">
                <SmallBoard
                  key={asked.n}
                  boardKey={noteKey()}
                  lesson={item.kind === "chapter" ? chapter.id : null}
                  finished={doneCount}
                  memory={memory.current}
                  asked={asked.n}
                  onSaved={savedNote}
                  onExpand={(key, as) => {
                    setBig(as);
                    setBoard(key);
                  }}
                />
              </div>
            ) : side === "note" ? (
              <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 rounded-xl border border-line bg-white p-6 text-center text-sm text-muted">
                {tt("Your note is open large.", "โน้ตเปิดอยู่แบบใหญ่")}
                <Button variant="outline" size="sm" onClick={() => setBoard(null)}>
                  {tt("Bring it back here", "ย่อกลับมาตรงนี้")}
                </Button>
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      {award ? <CertificateScene data={award} onClose={() => setAward(null)} /> : null}
      {conquest && quest ? <ConquestScene quest={quest} onClose={closeConquest} /> : null}
      {chestOpen && quest?.chest ? (
        <ChestScene
          home={() => null}
          open={async () => {
            const res = await openPlanChestAction({ key: quest.key, courseId: view.courseId }).catch(() => null);
            if (!res?.ok) {
              notify(tt("Could not open it. Please try again.", "เปิดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"), "error");
              return null;
            }
            router.refresh();
            return res.points || quest.chest!.points;
          }}
          onClose={() => {
            setChestOpen(false);
            setChestTried(true);
            if (item.kind === "test") setAtChest(false);
          }}
        />
      ) : null}

      <CourseTestModal
        open={testOpen === "post"}
        onClose={() => setTestOpen(null)}
        title={courseTitle}
        slug={view.slug}
        variant="post"
        onRecorded={(data, review) => testRecorded("post", data, review)}
        onError={setError}
      />
    </Ground>
  );
}

/** The ground a lesson stands on: the pale of its land, to every edge of the page. */
function Ground({ biome, children }: { biome: Biome; children: ReactNode }) {
  return (
    <div className="page-wash lesson-ground -mb-16 min-h-full pb-16" style={{ background: biome.wash }}>
      <div className="mx-auto max-w-[1560px] px-4 pb-6 pt-4 sm:px-6 lg:px-8">{children}</div>
    </div>
  );
}


/**
 * On to the next part. Right after finishing one it goes by itself when the
 * bar in the button is full, unless the learner says to stay.
 */
function GoOn({ biome, auto, onGo, onStay, children }: { biome: Biome; auto: boolean; onGo: () => void; onStay: () => void; children: ReactNode }) {
  const { tt } = useT();
  return (
    <>
      {auto ? (
        <Button variant="outline" onClick={onStay}>
          {tt("Stay here", "อยู่ตรงนี้ก่อน")}
        </Button>
      ) : null}
      <button
        type="button"
        onClick={onGo}
        className="relative inline-flex min-h-10 items-center gap-2 overflow-hidden rounded-lg px-4 text-sm font-bold text-white transition-transform active:translate-y-0.5 max-lg:min-h-11"
        style={{ background: biome.main }}
      >
        {auto ? <i aria-hidden className="go-on-fill absolute inset-0 origin-left bg-white/30" onAnimationEnd={() => !document.hidden && onGo()} /> : null}
        <span className="relative">{children}</span>
        <ArrowRight size={16} className="relative" />
      </button>
    </>
  );
}

/** Stands where the button to go on will be, until the video has been watched. */
function WatchedSoFar({ percent, saving }: { percent: number; saving: boolean }) {
  const { tt } = useT();
  return (
    <span className="inline-flex min-h-10 items-center gap-2.5 rounded-lg bg-surface px-3 text-sm text-muted">
      {saving ? (
        <Loader2 size={18} className="animate-spin text-brand" />
      ) : (
        <svg viewBox="0 0 20 20" aria-hidden className="size-[18px] shrink-0 -rotate-90">
          <circle cx="10" cy="10" r="8" fill="none" strokeWidth="3" className="stroke-line-2" />
          <circle
            cx="10"
            cy="10"
            r="8"
            fill="none"
            strokeWidth="3"
            pathLength={100}
            strokeDasharray={`${percent} 100`}
            className={percent ? "stroke-brand" : "stroke-transparent"}
          />
        </svg>
      )}
      <span>
        <b className="font-bold tabular-nums text-ink">{tt(`${percent}% watched`, `ดูแล้ว ${percent}%`)}</b>
        <span className="ml-1.5">{tt("Watch to the end to go on", "ดูให้จบเพื่อไปต่อ")}</span>
      </span>
    </span>
  );
}
