"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { NotAuthorised, assertPermission, recordActivity } from "@/server/session";
import { typhoonConfigured } from "@/server/typhoon";
import { parseOptions } from "@/server/course-test";
import type { Bilingual } from "@/components/admin/admin-types";

/**
 * The administrator's side of the pre/post-test bank (`CourseQuestion`).
 *
 * An administrator writes the questions, or asks Typhoon for a draft written
 * from the whole course (`question-draft.ts`) and then checks and edits it
 * before saving: a draft is never saved on its own. Saving replaces the course's bank in one
 * transaction. All of it sits behind `manage_lms`, like the course editor.
 *
 * Until migration 0015 is applied the table does not exist: reading says so
 * (`available: false`) and saving refuses, rather than failing loudly.
 */

export type BankQuestion = {
  stemEn: string;
  stemTh: string;
  options: Bilingual[];
  answerIndex: number;
  explainEn: string;
  explainTh: string;
};

export type BankResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: Bilingual };

const msg = (en: string, th: string): Bilingual => ({ en, th });
const fail = (en: string, th: string) => ({ ok: false as const, error: msg(en, th) });

const NO_TABLE = () =>
  fail(
    "The question bank is not ready yet. Ask whoever looks after the website to update the database.",
    "คลังข้อสอบยังไม่พร้อมใช้ ให้ผู้ดูแลเว็บไซต์อัปเดตฐานข้อมูลก่อน",
  );

function isMissingTable(err: unknown) {
  const e = err as { code?: string; message?: string } | null;
  return (
    e?.code === "P2021" ||
    (/CourseQuestion/.test(e?.message ?? "") && /does not exist/i.test(e?.message ?? ""))
  );
}

async function guard() {
  try {
    return await assertPermission(PERMISSIONS.MANAGE_LMS);
  } catch (err) {
    if (err instanceof NotAuthorised) return null;
    throw err;
  }
}

const DENIED = () =>
  fail("You do not have permission to edit courses.", "คุณไม่มีสิทธิ์แก้ไขคอร์ส");

const courseIdSchema = z.object({ courseId: z.string().min(1).max(64) });

/* -------------------------------------------------------------------- read */

export async function getCourseQuestionBank(
  input: z.input<typeof courseIdSchema>,
): Promise<BankResult<{ available: boolean; aiAvailable: boolean; questions: BankQuestion[] }>> {
  if (!(await guard())) return DENIED();
  const parsed = courseIdSchema.safeParse(input);
  if (!parsed.success) return fail("Unknown course.", "ไม่พบคอร์สนี้");

  const aiAvailable = typhoonConfigured();
  try {
    const rows = await db.courseQuestion.findMany({
      where: { courseId: parsed.data.courseId },
      orderBy: { sortOrder: "asc" },
    });
    return {
      ok: true,
      data: {
        available: true,
        aiAvailable,
        questions: rows.map((q) => ({
          stemEn: q.stemEn,
          stemTh: q.stemTh ?? "",
          options: parseOptions(q.options) ?? [],
          answerIndex: q.answerIndex,
          explainEn: q.explainEn ?? "",
          explainTh: q.explainTh ?? "",
        })),
      },
    };
  } catch (err) {
    if (isMissingTable(err)) {
      return { ok: true, data: { available: false, aiAvailable, questions: [] } };
    }
    throw err;
  }
}

/* -------------------------------------------------------------------- save */

const text = (max: number) => z.string().trim().max(max);

const questionSchema = z
  .object({
    stemEn: text(600),
    stemTh: text(600),
    options: z
      .array(z.object({ en: text(300), th: text(300) }))
      .min(2)
      .max(6),
    answerIndex: z.number().int().min(0).max(5),
    explainEn: text(600),
    explainTh: text(600),
  })
  .refine((q) => q.stemEn || q.stemTh, "stem")
  .refine((q) => q.answerIndex < q.options.length, "answer")
  .refine((q) => q.options.every((o) => o.en || o.th), "option");

const saveSchema = courseIdSchema.extend({
  questions: z.array(questionSchema).max(50),
});

export async function saveCourseQuestionBank(
  input: z.input<typeof saveSchema>,
): Promise<BankResult<{ count: number }>> {
  const viewer = await guard();
  if (!viewer) return DENIED();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "Every question needs its text, at least two options and a correct answer.",
      "ทุกข้อต้องมีคำถาม อย่างน้อย 2 ตัวเลือก และคำตอบที่ถูก 1 ข้อ",
    );
  }
  const { courseId, questions } = parsed.data;

  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true, slug: true, titleEn: true },
  });
  if (!course) return fail("That course no longer exists.", "ไม่พบคอร์สนี้แล้ว");

  try {
    await db.$transaction([
      // the bank is replaced as a whole; past results keep their scores
      db.courseQuestion.deleteMany({ where: { courseId } }),
      db.courseQuestion.createMany({
        data: questions.map((q, i) => ({
          courseId,
          sortOrder: i,
          // either language alone is enough; the English column may not be empty
          stemEn: q.stemEn || q.stemTh,
          stemTh: q.stemTh || null,
          options: q.options.map((o) => ({ en: o.en || o.th, th: o.th || o.en })),
          answerIndex: q.answerIndex,
          explainEn: q.explainEn || null,
          explainTh: q.explainTh || null,
        })),
      }),
    ]);
  } catch (err) {
    if (isMissingTable(err)) return NO_TABLE();
    throw err;
  }

  await recordActivity({
    viewer,
    action: "Saved course test questions",
    targetType: "Course",
    targetId: course.id,
    targetLabel: course.titleEn,
    detail: `${questions.length} questions`,
  });
  revalidatePath(`/lms/${course.slug}`);
  revalidatePath("/admin/lms", "layout");
  return { ok: true, data: { count: questions.length } };
}
