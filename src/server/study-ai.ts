import "server-only";
import { db } from "@/lib/db";
import { rankTexts, type LearnerReach } from "@/server/study-passages";
import { typhoon, TYPHOON_CHAT_MODEL } from "@/server/typhoon";

/**
 * The study assistant's calls to Typhoon: subtitles corrected and summaries
 * written once per video, and the small decisions taken before a question is
 * answered. What it reads, and how it finds the right part, is in
 * `study-passages.ts`.
 */

const mmss = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** What a transcript is a transcript of: a course chapter or a short. */
async function contextOf(mediaUrl: string) {
  const item = await db.chapterItem.findFirst({
    where: { mediaUrl },
    select: { titleEn: true, titleTh: true, chapter: { select: { titleEn: true, titleTh: true, course: { select: { titleEn: true, titleTh: true } } } } },
  });
  if (item) {
    const { chapter } = item;
    const own = item.titleEn === chapter.titleEn ? "" : `\nVideo: ${item.titleTh ?? item.titleEn} (${item.titleEn})`;
    return `Course: ${chapter.course.titleTh ?? chapter.course.titleEn} (${chapter.course.titleEn})\nChapter: ${chapter.titleTh ?? chapter.titleEn} (${chapter.titleEn})${own}`;
  }
  const short = await db.shortVideo.findFirst({ where: { videoUrl: mediaUrl }, select: { titleEn: true, titleTh: true } });
  return short ? `Short video: ${short.titleTh ?? short.titleEn} (${short.titleEn})` : "A training video";
}

/** Pull the first JSON object out of a model reply. */
export function firstJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON in the reply.");
  const body = text.slice(start, end + 1);
  try {
    return JSON.parse(body);
  } catch {
    // the commonest slip: a trailing comma before a closing bracket
    return JSON.parse(body.replace(/,\s*([}\]])/g, "$1"));
  }
}

/* ----------------------------------------------------------- correction */

/**
 * What the video is meant to say, for the correction pass: the chapter's (or
 * short's) own text and the course glossary. Speech recognition hears English
 * loanwords as Thai look-alikes ("โค้ด" as "คุด"); this is what lets the model
 * tell which word was meant.
 */
async function referenceOf(mediaUrl: string) {
  const item = await db.chapterItem.findFirst({ where: { mediaUrl }, select: { chapterId: true, titleEn: true, titleTh: true } });
  const chapter = item && await db.chapter.findUnique({
    where: { id: item.chapterId },
    select: {
      titleEn: true,
      titleTh: true,
      summaryEn: true,
      summaryTh: true,
      bulletsEn: true,
      bulletsTh: true,
      course: { select: { titleEn: true, titleTh: true, glossary: true, descriptionTh: true } },
    },
  });
  if (chapter) {
    return {
      glossary: chapter.course.glossary,
      text: [
        `Course: ${chapter.course.titleTh ?? ""} (${chapter.course.titleEn})`,
        chapter.course.descriptionTh ?? "",
        `Chapter: ${chapter.titleTh ?? ""} (${chapter.titleEn})`,
        `Video: ${item.titleTh ?? ""} (${item.titleEn})`,
        chapter.summaryTh ?? "",
        chapter.summaryEn ?? "",
        ...chapter.bulletsTh,
        ...chapter.bulletsEn,
      ]
        .filter(Boolean)
        .join("\n"),
    };
  }
  const short = await db.shortVideo.findFirst({
    where: { videoUrl: mediaUrl },
    select: {
      titleEn: true,
      titleTh: true,
      captionEn: true,
      captionTh: true,
      course: { select: { titleEn: true, glossary: true } },
    },
  });
  return {
    glossary: short?.course?.glossary ?? [],
    text: short
      ? [`Short video: ${short.titleTh ?? ""} (${short.titleEn})`, short.captionTh ?? "", short.captionEn ?? "", short.course?.titleEn ?? ""]
          .filter(Boolean)
          .join("\n")
      : "A training video",
  };
}

/** Characters changed between two lines (Levenshtein). */
function editDistance(a: string, b: string) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

/**
 * A fix is a word or two, not a rewrite: anything that changes much of the
 * line is the model paraphrasing, and the line stays as it was heard.
 */
function plausibleFix(heard: string, fixed: string) {
  if (!fixed || fixed === heard) return false;
  const limit = Math.max(8, Math.round(heard.length * 0.4));
  return editDistance(heard, fixed) <= limit && fixed.length <= heard.length * 1.6 + 10;
}

const BATCH = 40;

/** The recogniser writes sara am as two marks (ํ + า); everything else uses one (ำ). */
const SARA_AM_SPLIT = new RegExp(String.fromCharCode(0x0e4d, 0x0e32), "g");
const thaiForm = (s: string) => s.replace(SARA_AM_SPLIT, String.fromCharCode(0x0e33));

/**
 * Fix the words speech recognition misheard, using what the video is about.
 * Runs once after transcription, before the summary. What was heard is kept in
 * `rawText`, so a later run (say, after the glossary changes) starts again
 * from it; lines an admin corrected are left alone.
 */
export async function correctTranscript(transcriptId: string) {
  const t = await db.mediaTranscript.findUnique({
    where: { id: transcriptId },
    select: {
      mediaUrl: true,
      cues: { orderBy: { startMs: "asc" }, select: { id: true, text: true, rawText: true, edited: true } },
    },
  });
  if (!t) return;
  const lines = t.cues
    .filter((c) => !c.edited)
    .map((c) => ({ id: c.id, heard: thaiForm(c.rawText ?? c.text), now: c.text }));
  const ref = await referenceOf(t.mediaUrl);
  const glossary = ref.glossary.length ? `\nGlossary (spell these exactly so): ${ref.glossary.join(", ")}` : "";

  const ask = async (batch: typeof lines) => {
    const res = await typhoon().chat.completions.create({
      model: TYPHOON_CHAT_MODEL,
      temperature: 0,
      max_tokens: 3000,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You proofread Thai speech-recognition output from company training videos. " +
            "The recogniser often mishears English loanwords and technical terms as Thai words that sound alike " +
            '(for example "คุด" for "โค้ด", "คอนเฟิร์ต" for "conflict"). ' +
            "Using the reference text and glossary, fix only words that are clearly misheard. " +
            "A Thai word that makes sense where it stands is not a mistake, even if another word would also fit. " +
            "Keep everything else exactly as it is: do not rephrase, translate, summarise, reorder or add words, and do not change spacing. " +
            "Write a term the way the reference or glossary writes it (Thai or English). If unsure, leave the line alone. " +
            'Reply with JSON only: {"fixes": [{"n": number, "text": string}]} listing only the lines you changed, with n the line number. ' +
            'If nothing needs fixing reply {"fixes": []}.',
        },
        {
          role: "user",
          content: `Reference:\n${ref.text.slice(0, 6000)}${glossary}\n\nLines:\n${batch.map((l, i) => `${i + 1}. ${l.heard}`).join("\n")}`,
        },
      ],
    });
    const j = firstJson(res.choices[0]?.message?.content ?? "") as { fixes?: unknown };
    if (!Array.isArray(j.fixes)) throw new Error("The correction came back in the wrong shape.");
    const out = new Map<number, string>();
    for (const f of j.fixes as { n?: unknown; text?: unknown }[]) {
      if (typeof f?.n === "number" && typeof f.text === "string") out.set(f.n - 1, f.text.trim());
    }
    return out;
  };

  try {
    const updates: { id: string; text: string; rawText: string | null }[] = [];
    for (let i = 0; i < lines.length; i += BATCH) {
      const batch = lines.slice(i, i + BATCH);
      const fixes = await ask(batch).catch(() => ask(batch));
      batch.forEach((l, k) => {
        const fixed = fixes.get(k) && thaiForm(fixes.get(k)!);
        // a reply that only moves spaces about is not a fix
        const real = fixed && fixed.replace(/\s+/g, "") !== l.heard.replace(/\s+/g, "") && plausibleFix(l.heard, fixed);
        const text = real ? fixed : l.heard;
        if (text !== l.now) updates.push({ id: l.id, text, rawText: real ? l.heard : null });
      });
    }
    await db.$transaction([
      ...updates.map((u) => db.transcriptCue.update({ where: { id: u.id }, data: { text: u.text, rawText: u.rawText } })),
      db.mediaTranscript.update({ where: { id: transcriptId }, data: { correctedAt: new Date(), correctionError: null } }),
    ]);
  } catch (err) {
    // the subtitles stay as heard; the summary goes ahead without the fixes
    await db.mediaTranscript.update({
      where: { id: transcriptId },
      data: { correctionError: err instanceof Error ? err.message.slice(0, 300) : "Correction failed." },
    });
  }
}

/* ------------------------------------------------------------ summaries */

/**
 * A summary in Thai and English with key points, written once when the
 * transcript is ready and stored — reading it never calls the model again.
 */
export async function summarizeTranscript(transcriptId: string) {
  const t = await db.mediaTranscript.findUnique({
    where: { id: transcriptId },
    select: { mediaUrl: true, cues: { orderBy: { startMs: "asc" }, select: { startMs: true, text: true } } },
  });
  if (!t) return;
  if (!t.cues.length) {
    await db.mediaTranscript.update({
      where: { id: transcriptId },
      data: { summaryError: "No speech was found in this video." },
    });
    return;
  }
  const lines = t.cues.map((c) => `[${mmss(c.startMs)}] ${c.text}`).join("\n");
  const context = await contextOf(t.mediaUrl);
  // JSON mode keeps the reply to the shape; one retry covers a bad sample
  const ask = async () => {
    const res = await typhoon().chat.completions.create({
      model: TYPHOON_CHAT_MODEL,
      temperature: 0.2,
      max_tokens: 2000,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You summarise transcripts of company training videos for employees. Write only what the transcript says; never add facts. " +
            'Reply with JSON only, exactly this shape: {"summary_th": string, "summary_en": string, "key_points_th": string[], "key_points_en": string[]}. ' +
            "Summaries are 2-4 sentences. Give 3-6 key points, each one short sentence, in the order they come up.",
        },
        { role: "user", content: `${context}\n\nTranscript:\n${lines.slice(0, 60_000)}` },
      ],
    });
    return firstJson(res.choices[0]?.message?.content ?? "") as Record<string, unknown>;
  };
  try {
    // an occasional reply is malformed even in JSON mode: three tries
    const j = await ask().catch(ask).catch(ask);
    const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const list = (v: unknown) =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 8) : [];
    if (!str(j.summary_th) && !str(j.summary_en)) throw new Error("The summary came back empty.");
    await db.mediaTranscript.update({
      where: { id: transcriptId },
      data: {
        summaryTh: str(j.summary_th) || null,
        summaryEn: str(j.summary_en) || null,
        keyPointsTh: list(j.key_points_th),
        keyPointsEn: list(j.key_points_en),
        summaryError: null,
      },
    });
  } catch (err) {
    await db.mediaTranscript.update({
      where: { id: transcriptId },
      data: { summaryError: err instanceof Error ? err.message.slice(0, 300) : "Summary failed." },
    });
  }
}

/**
 * Is the question about something this person has not reached yet, in any
 * course? It is put next to the chapters closest to it, the ones they studied
 * and the ones to come alike, and the answer is yes when the chapter that
 * teaches it is one to come. The list is read by this step only, never by the
 * one that writes the reply, so the reply cannot give a later chapter away.
 */
export async function isStillToCome(
  reach: LearnerReach,
  courseId: string,
  openChapterId: string | undefined,
  question: string,
): Promise<boolean> {
  const reached = new Set([...reach.chapters, ...reach.earlier.flatMap((c) => [...c.chapters])]);
  const chapters = await db.chapter.findMany({
    where: { course: { status: "PUBLISHED" } },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      courseId: true,
      titleEn: true,
      titleTh: true,
      summaryEn: true,
      summaryTh: true,
      bulletsEn: true,
      bulletsTh: true,
      items: { orderBy: { sortOrder: "asc" }, select: { titleEn: true, titleTh: true } },
      course: { select: { titleEn: true, titleTh: true } },
    },
  });
  const closest = rankTexts(
    chapters.map((c) =>
      [
        c.course.titleEn,
        c.course.titleTh ?? "",
        c.titleEn,
        c.titleTh ?? "",
        ...c.items.map((i) => `${i.titleEn} ${i.titleTh ?? ""}`),
        c.summaryEn ?? "",
        c.summaryTh ?? "",
        ...c.bulletsEn,
        ...c.bulletsTh,
      ].join("\n"),
    ),
    question,
  )
    .slice(0, 10)
    .map((r) => chapters[r.i]!.id);
  // this course's own chapters always stand in the list, what was studied first
  const list = chapters
    .filter((c) => c.courseId === courseId || closest.includes(c.id))
    .sort((a, b) => Number(reached.has(b.id)) - Number(reached.has(a.id)));
  if (list.every((c) => reached.has(c.id))) return false;
  const lines = list.map(
    (c, i) =>
      `${i + 1}. ${c.id === openChapterId ? "[open now] " : ""}${c.course.titleEn} / ${c.titleEn}: ` +
      [c.summaryEn ?? "", ...c.bulletsEn].join(" ").slice(0, 320),
  );
  try {
    const res = await typhoon().chat.completions.create(
      {
        model: TYPHOON_CHAT_MODEL,
        temperature: 0,
        max_tokens: 80,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You match a learner's question to a numbered list of training chapters. " +
              'Reply with JSON only: {"topic": string, "asks_what_is_next": boolean, "chapters": number[]}. ' +
              "topic: the subject of the question in a few English words. " +
              "asks_what_is_next: true when they ask what later chapters or other courses cover, or which course to take. " +
              "chapters: the numbers of the chapters that teach that subject, best first, at most 3; [] when none does. " +
              "A chapter teaches it when someone who finished it could answer the question from it; sharing a word is not enough. " +
              '"This chapter" means the one marked [open now]. ' +
              "A greeting, or a question about a general subject that no chapter teaches, gives [].",
          },
          { role: "user", content: `${lines.join("\n")}\n\nQuestion: ${question}` },
        ],
      },
      { timeout: 15_000, maxRetries: 0 },
    );
    const j = firstJson(res.choices[0]?.message?.content ?? "") as {
      chapters?: unknown;
      asks_what_is_next?: unknown;
    };
    if (j.asks_what_is_next === true) return true;
    const picked = (Array.isArray(j.chapters) ? j.chapters : [])
      .map((n) => (typeof n === "number" ? list[n - 1] : undefined))
      .filter((c) => c !== undefined);
    // something they studied teaches it too: that is what the reply draws on.
    // Only this course's own chapters still to come count: a subject taught in
    // some other course is not this course's, and gets the plain refusal
    // (owner, 2026-12-19: Moby speaks of the course only)
    return picked.length > 0 && picked.every((c) => !reached.has(c.id) && c.courseId === courseId);
  } catch {
    // no answer in time: go by the closest chapter, on the careful side
    return closest.length > 0 && !reached.has(closest[0]!);
  }
}

export type QuestionPlan = {
  /** the question on its own, with what "it" or "that" stands for filled in */
  question: string;
  /** what to search for, in Thai and English */
  terms: string;
  companySpecific: boolean;
  /** a greeting or thanks: nothing to look up */
  smallTalk: boolean;
  /** about a point of the answer just given, so about something they have reached */
  pointsBack: boolean;
  /** about what is on screen now, about the whole open chapter or document, or about a subject */
  scope: "moment" | "whole" | "topic";
};

const ORDINALS = [
  /(?:ข้อ|อัน|ตัว)\s*(?:ที่\s*)?(?:1|๑|หนึ่ง|แรก)(?![\d๐-๙])|\b(?:first|1st)\b|\bnumber (?:1|one)\b/i,
  /(?:ข้อ|อัน|ตัว)\s*(?:ที่\s*)?(?:2|๒|สอง)(?![\d๐-๙])|\b(?:second|2nd)\b|\bnumber (?:2|two)\b/i,
  /(?:ข้อ|อัน|ตัว)\s*(?:ที่\s*)?(?:3|๓|สาม)(?![\d๐-๙])|\b(?:third|3rd)\b|\bnumber (?:3|three)\b/i,
  /(?:ข้อ|อัน|ตัว)\s*(?:ที่\s*)?(?:4|๔|สี่)(?![\d๐-๙])|\b(?:fourth|4th)\b|\bnumber (?:4|four)\b/i,
  /(?:ข้อ|อัน|ตัว)\s*(?:ที่\s*)?(?:5|๕|ห้า)(?![\d๐-๙])|\b(?:fifth|5th)\b|\bnumber (?:5|five)\b/i,
];

/**
 * "And the second one?" → what the second item of the last list said. Read
 * here rather than by the model, which takes any "ข้อที่สอง" in the course
 * material for it. Only in a short follow-up: a long question says itself
 * which list it means.
 */
function itemMeant(question: string, history: { role: string; content: string }[]): string | null {
  if (question.length > 80) return null;
  const nth = ORDINALS.findIndex((o) => o.test(question));
  if (nth < 0) return null;
  const last = history.filter((h) => h.role === "assistant").at(-1);
  const items = (last?.content ?? "")
    .split("\n")
    .map((l) => /^\s*(?:[-*•]|\d+[.)])\s+(.+)/.exec(l)?.[1])
    .filter((l): l is string => Boolean(l));
  return items[nth]?.replace(/\[[^\]]*S\d[^\]]*\]/g, "").trim().slice(0, 400) || null;
}

/**
 * Read a question before answering it: what it asks once the conversation is
 * taken into account, search terms in Thai and English, and whether it is
 * about this company's own facts (leave, pay, policies, people, internal
 * tools), which only the company's material can answer, so the assistant must
 * not fill the gap with typical figures.
 */
export async function analyseQuestion(
  question: string,
  courseTitle: string,
  history: { role: "user" | "assistant"; content: string }[] = [],
): Promise<QuestionPlan> {
  const item = itemMeant(question, history);
  const past = history
    .slice(-4)
    .map((h) => `${h.role === "user" ? "Learner" : "Assistant"}: ${h.content.replace(/\[S[^\]]*\]/g, "").slice(0, 900)}`)
    .join("\n");
  try {
    const res = await typhoon().chat.completions.create(
      {
        model: TYPHOON_CHAT_MODEL,
        temperature: 0,
        max_tokens: 400,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You prepare a learner's question for search over a company training course. " +
              'Reply with JSON only: {"question": string, "keywords": string, "company_specific": boolean, "small_talk": boolean, "scope": "moment" | "whole" | "topic"}. ' +
              'question: the new question rewritten so it can be understood on its own, filling in what words like "it" or "more" refer to in the conversation. ' +
              '"The second one" or "ข้อที่สอง" means that item of the list in the last assistant message: write out what that item says. ' +
              "Keep it in the language it was asked in, and leave it unchanged when it already stands alone. " +
              "keywords: Thai and English search keywords and close synonyms, separated by spaces. " +
              "company_specific: true only when the answer depends on this particular company's own facts (its policies, benefits, leave, pay, " +
              "rules, people, org structure, internal systems or procedures) rather than general knowledge or skills. " +
              "small_talk: true only for a greeting, thanks or a remark with nothing to look up. " +
              'scope: "moment" when they ask about what is on screen right now ("this page", "what was just said", "ตรงนี้", "หน้านี้"); ' +
              '"whole" when they ask for a summary or overview of the chapter, video or document that is open; otherwise "topic".',
          },
          { role: "user", content: `Course: ${courseTitle}\n${past ? `Conversation so far:\n${past}\n` : ""}New question: ${question}` },
        ],
      },
      { timeout: 15_000, maxRetries: 0 },
    );
    const j = firstJson(res.choices[0]?.message?.content ?? "") as Record<string, unknown>;
    const asked = typeof j.question === "string" && j.question.trim() ? j.question.trim().slice(0, 800) : question;
    const alone = item ? `${question}: "${item}"` : asked;
    return {
      question: alone,
      terms: `${question} ${alone} ${typeof j.keywords === "string" ? j.keywords : ""}`,
      companySpecific: j.company_specific === true,
      smallTalk: j.small_talk === true,
      pointsBack: item !== null,
      scope: j.scope === "moment" || j.scope === "whole" ? j.scope : "topic",
    };
  } catch {
    const alone = item ? `${question}: "${item}"` : question;
    return { question: alone, terms: alone, companySpecific: false, smallTalk: false, pointsBack: item !== null, scope: "topic" };
  }
}

const COMMON = /^(?:what|which|when|where|does|mean|means|meaning|that|this|with|from|about|should|would|could|have|your|they|them|their|there|then|than|into|explain|tell|more|and|the|are|how|why|who|can|for|you|not|was|did)$/i;

/**
 * Are the question's own terms all in the sources? What is left to go by when
 * the model that judges it does not answer in time: "blocker and nit" found
 * word for word is in what they have studied. Thai has no spaces to take words
 * by, so only Latin terms count, which is how technical ones are written.
 */
export function termsIn(question: string, sourceText: string): boolean {
  const terms = (question.match(/[a-z][a-z0-9+#.-]{2,}/gi) ?? []).filter((w) => !COMMON.test(w));
  const text = sourceText.toLowerCase();
  return terms.length > 0 && terms.every((w) => text.includes(w.toLowerCase().replace(/[.-]+$/, "")));
}

/**
 * Do these sources actually state the answer? Asked only before refusing to
 * answer; `unsure` is what to go by when the check itself fails.
 */
export async function sourcesAnswer(question: string, sourceText: string, unsure = true): Promise<boolean> {
  try {
    const res = await typhoon().chat.completions.create(
      {
        model: TYPHOON_CHAT_MODEL,
        temperature: 0,
        max_tokens: 100,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'Decide whether the sources explicitly state the answer to the question. Reply with JSON only: ' +
              '{"question_about": string, "sources_about": string, "answered": boolean}. ' +
              "question_about and sources_about: the subject of each, in a few English words. " +
              "answered: true only when the two are the same subject and the sources give the answer. " +
              "Advice on one subject that could be stretched to fit another is not an answer.",
          },
          { role: "user", content: `Sources:\n${sourceText || "(none)"}\n\nQuestion: ${question}` },
        ],
      },
      { timeout: 15_000, maxRetries: 0 },
    );
    return (firstJson(res.choices[0]?.message?.content ?? "") as { answered?: unknown }).answered === true;
  } catch {
    return unsure;
  }
}
