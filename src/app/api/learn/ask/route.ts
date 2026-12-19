import { z } from "zod";
import { db } from "@/lib/db";
import { chatLangOf, writtenIn } from "@/components/learning/chat-lang";
import { LATER, OUTSIDE, type AnswerSource } from "@/components/learning/answer";
import { getViewer } from "@/server/session";
import { typhoon, TYPHOON_CHAT_MODEL, typhoonConfigured } from "@/server/typhoon";
import { analyseQuestion, isStillToCome, sourcesAnswer, termsIn } from "@/server/study-ai";
import {
  coursePassages,
  earlierPassages,
  learnerReach,
  passageAt,
  rankPassages,
  wholeOf,
  type Passage,
} from "@/server/study-passages";

/**
 * The study assistant's answers (retrieval-augmented).
 *
 * The question is read together with the conversation, widened into Thai and
 * English search terms, and the course's passages (chapter text, the speech in
 * its videos, the pages of its documents) are ranked. Typhoon answers from the
 * best few only. Every line of them is numbered, so a citation names one
 * subtitle line or one line of a page: the page turns it into a link that plays
 * that moment, or opens the document there with the line highlighted.
 *
 * The reply is in the language the learner types, whatever the menus are in. An
 * answer that starts in the other language is dropped and written again before
 * any of it is sent.
 *
 * Every course is known, but only what the learner has reached is given to the
 * model that answers: the chapters they finished, the one that is open and those
 * before it, and the chapters they finished in other courses. Whether the
 * question is about something still to come is decided in a step of its own;
 * then the reply says they are not there yet and no more, naming neither the
 * chapter nor the course.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 40);

const body = z.object({
  courseId: z.string().min(1).max(64),
  /** what is open in front of them, and where in it they are */
  chapterId: z.string().max(64).optional(),
  itemId: z.string().max(64).optional(),
  documentId: z.string().max(64).optional(),
  sec: z.number().min(0).max(100_000).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  question: z.string().trim().min(2).max(800),
  /** the language of the page, which the highlighted text has to match */
  lang: z.enum(["th", "en"]).default("th"),
  /** the language the conversation has been in so far */
  chatLang: z.enum(["th", "en"]).optional(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }))
    .max(8)
    .default([]),
});

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

const text = (status: number, message: string) =>
  new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/** How much of the best passages the model is given. */
const MAX_CHARS = 11_000;

export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer?.employeeId) return text(401, "Sign in first.");
  if (!typhoonConfigured()) return text(503, "The assistant is not switched on yet.");

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return text(400, "Bad request.");
  const { courseId, chapterId, itemId, documentId, sec, page, question, lang, history } = parsed.data;
  const reply = chatLangOf(question, parsed.data.chatLang ?? lang);
  const say = (en: string, th: string) => (reply === "th" ? th : en);

  const course = await db.course.findFirst({
    where: { id: courseId, status: "PUBLISHED" },
    select: { id: true, titleEn: true, titleTh: true, aiEnabled: true },
  });
  if (!course) return text(404, "Course not found.");
  if (!course.aiEnabled) return text(403, say("Moby is switched off for this course.", "คอร์สนี้ปิดการใช้โมบี้ไว้"));

  const since = new Date(Date.now() - 24 * 3600_000);
  const used = await db.aiQuestion.count({ where: { userId: viewer.userId, createdAt: { gte: since } } });
  if (used >= DAILY_LIMIT) {
    return text(
      429,
      say(`You've asked ${DAILY_LIMIT} questions today. Try again tomorrow.`, `วันนี้ถามครบ ${DAILY_LIMIT} คำถามแล้ว ลองใหม่พรุ่งนี้นะ`),
    );
  }

  const courseTitle = reply === "th" ? (course.titleTh ?? course.titleEn) : course.titleEn;
  const reachSoon = learnerReach(viewer.employeeId, course.id, chapterId);
  const planSoon = analyseQuestion(question, courseTitle, history);
  // a first question stands alone, so both readings of it run side by side;
  // a later one has to be completed from the conversation first
  const toComeSoon = Promise.all([reachSoon, history.length ? planSoon.then((p) => p.question) : question]).then(([r, q]) =>
    isStillToCome(r, course.id, chapterId, q),
  );
  const [all, reach, plan, toCome] = await Promise.all([coursePassages(course.id, lang), reachSoon, planSoon, toComeSoon]);
  const stillToCome = toCome && !plan.smallTalk && !plan.pointsBack && plan.scope === "topic";
  const reached = all.filter((p) => !p.chapterId || reach.chapters.has(p.chapterId));
  const here = documentId ? { documentId, page } : { chapterId, itemId, sec: sec === undefined ? undefined : Math.floor(sec), page };
  const now = passageAt(reached, here);

  let picked: Passage[] = [];
  if (!plan.smallTalk) {
    if (plan.scope === "whole") picked = wholeOf(reached, here, 10);
    else {
      const known = [...reached, ...(await earlierPassages(reach.earlier, plan.terms, lang))];
      picked = rankPassages(known, plan.terms, 6);
      if (plan.scope === "moment" && now) picked = [now, ...picked.filter((p) => p !== now).slice(0, 2)];
    }
    // nothing matched: answer from what is open, so the reply is still grounded
    if (!picked.length) picked = wholeOf(reached, here, 4);
  }

  // every line gets its own number: that is what makes a citation exact
  const sources: AnswerSource[] = [];
  const blocks: string[] = [];
  const share = Math.max(700, Math.floor(MAX_CHARS / Math.max(1, picked.length)));
  for (const p of picked) {
    const first = p.units[0];
    const what = p.documentId
      ? `Document "${p.title}", page ${first?.page}`
      : `${p.courseTitle ? `Earlier course "${p.courseTitle}", ` : ""}Chapter ${p.chapterNo} "${p.title}"` +
        (p.file ? `, file "${p.file.name}"` : "") +
        (first?.page != null ? `, page ${first.page}` : first?.sec != null ? `, video from ${mmss(first.sec)}` : "");
    const lines: string[] = [];
    let length = 0;
    for (const u of p.units) {
      if (length > share) break;
      const id = `S${sources.length + 1}`;
      sources.push({
        id,
        chapterId: p.chapterId,
        itemId: u.itemId ?? p.itemId ?? null,
        chapterNo: p.chapterNo,
        documentId: p.documentId,
        file: p.file ?? null,
        title: p.title,
        sec: u.sec,
        page: u.page,
        quote: u.text.slice(0, 400),
        courseSlug: p.courseSlug ?? null,
        courseTitle: p.courseTitle ?? null,
      });
      lines.push(`[${id}] ${u.text}`);
      length += u.text.length;
    }
    blocks.push(`## ${what}${p === now ? " (open on the learner's screen now)" : ""}\n${lines.join("\n")}`);
  }
  const sourceText = blocks.join("\n\n");

  const inLanguage = say(
    "Reply in English only. Source text in Thai must be put into English.",
    "ตอบเป็นภาษาไทยทั้งหมด แม้แหล่งข้อมูลจะเป็นภาษาอังกฤษ (คงศัพท์เทคนิคภาษาอังกฤษไว้ได้)",
  );
  const system =
    `You are Moby (โมบี้), the friendly AI study assistant for the course "${courseTitle}" at 1Moby. ` +
    (plan.smallTalk
      ? "The learner is only making small talk. Reply warmly in one or two sentences and offer to help with the course. "
      : "Answer from the numbered source lines given with the question. " +
        "After each fact put the number of the one line it comes from, like [S12]: the line that really says it, not the first line of the source. " +
        "Cite at most two lines for one fact, never a range, and cite nothing when you say that the material does not mention something. When a document and a video both say it, cite both. " +
        "The app turns a number into a link to that moment or page, so never write a number in any other form or make it part of a sentence (no 'as stated in [S12]'), and never write chapter numbers, times or page numbers yourself unless they ask where something is. " +
        "Never invent facts about the course. " +
        "The sources are only what this learner has studied so far. Refer back to earlier chapters or earlier courses when that helps. " +
        "Never say, hint or promise that a later chapter or another course covers something, and never name one that is not in the sources. " +
        `If the sources do not answer the question, start your reply with the exact token ${OUTSIDE} on its own line, then: ` +
        "(1) say in one short sentence that this course does not cover it; " +
        "(2) if it is general workplace or technical knowledge, give a brief, useful general answer (2-4 sentences) and say plainly it is general knowledge, not from the course, without citing sources; " +
        "(3) for anything specific to the company (policies, benefits, leave, pay, numbers, people, internal tools or procedures) give no general answer, no typical figures and no ranges at all, only say who to ask, such as HR or their supervisor. " +
        `If the sources answer it, or only part of it, do not use ${OUTSIDE}: answer that part with citations and say what is not covered. ` +
        "Keep it short: a few sentences, or a short list with '- '. Use no headings and no tables. ") +
    "Friendly, clear tone. " +
    inLanguage;

  const record = await db.aiQuestion.create({
    data: { userId: viewer.userId, courseId: course.id, question },
    select: { id: true },
  });

  const encoder = new TextEncoder();
  const meta = { sources, lang: reply, remaining: Math.max(0, DAILY_LIMIT - used - 1) };

  const stream = new ReadableStream({
    async start(controller) {
      const send = (s: string) => controller.enqueue(encoder.encode(s));
      send(JSON.stringify(meta) + "\n");
      let answer = "";

      /** One answer, streamed once its opening is seen to be in the right language; false when it is not. */
      let outside = false;
      /**
       * The course does not cover it: say so, name the subject, and invite a
       * question on the course. No general answer, however helpful (owner,
       * 2026-12-19: Moby speaks of the course only).
       */
      const refuse = async () => {
        let line = "";
        try {
          const res = await typhoon().chat.completions.create(
            {
              model: TYPHOON_CHAT_MODEL,
              temperature: 0,
              max_tokens: 80,
              messages: [
                {
                  role: "system",
                  content:
                    "Write one short sentence saying this course does not cover the subject of the question, naming that subject in a few words: " +
                    say("'This course does not cover <the subject>.'", "'คอร์สนี้ไม่ได้สอนเรื่อง<หัวข้อนั้น>' เขียนเป็นภาษาไทยทั้งประโยค") +
                    " Nothing else. " +
                    inLanguage,
                },
                { role: "user", content: `Course: ${courseTitle}\nQuestion: ${plan.question}` },
              ],
            },
            { timeout: 15_000, maxRetries: 0 },
          );
          line = (res.choices[0]?.message?.content ?? "").trim().split("\n")[0]!.slice(0, 240);
        } catch {}
        answer =
          `${OUTSIDE}\n` +
          (line || say("This course does not cover that.", "คอร์สนี้ไม่ได้สอนเรื่องนี้")) +
          "\n\n" +
          say("You can ask me questions about the course material :)", "ถามเรื่องในเนื้อหาของคอร์สนี้ได้เลยนะ :)");
        send(answer);
      };

      const write = async (strict: boolean): Promise<boolean> => {
        const completion = await typhoon().chat.completions.create({
          model: TYPHOON_CHAT_MODEL,
          temperature: strict ? 0.1 : 0.3,
          max_tokens: 900,
          stream: true,
          messages: [
            { role: "system", content: system },
            ...history.slice(-6).map((h) => ({ role: h.role, content: h.content.replace(/\[S[^\]]*\]/g, "").slice(0, 2000) })),
            {
              role: "user",
              content:
                (plan.smallTalk ? "" : `Sources:\n${sourceText || "(none)"}\n\n`) +
                `Question: ${question}` +
                (plan.question !== question ? `\nWhat they mean, going by the conversation: ${plan.question}` : "") +
                `\n\n${inLanguage}`,
            },
          ],
        });
        let held = "";
        let checked = false;
        for await (const chunk of completion) {
          const delta = chunk.choices[0]?.delta?.content ?? "";
          if (!delta) continue;
          if (checked) {
            answer += delta;
            send(delta);
            continue;
          }
          held += delta;
          // outside the course: none of what follows is shown (owner, 2026-12-19)
          if (held.trimStart().startsWith(OUTSIDE)) {
            completion.controller.abort();
            outside = true;
            return true;
          }
          const words = held.replace(/\[[^\]]*\]?/g, "");
          if (words.length < 90) continue;
          if (!strict && !writtenIn(words, reply)) {
            completion.controller.abort();
            return false;
          }
          checked = true;
          answer = held;
          send(held);
        }
        if (!checked) {
          if (!strict && !writtenIn(held.replace(/\[[^\]]*\]?/g, ""), reply)) return false;
          answer = held;
          send(held);
        }
        return true;
      };

      try {
        // the company's own facts are never guessed: without them in the
        // material, the answer is where to ask, written here rather than by the model
        if (plan.companySpecific && !(await sourcesAnswer(plan.question, sourceText))) {
          answer =
            `${OUTSIDE}\n` +
            say(
              "This is specific to the company and isn't in this course's material, so the assistant won't guess: the real policy may differ.\n\nPlease ask HR (HROD) or your supervisor.",
              "เรื่องนี้เป็นข้อมูลเฉพาะของบริษัท ซึ่งไม่มีอยู่ในเนื้อหาคอร์สนี้ ผู้ช่วยจึงไม่ตอบแทน เพื่อไม่ให้ได้ข้อมูลที่อาจไม่ตรงกับนโยบายจริง\n\nสอบถามได้ที่ฝ่าย HR (HROD) หรือหัวหน้าของคุณ",
            );
          send(answer);
          return;
        }
        // something to come, and nothing studied so far explains it: say so and
        // no more, written here so the model cannot hint at it
        if (stillToCome && !(await sourcesAnswer(plan.question, sourceText, termsIn(question, sourceText)))) {
          answer =
            `${LATER}\n` +
            say(
              "You haven't got to this yet, so I'll leave it for now. Ask me again once you have.\n\nMeanwhile, ask me about the chapter you're on or anything you've already studied.",
              "เรื่องนี้ยังเรียนไม่ถึง เลยยังไม่ขอพูดถึงนะ เมื่อเรียนถึงแล้วกลับมาถามได้เลย\n\nตอนนี้ถามเรื่องในบทที่กำลังเรียน หรือบทที่เรียนผ่านมาแล้วได้",
            );
          send(answer);
          return;
        }
        if (!(await write(false))) await write(true);
        if (outside) await refuse();
      } catch {
        if (!answer) {
          answer = say(
            "Sorry, the assistant can't answer right now. Please try again in a moment.",
            "ขออภัย ตอนนี้ผู้ช่วยตอบไม่ได้ ลองใหม่อีกครั้งในอีกสักครู่",
          );
          send(answer);
        }
      } finally {
        await db.aiQuestion.update({ where: { id: record.id }, data: { answer: answer.slice(0, 8000) } }).catch(() => {});
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
