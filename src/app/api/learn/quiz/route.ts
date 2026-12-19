import { z } from "zod";
import { db } from "@/lib/db";
import { getViewer } from "@/server/session";
import { firstJson } from "@/server/study-ai";
import { coursePassages, wholeOf, type Unit } from "@/server/study-passages";
import { typhoon, TYPHOON_CHAT_MODEL, typhoonConfigured } from "@/server/typhoon";

/**
 * A short quiz on one chapter, written by Typhoon from what the chapter says:
 * its text, the speech in its video or the pages of its document. Each question
 * carries the right answer, why it is right, and the moment or the line it comes
 * from. A fresh set every time; it counts toward the daily AI allowance.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 40);

const body = z.object({
  courseId: z.string().min(1).max(64),
  chapterId: z.string().min(1).max(64),
  /** the language the questions are written in */
  lang: z.enum(["th", "en"]).default("th"),
  /** the language of the page, which the highlighted line has to match */
  pageLang: z.enum(["th", "en"]).optional(),
  /** questions already asked in this session, so a new set does not repeat them */
  avoid: z.array(z.string().max(400)).max(30).default([]),
});

type QuizQuestionOut = {
  stem: string;
  options: string[];
  answerIndex: number;
  explain: string;
  /** where the answer is: seconds into the video, or a page, and the line itself */
  sec: number | null;
  page: number | null;
  /** the PDF beside the lesson that page is in */
  file: { url: string; name: string } | null;
  /** the piece of the chapter it is in */
  itemId: string | null;
  quote: string | null;
};

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

type Line = Unit & { file?: { url: string; name: string } };

/** Keep only well-formed questions, with the options shuffled (models like putting the answer first). */
function clean(raw: unknown, lines: Line[]): QuizQuestionOut[] {
  const list = (raw as { questions?: unknown })?.questions;
  if (!Array.isArray(list)) return [];
  const out: QuizQuestionOut[] = [];
  for (const q of list as Record<string, unknown>[]) {
    const stem = typeof q?.question === "string" ? q.question.trim() : "";
    const options = Array.isArray(q?.options)
      ? (q.options as unknown[]).filter((o): o is string => typeof o === "string" && !!o.trim()).map((o) => o.trim())
      : [];
    const answer = typeof q?.answer === "number" ? q.answer : -1;
    if (!stem || options.length < 3 || options.length > 4 || new Set(options).size !== options.length) continue;
    if (answer < 0 || answer >= options.length) continue;
    const correct = options[answer]!;
    const shuffled = [...options].sort(() => Math.random() - 0.5);
    const n = typeof q.line === "number" ? q.line : Number(/\d+/.exec(String(q.line ?? ""))?.[0]);
    const from = lines[n - 1];
    out.push({
      stem,
      options: shuffled,
      answerIndex: shuffled.indexOf(correct),
      explain: typeof q.explain === "string" ? q.explain.trim() : "",
      sec: from?.sec ?? null,
      page: from?.page ?? null,
      file: from?.file ?? null,
      itemId: from?.itemId ?? null,
      quote: from?.text.slice(0, 400) ?? null,
    });
  }
  return out.slice(0, 3);
}

export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer?.employeeId) return json(401, { error: "Sign in first." });
  if (!typhoonConfigured()) return json(503, { error: "The assistant is not switched on yet." });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, { error: "Bad request." });
  const { courseId, chapterId, lang, pageLang, avoid } = parsed.data;

  const chapter = await db.chapter.findFirst({
    where: { id: chapterId, courseId, course: { status: "PUBLISHED" } },
    select: {
      titleEn: true,
      titleTh: true,
      course: { select: { titleEn: true, titleTh: true, aiEnabled: true } },
    },
  });
  if (!chapter) return json(404, { error: "Chapter not found." });
  if (!chapter.course.aiEnabled) return json(403, { error: lang === "th" ? "คอร์สนี้ปิดการใช้โมบี้ไว้" : "Moby is switched off for this course." });

  const since = new Date(Date.now() - 24 * 3600_000);
  const used = await db.aiQuestion.count({ where: { userId: viewer.userId, createdAt: { gte: since } } });
  if (used >= DAILY_LIMIT) {
    return json(429, {
      error:
        lang === "th"
          ? `วันนี้ใช้ AI ครบ ${DAILY_LIMIT} ครั้งแล้ว ลองใหม่พรุ่งนี้นะ`
          : `You've used the assistant ${DAILY_LIMIT} times today. Try again tomorrow.`,
    });
  }

  // numbered line by line, so the answer can name the one it comes from;
  // a long chapter is thinned out evenly rather than cut off at the end
  const passages = wholeOf(await coursePassages(courseId, pageLang ?? lang), { chapterId }, 24);
  const lines: Line[] = [];
  let length = 0;
  for (const u of passages.flatMap((p) => p.units.map((unit) => ({ ...unit, file: p.file, itemId: unit.itemId ?? p.itemId })))) {
    if (length > 20_000) break;
    lines.push(u);
    length += u.text.length;
  }
  const material =
    `Course: ${chapter.course.titleTh ?? ""} (${chapter.course.titleEn})\n` +
    `Chapter: ${chapter.titleTh ?? ""} (${chapter.titleEn})\n` +
    lines.map((u, i) => `[${i + 1}] ${u.text}`).join("\n");

  const system =
    "You write short quizzes that check whether an employee understood one chapter of a training course. " +
    "Use only the material given; never test facts it does not contain. " +
    "Write 3 multiple-choice questions, each with 4 options and exactly one correct answer. " +
    "Ask about understanding and applying the ideas (what to do in a situation, why something matters), not trivia like chapter numbers or titles. " +
    "Wrong options must be plausible but clearly wrong according to the material. Keep options short and similar in length. " +
    (lang === "th" ? "Write everything in Thai (technical terms may stay in English). " : "Write everything in English. ") +
    'Reply with JSON only: {"questions": [{"question": string, "options": [string, string, string, string], "answer": index of the correct option (0-3), ' +
    '"explain": one sentence on why it is right, without line numbers, "line": the number of the one line of the material that shows the answer}]}';

  const user =
    `Material:\n${material}` +
    (avoid.length ? `\n\nAsk different questions from these, already asked:\n${avoid.map((a) => `- ${a}`).join("\n")}` : "");

  const ask = async () => {
    const res = await typhoon().chat.completions.create(
      {
        model: TYPHOON_CHAT_MODEL,
        temperature: 0.7,
        max_tokens: 1800,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
      { timeout: 25_000, maxRetries: 0 },
    );
    const questions = clean(firstJson(res.choices[0]?.message?.content ?? ""), lines);
    if (questions.length < 2) throw new Error("Too few usable questions.");
    return questions;
  };

  try {
    const questions = await ask().catch(ask);
    await db.aiQuestion
      .create({
        data: {
          userId: viewer.userId,
          courseId,
          question: `[quiz] ${chapter.titleEn}`,
          answer: questions.map((q) => q.stem).join("\n").slice(0, 8000),
        },
      })
      .catch(() => {});
    return json(200, { questions, remaining: Math.max(0, DAILY_LIMIT - used - 1) });
  } catch {
    return json(502, {
      error:
        lang === "th"
          ? "สร้างแบบทดสอบไม่สำเร็จ ลองใหม่อีกครั้ง"
          : "Couldn't write a quiz right now. Please try again.",
    });
  }
}
