import { NextResponse } from "next/server";
import { z } from "zod";
import { can, PERMISSIONS } from "@/lib/permissions";
import { getViewer, recordActivity } from "@/server/session";
import { draftQuestions } from "@/server/question-draft";
import { typhoonConfigured } from "@/server/typhoon";

/**
 * One part of an AI draft of a course's test. A route and not a server action:
 * actions wait in line and are dropped when the person goes to another page,
 * and this one is meant to carry on while they do.
 */
export const maxDuration = 120;

const body = z.object({
  courseId: z.string().min(1).max(64),
  part: z.number().int().min(0).max(9),
  avoid: z.array(z.string().max(600)).max(60).default([]),
});

const fail = (status: number, en: string, th: string) => NextResponse.json({ error: { en, th } }, { status });

export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer || viewer.status === "SUSPENDED" || !can(viewer.permissions, PERMISSIONS.MANAGE_LMS)) {
    return fail(403, "You do not have permission to do that.", "คุณไม่มีสิทธิ์ทำรายการนี้");
  }
  if (!typhoonConfigured()) {
    return fail(503, "The AI assistant is not switched on. Write the questions by hand.", "ยังไม่ได้เปิดใช้ผู้ช่วย AI กรุณาเขียนข้อสอบเอง");
  }
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Unknown course.", "ไม่พบคอร์สนี้");
  const { courseId, part, avoid } = parsed.data;
  try {
    const draft = await draftQuestions(courseId, part, avoid);
    if (!draft) return fail(404, "That course no longer exists.", "ไม่พบคอร์สนี้แล้ว");
    if (part === 0) {
      await recordActivity({
        viewer,
        action: "Drafted course test with AI",
        targetType: "Course",
        targetId: draft.course.id,
        targetLabel: draft.course.titleEn,
      });
    }
    return NextResponse.json({ parts: draft.parts, questions: draft.questions });
  } catch {
    return fail(
      502,
      "The AI could not draft questions right now. Try again, or write them by hand.",
      "AI ร่างข้อสอบไม่สำเร็จในตอนนี้ ลองใหม่อีกครั้ง หรือเขียนข้อสอบเอง",
    );
  }
}
