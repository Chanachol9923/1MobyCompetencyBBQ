"use client";

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref, type RefObject } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  FileText,
  Info,
  ListChecks,
  PenLine,
  Play,
  PlayCircle,
  RotateCcw,
  ScrollText,
  Search,
  Trophy,
  XCircle,
} from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Moby } from "./Moby";
import { pick } from "./model";
import { placesOf, readAnswer, type AnswerSource } from "./answer";
import { chatLangOf, type ChatLang } from "./chat-lang";
import { clock, type LessonPlace, type Whereabouts } from "./lesson-place";
import type { DocumentCard } from "./media-types";
import type { PlayerChapter, PlayerView } from "@/server/learning";

/** The assistant only ever reads the chapter rows it was handed. */
type Chapter = PlayerChapter;
type Land = "forest" | "forge" | "peaks";
type Course = Pick<PlayerView, "courseId" | "titleEn" | "titleTh" | "chapters">;

/* ---------------------------------------------------------------- message */

type QuizQuestion = {
  stem: string;
  options: string[];
  answerIndex: number;
  /** why the answer is right (AI quizzes) */
  explain?: string;
  /** where in the chapter the answer is, and the line that says it */
  sec?: number | null;
  page?: number | null;
  /** the piece of the chapter it is in */
  itemId?: string | null;
  /** the PDF that comes with the chapter, when the page is in one */
  file?: { url: string; name: string } | null;
  quote?: string | null;
};

type AiMessage =
  | { id: string; role: "user"; kind: "text"; text: string }
  | { id: string; role: "ai"; kind: "text"; text: string }
  | { id: string; role: "ai"; kind: "bullets"; text: string; bullets: string[] }
  | {
      id: string;
      role: "ai";
      kind: "quiz";
      text: string;
      questions: QuizQuestion[];
      /** the chapter it is about, which may not be the open one any more */
      chapterId: string;
      /** being written by the AI */
      loading?: boolean;
    }
  | {
      id: string;
      role: "ai";
      kind: "answer";
      /** streamed in as it is written */
      text: string;
      sources: AnswerSource[];
      streaming: boolean;
    };

let seq = 0;
const nextId = () => `m${++seq}`;

/* ---------------------------------------------------------- canned answers */

const STOP = new Set([
  "the","a","an","is","are","of","to","and","or","in","on","for","with","what",
  "how","why","do","does","this","that","it","i","me","my","you","your","can",
  "should","about","chapter","tell","explain","which","when","who","be","was",
]);

function keywords(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

function bestBullet(question: string, bullets: string[]) {
  const qs = keywords(question);
  if (!qs.length) {
    // Thai (and any non-latin script) has no latin keywords to score, so fall
    // back to a plain substring match on the longer tokens of the question.
    const tokens = question
      .split(/\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);
    return (
      bullets.find((b) => tokens.some((tk) => b.includes(tk))) ?? null
    );
  }
  const scored = bullets.map((bullet) => {
    const bs = new Set(keywords(bullet));
    return { bullet, score: qs.reduce((a, w) => a + (bs.has(w) ? 1 : 0), 0) };
  });
  const best = scored.sort((a, b) => b.score - a.score)[0];
  return best && best.score > 0 ? best.bullet : null;
}

type Lang = "en" | "th";

const bulletsOf = (ch: Chapter, lang: Lang) =>
  lang === "th" && ch.bulletsTh.length ? ch.bulletsTh : ch.bulletsEn;
const titleOf = (ch: Chapter, lang: Lang) => pick(lang, ch.titleEn, ch.titleTh);
const summaryOf = (ch: Chapter, lang: Lang) =>
  pick(lang, ch.summaryEn ?? ch.titleEn, ch.summaryTh);
const courseTitleOf = (c: Course, lang: Lang) => pick(lang, c.titleEn, c.titleTh);

function buildQuiz(course: Course, chapter: Chapter, lang: Lang): QuizQuestion[] {
  const others = course.chapters
    .filter((c) => c.id !== chapter.id)
    .flatMap((c) => bulletsOf(c, lang));
  const fallback =
    lang === "th"
      ? ["ข้ามการทบทวนงานเมื่อรอบการทำงานผ่านไปด้วยดี", "รอให้คนอื่นหยิบยกความเสี่ยงขึ้นมาเอง"]
      : [
          "Skips the retrospective when the sprint went well.",
          "Waits for someone else to raise the risk.",
        ];
  const pool = others.length ? others : fallback;

  const stems =
    lang === "th"
      ? [
          `บทเรียน "${titleOf(chapter, lang)}" ต้องการพฤติกรรมแบบใด`,
          `สรุปของบทนี้คือ "${summaryOf(chapter, lang)}" — ข้อใดคือแนวปฏิบัติที่ตามมา`,
          `เลือกข้อความที่เป็นของบทเรียนนี้`,
        ]
      : [
          `Which behaviour does "${titleOf(chapter, lang)}" actually ask for?`,
          `The chapter summary is "${summaryOf(chapter, lang)}" — which practice follows from it?`,
          `Pick the statement that belongs to this chapter.`,
        ];

  return bulletsOf(chapter, lang).slice(0, 3).map((correct, i) => {
    const distractors = [pool[i % pool.length]!, pool[(i + 1) % pool.length]!];
    const options = [correct, ...distractors.filter((d) => d !== correct)];
    // deterministic rotation so the answer is not always first
    const shift = i % options.length;
    const rotated = [...options.slice(shift), ...options.slice(0, shift)];
    return {
      stem: stems[i] ?? stems[0]!,
      options: rotated,
      answerIndex: rotated.indexOf(correct),
    };
  });
}

/* ------------------------------------------------------------------ panel */

export type AiPanelHandle = { ask: (question: string) => void };

/**
 * The study assistant, beside the lesson. The panel fills the height it is
 * given and never grows: only the conversation scrolls. It follows what is
 * being written while the reader is at the end, and stays put the moment they
 * scroll up, with a button back to the latest.
 */
export function AiStudyPanel({
  course,
  chapter,
  itemId,
  document: openDoc,
  here,
  onGo,
  handle,
  land,
}: {
  course: Course;
  chapter: Chapter;
  /** the piece of the chapter that is open */
  itemId: string | undefined;
  /** the document of the course that is open instead of the chapter */
  document: DocumentCard | null;
  here: RefObject<Whereabouts>;
  /** show a cited place */
  onGo: (place: LessonPlace) => void;
  handle?: Ref<AiPanelHandle>;
  /** the land this course is in, for what Moby wears */
  land?: Land;
}) {
  const { tt, lang: menuLang } = useT();
  /** the language the learner types in, which the assistant keeps to */
  const [chatLang, setChatLang] = useState<ChatLang | null>(null);
  const lang: ChatLang = chatLang ?? menuLang;
  const say = (en: string, th: string) => (lang === "th" ? th : en);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  /* ---- staying at the latest message */
  const following = useRef(true);
  const [away, setAway] = useState(false);
  const toEnd = useCallback((smooth: boolean) => {
    const el = listRef.current;
    if (!el) return;
    following.current = true;
    setAway(false);
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);
  useEffect(() => {
    const inner = innerRef.current;
    const el = listRef.current;
    if (!inner || !el) return;
    // at once, never gliding: a glide restarted by every new word is what makes a chat jump about
    const ro = new ResizeObserver(() => {
      if (following.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(inner);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const chapterNo = useMemo(
    () => course.chapters.findIndex((c) => c.id === chapter.id) + 1,
    [course.chapters, chapter.id],
  );

  const chTitle = titleOf(chapter, lang);
  const chSummary = summaryOf(chapter, lang);
  const chBullets = bulletsOf(chapter, lang);
  const labels = {
    quiz: say("Quick quiz", "แบบทดสอบสั้น"),
    summarize: say("Summarize", "สรุปเนื้อหา"),
  };

  const push = (...msgs: AiMessage[]) => {
    // what the learner sends is always brought into view; a reply only while they follow
    if (msgs.some((m) => m.role === "user")) following.current = true;
    setMessages((prev) => [...prev, ...msgs]);
  };

  /** questions already asked, so "another set" asks new ones */
  const asked = useRef<string[]>([]);
  const [quizBusy, setQuizBusy] = useState(false);

  const quickQuiz = async () => {
    if (quizBusy) return;
    const id = nextId();
    const intro = say(
      `Three questions on chapter ${chapterNo} — ${chTitle}. Pick an answer to check it.`,
      `คำถามสามข้อจากบทที่ ${chapterNo} — ${chTitle} เลือกคำตอบเพื่อตรวจได้ทันที`,
    );
    push(
      { id: nextId(), role: "user", kind: "text", text: labels.quiz },
      { id, role: "ai", kind: "quiz", text: intro, questions: [], chapterId: chapter.id, loading: true },
    );
    setQuizBusy(true);
    const settle = (patch: Partial<Extract<AiMessage, { kind: "quiz" }>> | null, error?: string) =>
      setMessages((prev) =>
        prev.map((m) =>
          m.id !== id
            ? m
            : patch
              ? ({ ...m, ...patch, loading: false } as AiMessage)
              : { id, role: "ai", kind: "text", text: error ?? say("Something went wrong.", "เกิดข้อผิดพลาด") },
        ),
      );
    try {
      const res = await fetch("/api/learn/quiz", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ courseId: course.courseId, chapterId: chapter.id, lang, pageLang: menuLang, avoid: asked.current.slice(-12) }),
      });
      if (res.status === 503) {
        // the assistant is not switched on: a quiz from the chapter's own points
        const questions = buildQuiz(course, chapter, lang);
        if (questions.length) settle({ questions });
        else settle(null, say("This chapter has no quiz yet.", "บทนี้ยังไม่มีแบบทดสอบ"));
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        questions?: QuizQuestion[];
        remaining?: number;
        error?: string;
      };
      if (!res.ok || !data.questions?.length) {
        settle(null, data.error);
        return;
      }
      asked.current.push(...data.questions.map((q) => q.stem));
      if (typeof data.remaining === "number") setRemaining(data.remaining);
      settle({ questions: data.questions });
    } catch {
      settle(null, say("The assistant could not be reached. Try again.", "ติดต่อผู้ช่วยไม่ได้ ลองใหม่อีกครั้ง"));
    } finally {
      setQuizBusy(false);
    }
  };

  const summarize = () => {
    // one written ahead of time is of one video; a chapter with more to it is read as a whole
    const t = openDoc || chapter.items.length !== 1 ? null : chapter.items[0]!.transcript;
    const summary = t ? (lang === "th" ? t.summaryTh : t.summaryEn) : null;
    if (!t || !summary) {
      // nothing written ahead of time: the assistant reads it now
      void ask(
        openDoc
          ? say("Summarize this document", "สรุปเอกสารนี้ให้หน่อย")
          : say("Summarize this chapter", "สรุปบทนี้ให้หน่อย"),
      );
      return;
    }
    push(
      { id: nextId(), role: "user", kind: "text", text: labels.summarize },
      { id: nextId(), role: "ai", kind: "bullets", text: summary, bullets: lang === "th" ? t.keyPointsTh : t.keyPointsEn },
    );
  };

  const [busy, setBusy] = useState(false);

  const update = (id: string, patch: Partial<Extract<AiMessage, { kind: "answer" }>>) =>
    setMessages((prev) => prev.map((m) => (m.id === id && m.kind === "answer" ? { ...m, ...patch } : m)));

  /** Ask the real assistant; false when it is not switched on. */
  const askAi = async (question: string): Promise<boolean> => {
    const history = messages
      .filter((m) => m.kind === "text" || m.kind === "answer")
      .slice(-6)
      .map((m) => ({ role: m.role === "user" ? ("user" as const) : ("assistant" as const), content: m.text }));
    const id = nextId();
    setBusy(true);
    // the reply has its place from the first moment; what happens fills it in
    push({ id, role: "ai", kind: "answer", text: "", sources: [], streaming: true });
    const instead = (text: string) =>
      setMessages((prev) => prev.map((m) => (m.id === id ? { id, role: "ai", kind: "text", text } : m)));
    try {
      const res = await fetch("/api/learn/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courseId: course.courseId,
          chapterId: chapter.id,
          documentId: openDoc?.id,
          itemId: openDoc ? undefined : itemId,
          ...here.current,
          question,
          lang: menuLang,
          chatLang: lang,
          history,
        }),
      });
      if (res.status === 503) {
        setMessages((prev) => prev.filter((m) => m.id !== id));
        return false;
      }
      if (!res.ok || !res.body) {
        const msg = await res.text().catch(() => "");
        instead(msg || say("Something went wrong.", "เกิดข้อผิดพลาด"));
        return true;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let gotMeta = false;
      let answer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        if (!gotMeta) {
          const nl = buffer.indexOf("\n");
          if (nl < 0) continue;
          try {
            const meta = JSON.parse(buffer.slice(0, nl)) as {
              sources: AnswerSource[];
              remaining: number;
              lang: ChatLang;
            };
            update(id, { sources: meta.sources });
            setRemaining(meta.remaining);
            setChatLang(meta.lang);
          } catch {
            /* no sources: the answer still shows */
          }
          gotMeta = true;
          buffer = buffer.slice(nl + 1);
        }
        answer += buffer;
        buffer = "";
        update(id, { text: answer });
      }
      update(id, { streaming: false });
      return true;
    } catch {
      instead(say("The assistant could not be reached. Try again.", "ติดต่อผู้ช่วยไม่ได้ ลองใหม่อีกครั้ง"));
      return true;
    } finally {
      setBusy(false);
    }
  };

  /** questions about this chapter, offered when a question falls outside the course */
  const followUps = chBullets.slice(0, 2).map((b) =>
    say(`What does "${b.replace(/[.。]$/, "")}" mean in practice?`, `"${b.replace(/[.。]$/, "")}" ในทางปฏิบัติคืออะไร`),
  );

  const send = () => {
    const text = draft.trim();
    if (text.length < 2 || busy) return;
    setDraft("");
    void ask(text);
  };

  const ask = async (text: string) => {
    if (busy) return;
    setChatLang(chatLangOf(text, lang));
    push({ id: nextId(), role: "user", kind: "text", text });
    if (await askAi(text)) return;

    // the assistant is not switched on: answer from the chapter's own points
    const hit = bestBullet(text, chBullets);
    push({
      id: nextId(),
      role: "ai",
      kind: "bullets",
      text: hit
        ? say(`Chapter ${chapterNo} covers that directly:`, `บทที่ ${chapterNo} พูดถึงเรื่องนี้โดยตรง`)
        : say(`That isn't in this chapter. Here is what it covers: ${chSummary}`, `เรื่องนี้ไม่อยู่ในบทนี้ สิ่งที่บทนี้พูดถึงคือ ${chSummary}`),
      bullets: hit ? [hit] : chBullets,
    });
  };

  const askNow = useRef(ask);
  askNow.current = ask;
  useImperativeHandle(handle, () => ({ ask: (q) => void askNow.current(q) }), []);

  // the box is as tall as what is typed, up to four lines; the conversation gives up the room
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [draft]);

  const quick =
    "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-sm font-medium text-ink transition-colors hover:border-brand hover:text-brand disabled:opacity-50 max-lg:min-h-11";

  return (
    <section aria-label={tt("Ask Moby", "ถามโมบี้")} className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-white">
      <div className="relative min-h-0 flex-1">
        <div
          ref={listRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            following.current = atEnd;
            setAway(!atEnd);
          }}
          aria-live="polite"
          className="scroll-thin absolute inset-0 overflow-y-auto overscroll-contain [overflow-anchor:none] [scrollbar-gutter:stable]"
        >
          <div ref={innerRef} className="space-y-4 p-4">
            {messages.length === 0 ? (
              <div className="pt-4">
                <Moby land={land} className="w-[104px]" />
                <h2 className="mt-3 text-lg font-bold text-ink">{tt("I'm Moby. Stuck on something?", "โมบี้เองนะ ติดตรงไหนถามได้เลย")}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {tt(
                    "Moby is an AI helper. It answers from this course's videos and documents, with a link to the exact spot, and it can make mistakes.",
                    "โมบี้เป็นผู้ช่วย AI ตอบจากวิดีโอและเอกสารของคอร์สนี้ พร้อมลิงก์ไปยังจุดที่พูดถึง และอาจผิดพลาดได้",
                  )}
                </p>
                <div className="mt-4 space-y-2">
                  {followUps.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void ask(q)}
                      className="block w-full rounded-xl border border-line px-3.5 py-2.5 text-left text-sm text-ink transition-colors hover:border-brand hover:bg-brand-tint"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, i) => (
                <MessageBubble
                  last={i === messages.length - 1}
                  key={m.id}
                  land={land}
                  working={busy || quizBusy}
                  message={m}
                  lang={lang}
                  onGo={onGo}
                  onAnotherQuiz={quizBusy ? undefined : () => void quickQuiz()}
                  suggestions={followUps}
                  onAsk={busy ? undefined : (q) => void ask(q)}
                />
              ))
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => toEnd(true)}
          inert={!away}
          className={cn(
            "absolute bottom-3 left-1/2 inline-flex min-h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-bold text-white shadow-lg transition-[opacity,transform] duration-200",
            away ? "opacity-100" : "translate-y-2 opacity-0",
          )}
        >
          <ArrowDown size={14} /> {tt("Latest", "ล่าสุด")}
        </button>
      </div>

      <div className="shrink-0 border-t border-line p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={summarize} disabled={busy} className={quick}>
            <ScrollText size={15} className="text-amber" /> {tt("Summarize", "สรุปเนื้อหา")}
          </button>
          <button type="button" onClick={() => void quickQuiz()} disabled={quizBusy} className={quick}>
            <ListChecks size={15} className="text-accent" /> {tt("Quick quiz", "แบบทดสอบสั้น")}
          </button>
          {remaining !== null ? (
            <span className="ml-auto text-xs tabular-nums text-muted">{tt(`${remaining} left today`, `เหลือ ${remaining} ครั้งวันนี้`)}</span>
          ) : null}
        </div>
        <form
          className="mt-2.5 flex items-end gap-1.5 rounded-2xl border border-line bg-white p-1.5 transition-colors focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            maxLength={800}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={tt("Ask Moby…", "ถามโมบี้…")}
            aria-label={tt("Ask the study assistant", "ถามผู้ช่วยการเรียนรู้")}
            className="scroll-thin min-h-9 min-w-0 flex-1 resize-none bg-transparent px-2.5 py-1.5 text-base leading-6 text-ink outline-none placeholder:text-muted-2"
          />
          <button
            type="submit"
            aria-label={tt("Send", "ส่ง")}
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-xl transition-colors max-lg:size-11",
              draft.trim().length > 1 && !busy ? "bg-brand text-white hover:bg-brand-dark" : "bg-surface text-muted-2",
            )}
          >
            <ArrowUp size={18} />
          </button>
        </form>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- bubbles */

function MessageBubble({
  message,
  land,
  working,
  last,
  lang,
  onGo,
  onAnotherQuiz,
  suggestions,
  onAsk,
}: {
  message: AiMessage;
  land?: Land;
  /** an answer is on its way */
  working: boolean;
  /** the latest one: only there are ways to go on offered */
  last: boolean;
  lang: ChatLang;
  onGo: (place: LessonPlace) => void;
  onAnotherQuiz?: () => void;
  suggestions: string[];
  onAsk?: (question: string) => void;
}) {
  if (message.role === "user") {
    return (
      <div className="animate-chat-in flex origin-bottom-right justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-brand px-4 py-2 text-sm text-white">
          {message.text}
        </p>
      </div>
    );
  }

  return (
    <div className="animate-chat-in flex justify-start gap-2.5">
      <Moby land={land} still={!last} mood={last && working ? "look" : "idle"} className="mt-0.5 size-9 shrink-0" />
      <div className="min-w-0 max-w-full flex-1">
        {message.kind === "answer" ? (
          <AnswerText message={message} last={last} lang={lang} onGo={onGo} suggestions={suggestions} onAsk={onAsk} />
        ) : (
          <p className="text-sm text-ink">{message.text}</p>
        )}
        {message.kind === "bullets" ? (
          <ol className="mt-3 space-y-2">
            {message.bullets.map((b, i) => (
              <li
                key={i}
                className="animate-chat-in flex gap-2.5 text-sm leading-relaxed text-ink"
                style={{ animationDelay: `${Math.min(i, 8) * 70}ms` }}
              >
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-tint text-[11px] font-bold tabular-nums text-brand">
                  {i + 1}
                </span>
                <span className="min-w-0">{b}</span>
              </li>
            ))}
          </ol>
        ) : null}
        {message.kind === "quiz" ? (
          message.loading ? (
            <Writing />
          ) : (
            <Quiz questions={message.questions} chapterId={message.chapterId} onGo={onGo} onAnother={onAnotherQuiz} />
          )
        ) : null}
      </div>
    </div>
  );
}

/** Three dots that breathe while something is on its way. */
function Dots({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex items-center gap-1", className)}>
      {[0, 1, 2].map((i) => (
        <span key={i} className="animate-think size-1.5 rounded-full bg-current" style={{ animationDelay: `${i * 160}ms` }} />
      ))}
    </span>
  );
}

function Writing() {
  const { tt } = useT();
  return (
    <div className="mt-3 space-y-2.5">
      <p className="flex items-center gap-2 text-sm text-muted">
        <Dots className="text-accent" /> {tt("Writing questions from this chapter", "กำลังออกข้อสอบจากเนื้อหาบทนี้")}
      </p>
      <div aria-hidden className="space-y-2 rounded-xl border border-line p-3">
        <div className="skeleton h-4 w-4/5 rounded" />
        <div className="skeleton h-9 rounded-lg" />
        <div className="skeleton h-9 rounded-lg" />
        <div className="skeleton h-9 rounded-lg" />
      </div>
    </div>
  );
}

/**
 * What the assistant is doing before its first word: finding the passages,
 * then writing from the ones it found, which are named as soon as they are known.
 */
function Thinking({ sources, lang }: { sources: AnswerSource[]; lang: ChatLang }) {
  const say = (en: string, th: string) => (lang === "th" ? th : en);
  const places = [...new Map(sources.map((s) => [partOf(s), s])).values()];
  const found = sources.length > 0;
  const step = "flex items-center gap-2.5 text-sm transition-colors duration-300";
  return (
    <div role="status" className="space-y-2 py-1">
      <p className={cn(step, found ? "text-muted" : "font-medium text-ink")}>
        <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", found ? "bg-success/15 text-success" : "text-brand")}>
          {found ? <Check size={13} strokeWidth={3} className="animate-pop" /> : <Search size={15} className="animate-look" />}
        </span>
        {found
          ? say(`Found it in ${places.length} ${places.length === 1 ? "place" : "places"}`, `เจอเนื้อหาที่เกี่ยวข้องใน ${places.length} แหล่ง`)
          : say("Looking through the videos and documents", "กำลังค้นในวิดีโอและเอกสารของคอร์ส")}
      </p>
      {found ? (
        <>
          <ul className="flex flex-wrap gap-1.5 pl-[30px]">
            {places.slice(0, 4).map((s, i) => {
              const Icon = s.documentId || s.sec === null ? FileText : PlayCircle;
              return (
                <li
                  key={partOf(s)}
                  className="animate-chat-in inline-flex max-w-full items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs text-muted"
                  style={{ animationDelay: `${i * 80}ms` }}
                >
                  <Icon size={12} className="shrink-0 text-brand" />
                  <span className="max-w-[12rem] truncate">{s.file ? bare(s.file.name) : s.title}</span>
                </li>
              );
            })}
          </ul>
          <p className={cn(step, "animate-chat-in font-medium text-ink")}>
            <span className="grid size-5 shrink-0 place-items-center text-brand">
              <PenLine size={14} />
            </span>
            {say("Writing the answer", "กำลังเรียบเรียงคำตอบ")} <Dots className="text-brand" />
          </p>
        </>
      ) : null}
    </div>
  );
}

function Quiz({
  questions,
  chapterId,
  onGo,
  onAnother,
}: {
  questions: QuizQuestion[];
  chapterId: string;
  onGo: (place: LessonPlace) => void;
  onAnother?: () => void;
}) {
  const { tt } = useT();
  const [picks, setPicks] = useState<(number | null)[]>(() => questions.map(() => null));
  const answered = picks.filter((p) => p !== null).length;
  const score = picks.filter((p, i) => p === questions[i]?.answerIndex).length;
  const done = answered === questions.length;

  return (
    <div className="mt-3 space-y-3">
      <div aria-hidden className="flex gap-1.5">
        {questions.map((q, i) => (
          <span key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <span
              className={cn(
                "block h-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)]",
                picks[i] === q.answerIndex ? "bg-success" : "bg-accent",
              )}
              style={{ transform: `scaleX(${picks[i] === null ? 0 : 1})` }}
            />
          </span>
        ))}
      </div>
      {questions.map((q, i) => (
        <QuizItem
          key={i}
          index={i + 1}
          question={q}
          picked={picks[i] ?? null}
          chapterId={chapterId}
          onGo={onGo}
          onPick={(o) => setPicks((p) => p.map((x, k) => (k === i && x === null ? o : x)))}
        />
      ))}
      <div
        className={cn(
          "flex flex-wrap items-center gap-3 rounded-xl transition-colors duration-300",
          done ? (score === questions.length ? "bg-success/10 p-3" : "bg-brand-tint p-3") : "px-1",
        )}
      >
        {done ? (
          <span
            className={cn(
              "animate-celebrate grid size-11 shrink-0 place-items-center rounded-full text-white",
              score === questions.length ? "bg-success" : "bg-brand",
            )}
          >
            {score === questions.length ? <Trophy size={20} /> : <b className="text-sm tabular-nums">{score}/{questions.length}</b>}
          </span>
        ) : null}
        <p className={cn("min-w-0 flex-1 text-sm", done ? "font-bold text-ink" : "text-muted")}>
          {done
            ? score === questions.length
              ? tt(`All ${score} right — well done!`, `ถูกครบ ${score} ข้อ เยี่ยมมาก!`)
              : tt(`${score} of ${questions.length} right`, `ถูก ${score} จาก ${questions.length} ข้อ`)
            : tt(`${answered} of ${questions.length} answered`, `ตอบแล้ว ${answered} จาก ${questions.length} ข้อ`)}
        </p>
        {done && onAnother ? (
          <button
            type="button"
            onClick={onAnother}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-ink transition hover:border-brand hover:text-brand"
          >
            <RotateCcw size={12} /> {tt("Another set", "ทำชุดใหม่")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function QuizItem({
  index,
  question,
  picked,
  chapterId,
  onGo,
  onPick,
}: {
  index: number;
  question: QuizQuestion;
  picked: number | null;
  chapterId: string;
  onGo: (place: LessonPlace) => void;
  onPick: (option: number) => void;
}) {
  const { tt } = useT();
  const answered = picked !== null;
  const right = picked === question.answerIndex;

  return (
    <div className="rounded-xl border border-line p-3">
      <p className="text-sm font-medium text-ink">
        {index}. {question.stem}
      </p>
      <div className="mt-2 space-y-1.5">
        {question.options.map((o, i) => {
          const isAnswer = answered && i === question.answerIndex;
          const isWrongPick = answered && picked === i && !right;
          return (
            <button
              key={i}
              type="button"
              disabled={answered}
              onClick={() => onPick(i)}
              className={cn(
                "flex min-h-10 w-full items-start gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-[color,background-color,border-color,opacity] duration-200",
                isAnswer && "border-success bg-success/10 text-ink",
                isWrongPick && "border-accent bg-accent/10 text-ink",
                !isAnswer && !isWrongPick && answered && "border-line bg-white text-muted opacity-70",
                !answered && "border-line bg-white text-ink hover:border-brand hover:bg-brand-tint",
              )}
            >
              <span className="shrink-0 font-bold">{String.fromCharCode(65 + i)}.</span>
              <span className="min-w-0 flex-1">{o}</span>
              {isAnswer ? <CheckCircle2 size={16} className="animate-pop mt-0.5 shrink-0 text-success" /> : null}
              {isWrongPick ? <XCircle size={16} className="mt-0.5 shrink-0 text-accent" /> : null}
            </button>
          );
        })}
      </div>
      {answered ? (
        <div className="animate-chat-in mt-2.5 text-[13px] leading-relaxed">
          <p className={cn("font-bold", right ? "text-success" : "text-accent")}>
            {right
              ? tt("Correct!", "ถูกต้อง!")
              : tt(
                  `Not quite — the answer is ${String.fromCharCode(65 + question.answerIndex)}.`,
                  `ยังไม่ถูก — คำตอบคือข้อ ${String.fromCharCode(65 + question.answerIndex)}`,
                )}
          </p>
          {question.explain ? <p className="mt-0.5 text-muted">{question.explain}</p> : null}
          {question.quote || question.sec != null ? (
            <button
              type="button"
              onClick={() => onGo({ chapterId, itemId: question.itemId, file: question.file?.url, sec: question.sec, page: question.page, quote: question.quote })}
              className="mt-1.5 inline-flex min-h-7 items-center gap-1 rounded-full bg-brand-tint px-2.5 text-xs font-bold text-brand transition-colors hover:bg-brand hover:text-white max-lg:min-h-11"
            >
              {question.sec != null ? <PlayCircle size={13} /> : <FileText size={13} />}
              {question.sec != null
                ? tt(`Rewatch at ${clock(question.sec)}`, `ดูช่วงนี้อีกครั้ง ${clock(question.sec)}`)
                : question.page != null
                  ? tt(`Read it on page ${question.page}`, `อ่านที่หน้า ${question.page}`)
                  : tt("Show me where", "ดูว่าอยู่ตรงไหน")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------- answers */

/** **bold** and `code` in an answer are shown as such, not as asterisks and backticks. */
function withBold(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`\n]+`)/g).map((t, i) =>
    t.startsWith("**") && t.endsWith("**") && t.length > 4 ? (
      <strong key={i} className="font-bold">
        {t.slice(2, -2)}
      </strong>
    ) : t.startsWith("`") && t.endsWith("`") && t.length > 2 ? (
      <code key={i} className="rounded bg-surface px-1 py-0.5 font-mono text-[0.85em] text-ink">
        {t.slice(1, -1)}
      </code>
    ) : (
      t
    ),
  );
}

/** The answer as it streams, with each citation turned into a link to its spot. */
function AnswerText({
  message,
  last,
  lang,
  onGo,
  suggestions,
  onAsk,
}: {
  message: Extract<AiMessage, { kind: "answer" }>;
  last: boolean;
  lang: ChatLang;
  onGo: (place: LessonPlace) => void;
  suggestions: string[];
  onAsk?: (question: string) => void;
}) {
  const say = (en: string, th: string) => (lang === "th" ? th : en);
  const byId = useMemo(() => new Map(message.sources.map((s) => [s.id, s])), [message.sources]);
  const { outside: said, later, parts } = readAnswer(message.text, message.streaming);
  // an answer that rests on a line of the course is not outside it, whatever it opens with
  const outside = said && !parts.some((p) => "cite" in p);

  if (!parts.length && message.streaming) return <Thinking sources={message.sources} lang={lang} />;

  // every place the answer rests on, once, in the order it was cited
  const cited = message.streaming
    ? []
    : [...new Map(parts.flatMap((p) => ("cite" in p ? placesOf(p.cite, byId) : []))
          // a slide is short: one card takes you to all of it
          .map((s) => [s.file ? `${s.file.url} ${s.page}` : s.id, s])).values()].slice(0, 4);

  return (
    <div>
      {outside ? (
        <p className="mb-2 flex items-start gap-1.5 rounded-lg bg-amber/10 px-3 py-2 text-sm text-ink">
          <Info size={15} className="mt-0.5 shrink-0 text-amber" />
          {say("This isn't in the course material.", "เรื่องนี้ไม่อยู่ในเนื้อหาคอร์สนี้")}
        </p>
      ) : null}
      <div className="whitespace-pre-wrap text-[15px] leading-[1.75] text-ink">
        {parts.map((part, i) =>
          "text" in part ? (
            <span key={i}>{withBold(part.text.replace(/^(\s*)[-*] /gm, "$1• "))}</span>
          ) : (
            placesOf(part.cite, byId).map((s) => <Citation key={`${i}-${s.id}`} source={s} say={say} onGo={onGo} />)
          ),
        )}
        {message.streaming ? <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-full bg-brand align-middle" /> : null}
      </div>

      {cited.length ? (
        <ul className="mt-3 space-y-1.5">
          {cited.map((s, i) => (
            <li key={s.id} className="animate-chat-in" style={{ animationDelay: `${i * 70}ms` }}>
              <SourceCard source={s} say={say} onGo={onGo} />
            </li>
          ))}
        </ul>
      ) : null}

      {last && cited.length && onAsk ? (
        <div className="animate-chat-in mt-3 flex flex-wrap gap-1.5" style={{ animationDelay: "200ms" }}>
          {[
            say("Explain it more simply", "อธิบายให้ง่ายกว่านี้"),
            say("Give me an example", "ขอตัวอย่างหน่อย"),
          ].map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onAsk(q)}
              className="min-h-8 rounded-full border border-line px-3 text-[13px] text-ink transition-colors hover:border-brand hover:text-brand max-lg:min-h-11"
            >
              {q}
            </button>
          ))}
        </div>
      ) : null}

      {(outside || later) && !message.streaming && onAsk && suggestions.length ? (
        <div className="mt-3 border-t border-line pt-2.5">
          <p className="text-xs font-medium text-muted">{say("Or ask about this chapter", "หรือลองถามเรื่องในบทนี้")}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {suggestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onAsk(q)}
                className="rounded-xl bg-surface px-3 py-1.5 text-left text-sm text-ink transition-colors hover:bg-brand-tint hover:text-brand"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** the name of a file without its ending */
const bare = (name: string) => name.replace(/\.[^.]+$/, "");

/** The thing a source is in: a chapter, a file that comes with it, or a document. */
const partOf = (s: AnswerSource) => s.file?.url ?? s.documentId ?? s.itemId ?? s.chapterId;

/** "1:12" for a video, "p. 3" for a document, or nothing. */
const spotOf = (s: AnswerSource, say: (en: string, th: string) => string) =>
  s.sec !== null ? clock(s.sec) : s.page !== null ? say(`p. ${s.page}`, `หน้า ${s.page}`) : "";

const placeOf = (s: AnswerSource): LessonPlace => ({
  chapterId: s.chapterId || null,
  itemId: s.itemId,
  documentId: s.documentId,
  file: s.file?.url,
  sec: s.sec,
  page: s.page,
  quote: s.quote,
});

/** A place in an earlier course is on that course's own page. */
const hrefOf = (s: AnswerSource) => {
  const q = new URLSearchParams({ chapter: s.chapterId });
  if (s.itemId) q.set("item", s.itemId);
  if (s.sec !== null) q.set("t", String(s.sec));
  if (s.page !== null) q.set("page", String(s.page));
  if (s.file) q.set("file", s.file.name);
  return `/lms/${s.courseSlug}?${q}`;
};

/** A link to a place, here or in an earlier course. */
function ToSource({
  source: s,
  onGo,
  className,
  title,
  children,
}: {
  source: AnswerSource;
  onGo: (place: LessonPlace) => void;
  className: string;
  title?: string;
  children: ReactNode;
}) {
  return s.courseSlug ? (
    <Link href={hrefOf(s)} title={title} className={className}>
      {children}
    </Link>
  ) : (
    <button type="button" title={title} onClick={() => onGo(placeOf(s))} className={className}>
      {children}
    </button>
  );
}

/** One source inside the sentence: which chapter or document, and where in it. */
function Citation({
  source: s,
  say,
  onGo,
}: {
  source: AnswerSource;
  say: (en: string, th: string) => string;
  onGo: (place: LessonPlace) => void;
}) {
  const at = spotOf(s, say);
  const Icon = s.documentId || s.sec === null ? FileText : PlayCircle;
  return (
    <ToSource
      source={s}
      onGo={onGo}
      title={`${s.file ? bare(s.file.name) : s.title}\n“${s.quote}”`}
      className="mx-0.5 inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full bg-brand-tint px-2 align-baseline text-xs font-bold leading-5 text-brand transition-colors hover:bg-brand hover:text-white"
    >
      <Icon size={12} className="shrink-0" />
      {at || say(`Ch ${s.chapterNo}`, `บทที่ ${s.chapterNo}`)}
    </ToSource>
  );
}

/** The same source under the answer, with the line it rests on, ready to open. */
function SourceCard({
  source: s,
  say,
  onGo,
}: {
  source: AnswerSource;
  say: (en: string, th: string) => string;
  onGo: (place: LessonPlace) => void;
}) {
  const at = spotOf(s, say);
  const video = !s.documentId && s.sec !== null;
  const Icon = video ? Play : FileText;
  return (
    <ToSource
      source={s}
      onGo={onGo}
      className="group flex w-full items-center gap-3 rounded-xl border border-line p-2 text-left transition-colors hover:border-brand hover:bg-brand-tint"
    >
      <span
        className={cn(
          "flex h-12 w-[60px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-bold tabular-nums",
          video ? "bg-ink text-white" : "bg-[#fff3c4] text-[#7a5a00]",
        )}
      >
        <Icon size={15} className={cn("transition-transform duration-200 group-hover:scale-115", video && "fill-current")} />
        {at}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-bold text-ink">
          {s.courseTitle
            ? s.courseTitle
            : s.documentId
              ? s.title
              : s.file
                ? bare(s.file.name)
                : `${say(`Ch ${s.chapterNo}`, `บทที่ ${s.chapterNo}`)} ${s.title}`}
        </span>
        <span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">“{s.quote}”</span>
      </span>
    </ToSource>
  );
}
