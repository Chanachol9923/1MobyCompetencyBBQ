"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ChevronDown, Copy, FileDown, FileUp, Plus, Sparkles, Trash2, X } from "lucide-react";
import { Button, Expand, Field, Input, Pill, Tabs, Textarea } from "@/components/ui";
import { IconAction } from "@/components/admin/shared";
import { downloadQuestionSheet, readQuestionSheet } from "@/components/admin/question-sheet";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { TranslateOffer, type Twin } from "@/components/ui/TranslateOffer";
import { AiProgress } from "./AiProgress";
import { draftPercent, dropQuestionDraft, startQuestionDraft, useQuestionDrafts } from "./question-drafts";
import {
  getCourseQuestionBank,
  saveCourseQuestionBank,
  type BankQuestion,
} from "@/server/course-questions-admin";

type Lang = "th" | "en";
/** a question on the screen; the key keeps its row while others come and go */
type Row = BankQuestion & { key: number };
export type QuestionRow = Row;

/** One paper asks at most this many; a bigger bank gives each test a different pick. */
export const PAPER_SIZE = 10;
const MAX_QUESTIONS = 50;

const blankQuestion = (): BankQuestion => ({
  stemEn: "",
  stemTh: "",
  options: Array.from({ length: 4 }, () => ({ en: "", th: "" })),
  answerIndex: 0,
  explainEn: "",
  explainTh: "",
});

const plain = (rows: Row[]): BankQuestion[] => rows.map(({ key: _key, ...q }) => q);

/** An empty option is simply not there; what is left must be a question. */
function tidy(q: BankQuestion): BankQuestion {
  const kept = q.options.map((o, i) => ({ o, i })).filter(({ o }) => o.en.trim() || o.th.trim());
  return { ...q, options: kept.map(({ o }) => o), answerIndex: kept.findIndex(({ i }) => i === q.answerIndex) };
}

type Problem = "stem" | "options" | "answer";
function problemOf(q: BankQuestion): Problem | null {
  if (!q.stemEn.trim() && !q.stemTh.trim()) return "stem";
  const t = tidy(q);
  if (t.options.length < 2) return "options";
  return t.answerIndex < 0 ? "answer" : null;
}

const untranslated = (q: BankQuestion, lang: Lang) =>
  !(lang === "th" ? q.stemTh : q.stemEn).trim() ||
  q.options.some((o) => (o.en.trim() || o.th.trim()) && !o[lang].trim());

/**
 * The pre/post-test bank of one course: what is typed, what is saved and how to
 * save it. It is held by the course editor, so moving between its sections
 * loses nothing and one Save covers the questions too.
 */
export function useQuestionBank(course: { id: string; title: string }) {
  const { tt, lang: viewerLang } = useT();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [lang, setLang] = useState<Lang>(viewerLang === "th" ? "th" : "en");
  const [openKey, setOpenKey] = useState<number | null>(null);
  const [available, setAvailable] = useState(true);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [working, setWorking] = useState<"save" | null>(null);
  const [, startTransition] = useTransition();
  const saved = useRef("[]");
  const nextKey = useRef(1);
  const file = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const count = rows?.length ?? 0;
  const dirty = rows !== null && JSON.stringify(plain(rows)) !== saved.current;
  const blocked = working !== null || !available || rows === null;
  const full = count >= MAX_QUESTIONS;
  const withKeys = (qs: BankQuestion[]): Row[] => qs.map((q) => ({ ...q, key: nextKey.current++ }));

  useEffect(() => {
    let live = true;
    startTransition(async () => {
      const res = await getCourseQuestionBank({ courseId: course.id });
      if (!live) return;
      if (!res.ok) {
        setError(tt(res.error.en, res.error.th));
        setAvailable(false);
        setRows([]);
        return;
      }
      setAvailable(res.data.available);
      setAiAvailable(res.data.aiAvailable);
      saved.current = JSON.stringify(res.data.questions);
      setRows(withKeys(res.data.questions));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course.id]);

  const update = (key: number, patch: Partial<BankQuestion>) =>
    setRows((rs) => (rs ?? []).map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const show = (key: number) =>
    window.setTimeout(
      () =>
        list.current
          ?.querySelector(`[data-question="${key}"]`)
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      60,
    );

  /** New questions go to the end, and the first of them is brought into view. */
  function append(qs: BankQuestion[], open: boolean) {
    const added = withKeys(qs);
    if (!added.length) return;
    setRows((rs) => [...(rs ?? []), ...added]);
    setOpenKey(open ? added[0]!.key : null);
    show(added[0]!.key);
  }

  function remove(key: number) {
    setRows((rs) => (rs ?? []).filter((r) => r.key !== key));
    if (openKey === key) setOpenKey(null);
  }

  // the AI writes outside this page; what it wrote is taken in as soon as both are here
  const writing = useQuestionDrafts().find((d) => d.courseId === course.id);
  const ready = rows !== null;
  useEffect(() => {
    if (!writing || writing.status === "running" || !ready) return;
    dropQuestionDraft(course.id);
    if (writing.status === "failed") {
      setError(tt(writing.error!.en, writing.error!.th));
      return;
    }
    const taken = writing.questions.slice(0, MAX_QUESTIONS - count);
    append(taken, false);
    setNotice(
      tt(
        `The AI drafted ${taken.length} questions and added them to the end of the list. Check every one, then save the course.`,
        `AI ร่างข้อสอบให้ ${taken.length} ข้อ ต่อท้ายรายการแล้ว ตรวจทุกข้อก่อนบันทึก`,
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writing?.status, ready]);

  function draft() {
    setError(null);
    setNotice(null);
    void startQuestionDraft(course, (rows ?? []).map((r) => r.stemEn || r.stemTh).filter(Boolean));
  }

  async function bringIn(f: File | undefined) {
    if (!f || !rows) return;
    setError(null);
    setNotice(null);
    try {
      const { questions, skipped } = await readQuestionSheet(f);
      const taken = questions.slice(0, MAX_QUESTIONS - rows.length);
      const left = skipped.length
        ? tt(
            ` Rows ${skipped.join(", ")} were left out: each needs a question, two options and the letter of the right one.`,
            ` ข้ามแถวที่ ${skipped.join(", ")} เพราะข้อมูลไม่ครบ แต่ละแถวต้องมีคำถาม ตัวเลือกอย่างน้อย 2 ตัว และตัวอักษรของข้อที่ถูก`,
          )
        : "";
      if (!taken.length) {
        setError(
          tt(
            "No questions were found in that file. Download the sheet here and fill it in.",
            "ไม่พบข้อสอบในไฟล์นี้ ลองดาวน์โหลดแบบฟอร์มจากหน้านี้ไปกรอก",
          ) + left,
        );
        return;
      }
      append(taken, false);
      setNotice(
        tt(
          `${taken.length} questions were added from the file. Save to keep them.`,
          `เพิ่มข้อสอบจากไฟล์ ${taken.length} ข้อแล้ว กดบันทึกเพื่อเก็บไว้`,
        ) + left,
      );
    } catch {
      setError(tt("That file could not be read. It must be an .xlsx file.", "อ่านไฟล์นี้ไม่ได้ ต้องเป็นไฟล์ .xlsx"));
    }
  }

  const problemText = (p: Problem) =>
    p === "stem"
      ? tt("write the question", "ยังไม่มีคำถาม")
      : p === "options"
        ? tt("it needs at least two options", "ต้องมีอย่างน้อย 2 ตัวเลือก")
        : tt("the option marked as right is empty", "ข้อที่ตั้งเป็นคำตอบถูกยังว่างอยู่");

  /** Saves the bank; false when it could not, with the reason shown in the list. */
  async function save(): Promise<boolean> {
    if (!rows) return false;
    setError(null);
    const bad = rows.findIndex((r) => problemOf(r));
    if (bad >= 0) {
      const row = rows[bad]!;
      setError(`${tt(`Question ${bad + 1}`, `ข้อ ${bad + 1}`)}: ${problemText(problemOf(row)!)}`);
      setOpenKey(row.key);
      show(row.key);
      return false;
    }
    setWorking("save");
    const res = await saveCourseQuestionBank({
      courseId: course.id,
      questions: plain(rows).map(tidy),
    }).catch(() => null);
    setWorking(null);
    if (!res?.ok) {
      setError(
        res
          ? tt(res.error.en, res.error.th)
          : tt("Could not save. Please try again.", "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง"),
      );
      return false;
    }
    saved.current = JSON.stringify(plain(rows));
    setNotice(null);
    return true;
  }

  return {
    title: course.title, writing,
    rows, lang, setLang, openKey, setOpenKey, available, aiAvailable, error, notice, working,
    count, dirty, blocked, full, file, list,
    update, append, remove, draft, bringIn, save, restore: setRows,
  };
}

/** Every text of a question in the language on screen, offered to be written from the other one. */
function wholeQuestion(q: BankQuestion, lang: Lang, onPatch: (patch: Partial<BankQuestion>) => void): Twin {
  const texts = (l: Lang) => [l === "th" ? q.stemTh : q.stemEn, l === "th" ? q.explainTh : q.explainEn, ...q.options.map((o) => o[l])];
  return {
    from: texts(lang === "th" ? "en" : "th"),
    value: texts(lang),
    to: lang,
    what: "a multiple-choice question, why its answer is right, and its options",
    onFill: ([stem = "", why = "", ...options]) =>
      onPatch({
        ...(lang === "th" ? { stemTh: stem, explainTh: why } : { stemEn: stem, explainEn: why }),
        options: q.options.map((o, i) => ({ ...o, [lang]: options[i] ?? o[lang] })),
      }),
  };
}

export type QuestionBank = ReturnType<typeof useQuestionBank>;

/**
 * The bank as a list to look down: each row says the question, its right answer
 * and whether something is missing, and opens in place to be edited, one
 * language at a time. Questions come from the keyboard, an Excel sheet or a
 * draft by the AI; all three land in the list first and nothing is kept until
 * the course is saved. An empty bank keeps the paper made from the chapters.
 */
export function QuestionBankPanel({ bank }: { bank: QuestionBank }) {
  const { tt } = useT();
  const {
    rows, lang, setLang, openKey, setOpenKey, available, aiAvailable, error, notice, working,
    count, blocked, full, file, list, update, append, remove, draft, bringIn, writing,
  } = bank;
  const drafting = writing?.status === "running";

  return (
    <div>
      {/* the ways to get questions in, always in the same place */}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={blocked || full} onClick={() => append([blankQuestion()], true)}>
          <Plus size={15} />
          {tt("Add question", "เพิ่มข้อสอบ")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={blocked || full || !aiAvailable || drafting}
          title={aiAvailable ? undefined : tt("The AI assistant is not switched on.", "ยังไม่ได้เปิดใช้ผู้ช่วย AI")}
          onClick={draft}
        >
          <Sparkles size={14} />
          {drafting ? tt("Drafting…", "กำลังร่าง…") : tt("Draft with AI", "ให้ AI ร่าง")}
        </Button>
        <Button size="sm" variant="outline" disabled={blocked || full} onClick={() => file.current?.click()}>
          <FileUp size={14} />
          {tt("From Excel", "นำเข้า Excel")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={rows === null}
          onClick={() =>
            void downloadQuestionSheet(`test-${bank.title}`.replace(/[\\/:*?"<>|]+/g, " "), plain(rows ?? []))
          }
        >
          <FileDown size={14} />
          {count ? tt("Download Excel", "ดาวน์โหลด Excel") : tt("Excel form", "แบบฟอร์ม Excel")}
        </Button>
        <input
          ref={file}
          type="file"
          accept=".xlsx"
          className="hidden"
          aria-label={tt("Question file", "ไฟล์ข้อสอบ")}
          onChange={(e) => {
            void bringIn(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {drafting ? (
        <AiProgress
          className="mt-4"
          percent={draftPercent(writing)}
          title={
            writing.questions.length
              ? tt(`The AI is drafting questions · ${writing.questions.length} so far`, `AI กำลังร่างข้อสอบ · ได้แล้ว ${writing.questions.length} ข้อ`)
              : tt("The AI is reading the course and drafting questions", "AI กำลังอ่านเนื้อหาคอร์สและร่างข้อสอบ")
          }
          note={tt(
            "You can work on other pages meanwhile; you will be told when it is ready. Just keep this tab open.",
            "ไปทำหน้าอื่นก่อนได้ เสร็จแล้วจะแจ้งให้ แค่อย่าปิดแท็บนี้",
          )}
        />
      ) : null}

      {error ? (
        <p role="alert" className="mt-4 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-ink">
          {error}
        </p>
      ) : notice ? (
        <p role="status" className="mt-4 rounded-lg border border-brand/30 bg-brand-tint px-3 py-2 text-sm text-ink">
          {notice}
        </p>
      ) : !available ? (
        <p className="mt-4 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-muted">
          {tt(
            "The question bank is not ready yet. Ask whoever looks after the website to update the database.",
            "คลังข้อสอบยังไม่พร้อมใช้ ให้ผู้ดูแลเว็บไซต์อัปเดตฐานข้อมูลก่อน",
          )}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {rows === null ? (
            tt("Loading questions…", "กำลังโหลดข้อสอบ…")
          ) : (
            <>
              <b className="text-ink">{tt(`${count} questions`, `${count} ข้อ`)}</b>
              {" · "}
              {count === 0
                ? tt("for now the test is made from the chapters", "ระหว่างนี้ระบบจะออกข้อสอบจากบทเรียนให้")
                : count < PAPER_SIZE
                  ? tt(`a full test has ${PAPER_SIZE}`, `ข้อสอบเต็มชุดมี ${PAPER_SIZE} ข้อ`)
                  : tt("enough for a full test", "พอสำหรับหนึ่งชุดแล้ว")}
            </>
          )}
        </p>
        <Tabs
          value={lang}
          onChange={setLang}
          options={[
            { value: "th", label: "ไทย" },
            { value: "en", label: "English" },
          ]}
        />
      </div>

      {rows && count ? (
        <ul ref={list} className="mt-3 space-y-2">
          {rows.map((q, i) => {
            const open = openKey === q.key;
            const problem = problemOf(q);
            const stem = (lang === "th" ? q.stemTh || q.stemEn : q.stemEn || q.stemTh).trim();
            const right = q.options[q.answerIndex];
            const answer = right ? (lang === "th" ? right.th || right.en : right.en || right.th) : "";
            const stemKey = lang === "th" ? "stemTh" : "stemEn";
            const whyKey = lang === "th" ? "explainTh" : "explainEn";
            return (
              <li
                key={q.key}
                data-question={q.key}
                className={cn(
                  "rounded-xl border transition-colors duration-200",
                  open ? "border-brand/50" : problem ? "border-accent/50" : "border-line/70",
                )}
              >
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenKey(open ? null : q.key)}
                  className="flex w-full items-start gap-3 rounded-xl px-4 py-3 text-left hover:bg-surface/60"
                >
                  <span className="w-5 shrink-0 text-sm font-bold tabular-nums text-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm", stem ? "font-medium text-ink" : "text-muted")}>
                      {stem || tt("New question", "ข้อสอบใหม่")}
                    </span>
                    {answer ? <span className="mt-0.5 block text-xs text-success">✓ {answer}</span> : null}
                  </span>
                  {problem ? (
                    <Pill tone="danger">{tt("Incomplete", "ยังไม่ครบ")}</Pill>
                  ) : untranslated(q, lang) ? (
                    <Pill tone="warn">
                      {lang === "th" ? tt("No Thai yet", "ยังไม่มีภาษาไทย") : tt("No English yet", "ยังไม่มีภาษาอังกฤษ")}
                    </Pill>
                  ) : null}
                  <ChevronDown
                    size={18}
                    className={cn(
                      "mt-0.5 shrink-0 text-muted transition-transform duration-250",
                      open && "rotate-180",
                    )}
                  />
                </button>

                <Expand open={open}>
                  <TranslateOffer
                    place="corner"
                    twin={wholeQuestion(q, lang, (patch) => update(q.key, patch))}
                    className="space-y-4 border-t border-line/60 px-4 py-4"
                  >
                    <Field
                      label={
                        lang === "th" ? tt("Question in Thai", "คำถามภาษาไทย") : tt("Question in English", "คำถามภาษาอังกฤษ")
                      }
                    >
                      <Textarea
                        rows={2}
                        maxLength={600}
                        className="min-h-16"
                        value={q[stemKey]}
                        placeholder={lang === "th" ? q.stemEn : q.stemTh}
                        onChange={(e) => update(q.key, { [stemKey]: e.target.value })}
                      />
                    </Field>

                    <fieldset>
                      <legend className="mb-1.5 text-sm font-medium text-ink">
                        {tt("Options: press the circle of the right one", "ตัวเลือก: กดวงกลมหน้าข้อที่ถูก")}
                      </legend>
                      <div className="space-y-2">
                        {q.options.map((o, oi) => {
                          const isRight = q.answerIndex === oi;
                          return (
                            <div key={oi} className="flex items-center gap-2">
                              <label
                                className={cn(
                                  "grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border text-sm font-bold transition-colors max-lg:size-11",
                                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand",
                                  isRight
                                    ? "border-success bg-success text-white"
                                    : "border-line-2 text-muted hover:border-success hover:text-success",
                                )}
                              >
                                <input
                                  type="radio"
                                  className="sr-only"
                                  name={`answer-${q.key}`}
                                  checked={isRight}
                                  aria-label={tt(`Option ${oi + 1} is right`, `ตัวเลือก ${oi + 1} คือข้อที่ถูก`)}
                                  onChange={() => update(q.key, { answerIndex: oi })}
                                />
                                {String.fromCharCode(65 + oi)}
                              </label>
                              <Input
                                value={o[lang]}
                                maxLength={300}
                                placeholder={lang === "th" ? o.en : o.th}
                                aria-label={tt(`Option ${oi + 1}`, `ตัวเลือก ${oi + 1}`)}
                                onChange={(e) =>
                                  update(q.key, {
                                    options: q.options.map((x, n) =>
                                      n === oi ? { ...x, [lang]: e.target.value } : x,
                                    ),
                                  })
                                }
                              />
                              <IconAction
                                disabled={q.options.length <= 2}
                                className="shrink-0 disabled:opacity-40"
                                aria-label={tt(`Remove option ${oi + 1}`, `ลบตัวเลือก ${oi + 1}`)}
                                onClick={() =>
                                  update(q.key, {
                                    options: q.options.filter((_, n) => n !== oi),
                                    answerIndex: isRight
                                      ? 0
                                      : q.answerIndex > oi
                                        ? q.answerIndex - 1
                                        : q.answerIndex,
                                  })
                                }
                              >
                                <X size={14} />
                              </IconAction>
                            </div>
                          );
                        })}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="mt-2"
                        disabled={q.options.length >= 6}
                        onClick={() => update(q.key, { options: [...q.options, { en: "", th: "" }] })}
                      >
                        <Plus size={14} />
                        {tt("Add option", "เพิ่มตัวเลือก")}
                      </Button>
                    </fieldset>

                    <Field
                      label={tt("Why it is right", "ทำไมข้อนี้ถูก")}
                      hint={tt("Learners read this after they pass.", "ผู้เรียนจะเห็นเมื่อสอบผ่านแล้ว")}
                    >
                      <Textarea
                        rows={2}
                        maxLength={600}
                        className="min-h-16"
                        value={q[whyKey]}
                        placeholder={lang === "th" ? q.explainEn : q.explainTh}
                        onChange={(e) => update(q.key, { [whyKey]: e.target.value })}
                      />
                    </Field>

                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={full}
                        onClick={() => append(plain([q]).map((x) => ({ ...x, options: x.options.map((o) => ({ ...o })) })), true)}
                      >
                        <Copy size={14} />
                        {tt("Duplicate", "ทำสำเนา")}
                      </Button>
                      <Button size="sm" variant="ghost" className="text-accent" onClick={() => remove(q.key)}>
                        <Trash2 size={14} />
                        {tt("Delete question", "ลบข้อนี้")}
                      </Button>
                    </div>
                  </TranslateOffer>
                </Expand>
              </li>
            );
          })}
        </ul>
      ) : rows ? (
        <p className="mt-3 rounded-xl bg-surface px-4 py-10 text-center text-sm text-muted">
          {tt(
            "No questions yet. Write one, let the AI draft a set, or bring in an Excel file.",
            "ยังไม่มีข้อสอบ จะเขียนเอง ให้ AI ร่าง หรือนำเข้าจาก Excel ก็ได้",
          )}
        </p>
      ) : null}
    </div>
  );
}
