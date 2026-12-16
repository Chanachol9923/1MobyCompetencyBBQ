import "server-only";
import { db } from "@/lib/db";
import type { BankQuestion } from "@/server/course-questions-admin";
import { firstJson } from "@/server/study-ai";
import { coursePassages } from "@/server/study-passages";
import { typhoon, TYPHOON_CHAT_MODEL } from "@/server/typhoon";

/**
 * Drafts test questions from what a course really says: its videos, documents
 * and summaries. The course is cut into a few parts and each call writes the
 * questions of one, so the browser can show how far it has got and one slow
 * answer loses only its own part. Nothing is saved here.
 */

/** How many parts a course is drafted in, and how many questions each gives. */
const PARTS = 3;
const PER_PART = 3;
const MAX_CHARS = 14_000;

/** Keep only well-formed drafted questions; the model's JSON is not trusted. */
function cleanDraft(raw: unknown): BankQuestion[] {
  const list = (raw as { questions?: unknown })?.questions;
  if (!Array.isArray(list)) return [];
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const out: BankQuestion[] = [];
  for (const q of list as Record<string, unknown>[]) {
    const stemEn = str(q?.questionEn);
    const stemTh = str(q?.questionTh);
    const options = Array.isArray(q?.options)
      ? (q.options as Record<string, unknown>[]).map((o) => ({ en: str(o?.en), th: str(o?.th) }))
      : [];
    // asked for as a number, given now and then as "2" or "C"
    const said = String(q?.answer ?? "").trim();
    const answer = /^\d$/.test(said) ? Number(said) : /^[A-D]$/i.test(said) ? said.toUpperCase().charCodeAt(0) - 65 : -1;
    if (!stemEn && !stemTh) continue;
    if (options.length < 3 || options.length > 4 || options.some((o) => !o.en && !o.th)) continue;
    if (answer < 0 || answer >= options.length) continue;
    out.push({
      stemEn: stemEn || stemTh,
      stemTh,
      options: options.map((o) => ({ en: o.en || o.th, th: o.th || o.en })),
      answerIndex: answer,
      explainEn: str(q?.explainEn),
      explainTh: str(q?.explainTh),
    });
  }
  return out.slice(0, PER_PART + 1);
}

const SYSTEM =
  "You write the pre/post-test for a corporate training course, to check whether an employee understood and can apply it. " +
  "Use only the material given; never test facts it does not contain. " +
  `Write ${PER_PART} multiple-choice questions spread across the material, each with 4 options and exactly one correct answer. ` +
  "Ask about understanding and applying the ideas, not trivia like chapter numbers or titles. " +
  "Wrong options must be plausible but clearly wrong according to the material; keep options short and similar in length. " +
  "Write every text in both English and Thai (technical terms may stay in English in the Thai). " +
  'Reply with JSON only: {"questions": [{"questionEn": string, "questionTh": string, ' +
  '"options": [{"en": string, "th": string} x4], "answer": index of the correct option (0-3), ' +
  '"explainEn": one sentence on why it is right, "explainTh": the same in Thai}]}';

/** The questions of one part; `parts` says how many calls the whole course takes. */
export async function draftQuestions(
  courseId: string,
  part: number,
  avoid: string[],
): Promise<{ course: { id: string; titleEn: string }; parts: number; questions: BankQuestion[] } | null> {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true, titleEn: true, titleTh: true, descriptionEn: true, descriptionTh: true },
  });
  if (!course) return null;

  // one piece of text for each chapter and document, shared out over the parts
  const texts = new Map<string, string>();
  for (const p of await coursePassages(course.id, "th")) {
    const key = p.documentId ?? p.chapterId;
    const head = p.documentId ? `Document "${p.title}"` : `Chapter ${p.chapterNo} "${p.title}"`;
    texts.set(key, `${texts.get(key) ?? head}\n${p.units.map((u) => u.text).join(" ")}`);
  }
  const all = [...texts.values()];
  const parts = Math.min(PARTS, Math.max(1, all.length));
  const mine = all.filter((_, i) => i % parts === part);
  const share = Math.floor(MAX_CHARS / Math.max(1, mine.length));
  const material = [
    `Course: ${course.titleTh ?? ""} (${course.titleEn})`,
    course.descriptionTh ?? course.descriptionEn ?? "",
    ...mine.map((t) => t.slice(0, share)),
  ]
    .filter(Boolean)
    .join("\n\n");

  const ask = async () => {
    const res = await typhoon().chat.completions.create(
      {
        model: TYPHOON_CHAT_MODEL,
        temperature: 0.5,
        max_tokens: 3000,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content:
              `Material:\n${material}` +
              (avoid.length ? `\n\nAlready asked, do not repeat:\n${avoid.map((s) => `- ${s}`).join("\n")}` : ""),
          },
        ],
      },
      { timeout: 50_000, maxRetries: 0 },
    );
    const questions = cleanDraft(firstJson(res.choices[0]?.message?.content ?? ""));
    if (!questions.length) throw new Error("No usable questions.");
    return questions;
  };
  const first = await ask().catch(() => []);
  if (first.length >= PER_PART - 1) return { course, parts, questions: first };
  // a thin answer is asked for once more, and the fuller one is kept
  const second = await ask().catch((err) => {
    if (first.length) return [];
    throw err;
  });
  return { course, parts, questions: second.length > first.length ? second : first };
}
