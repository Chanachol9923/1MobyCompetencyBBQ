"use server";

/**
 * Training journeys for the administrator: build them, publish them, take them
 * away. Learners read them through `journeys.ts`.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/lib/permissions";
import { BLOB_URL, removeBlobs } from "@/server/blob";
import { getAllPrerequisiteIds } from "@/server/course-prerequisites";
import { USABLE_COURSE } from "@/server/journeys";
import { getPointRules, projectPay } from "@/server/point-rules";
import { assertPermission, NotAuthorised, recordActivity, type Viewer } from "@/server/session";
import { chapterKind } from "@/components/learning/model";
import {
  MAX_CHEST_POINTS,
  MAX_JOURNEY_COURSES,
  type AdminJourneyRow,
  type JourneyEditorData,
  type JourneyResult,
} from "@/components/admin/studio/journey-types";

const fail = (en: string, th: string): JourneyResult => ({ ok: false, error: { en, th } });

async function guarded(run: (viewer: Viewer) => Promise<JourneyResult>): Promise<JourneyResult> {
  try {
    return await run(await assertPermission(PERMISSIONS.MANAGE_LMS));
  } catch (err) {
    if (err instanceof NotAuthorised) return fail(err.message, "คุณไม่มีสิทธิ์ดำเนินการนี้");
    throw err;
  }
}

function changed() {
  revalidatePath("/admin/lms", "layout");
  revalidatePath("/lms", "layout");
  revalidatePath("/reward");
}

const gone = () => fail("That journey no longer exists.", "ไม่พบเส้นทางนี้แล้ว");

/* ----------------------------------------------------------------- reading */

export async function listJourneys(): Promise<AdminJourneyRow[]> {
  await assertPermission(PERMISSIONS.MANAGE_LMS);
  const rows = await db.learningPath.findMany({
    orderBy: { titleEn: "asc" },
    include: {
      steps: {
        orderBy: { sortOrder: "asc" },
        select: {
          chestPoints: true,
          course: {
            select: { id: true, titleEn: true, titleTh: true, cover: true, status: true, _count: { select: { chapters: true } } },
          },
        },
      },
      _count: { select: { completions: true } },
    },
  });
  return rows.map((p) => ({
    id: p.id,
    titleEn: p.titleEn,
    titleTh: p.titleTh,
    cover: p.cover,
    status: p.status,
    courses: p.steps.map(({ course: { status, _count, ...c } }) => ({
      ...c,
      usable: status === "PUBLISHED" && _count.chapters > 0,
    })),
    chests: p.steps.filter((s) => s.chestPoints > 0).length,
    points: p.steps.reduce((n, s) => n + s.chestPoints, projectPay(p)),
    finished: p._count.completions,
  }));
}

export async function getJourneyEditor(id: string): Promise<JourneyEditorData | null> {
  await assertPermission(PERMISSIONS.MANAGE_LMS);
  const [p, courses, requires, rules] = await Promise.all([
    db.learningPath.findUnique({
      where: { id },
      include: {
        steps: { orderBy: { sortOrder: "asc" }, select: { courseId: true, chestPoints: true } },
        _count: { select: { completions: true } },
      },
    }),
    db.course.findMany({
      where: { OR: [{ status: { not: "ARCHIVED" } }, { pathSteps: { some: { pathId: id } } }] },
      orderBy: { titleEn: "asc" },
      select: {
        id: true,
        titleEn: true,
        titleTh: true,
        category: true,
        level: true,
        hours: true,
        cover: true,
        status: true,
        chapters: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, kind: true, titleEn: true, titleTh: true, minutes: true },
        },
      },
    }),
    getAllPrerequisiteIds(),
    getPointRules(),
  ]);
  if (!p) return null;
  return {
    id: p.id,
    slug: p.slug,
    status: p.status,
    finished: p._count.completions,
    draft: {
      titleEn: p.titleEn,
      titleTh: p.titleTh ?? "",
      descriptionEn: p.descriptionEn ?? "",
      descriptionTh: p.descriptionTh ?? "",
      audience: p.audience ?? "",
      cover: p.cover ?? "",
      steps: p.steps,
      hasProject: Boolean(p.projectTitleEn),
      projectTitleEn: p.projectTitleEn ?? "",
      projectTitleTh: p.projectTitleTh ?? "",
      projectBriefEn: p.projectBriefEn ?? "",
      projectBriefTh: p.projectBriefTh ?? "",
      projectDeliverableEn: p.projectDeliverableEn ?? "",
      projectDeliverableTh: p.projectDeliverableTh ?? "",
      finalPoints: projectPay(p),
    },
    courses: courses.map((c) => ({
      ...c,
      chapters: c.chapters.map((ch) => ({ ...ch, kind: chapterKind(ch.kind) })),
      requires: requires?.get(c.id) ?? [],
    })),
    rules: { chapter: rules.chapter, preTest: rules.preTest, postTest: rules.postTest },
  };
}

/* ----------------------------------------------------------------- writing */

const name = z.string().trim().min(1).max(160);
const line = z.string().trim().max(160);
const text = z.string().trim().max(4000);
const points = z.number().int().min(0).max(MAX_CHEST_POINTS);

const createSchema = z.object({ titleEn: name, titleTh: line, cover: z.string().max(200) });

/** A new journey is a draft: nothing reaches learners by accident. */
export async function createJourney(input: z.input<typeof createSchema>): Promise<JourneyResult> {
  return guarded(async (viewer) => {
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) return fail("Give the journey a name first.", "กรุณาตั้งชื่อเส้นทางก่อน");
    const { titleEn, titleTh, cover } = parsed.data;

    const base =
      titleEn
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "journey";
    const taken = new Set(
      (await db.learningPath.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((r) => r.slug),
    );
    let slug = base;
    for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;

    const path = await db.learningPath.create({
      data: { slug, titleEn, titleTh: titleTh || null, cover: cover || null, status: "DRAFT" },
      select: { id: true },
    });
    await recordActivity({
      viewer,
      action: "Created training journey",
      targetType: "LearningPath",
      targetId: path.id,
      targetLabel: titleEn,
    });
    changed();
    return { ok: true, id: path.id, message: { en: "Journey created as a draft", th: "สร้างเส้นทางเป็นฉบับร่างแล้ว" } };
  });
}

const draftSchema = z.object({
  id: z.string().min(1).max(64),
  titleEn: name,
  titleTh: line,
  descriptionEn: text,
  descriptionTh: text,
  audience: line,
  /** one of the house gradients, or a picture from our own store */
  cover: z.union([
    z.literal(""),
    z.string().max(600).regex(BLOB_URL),
    z.string().regex(/^from-\[#[0-9a-f]{3,8}\] to-\[#[0-9a-f]{3,8}\]$/i),
  ]),
  steps: z.array(z.object({ courseId: z.string().min(1).max(64), chestPoints: points })).max(MAX_JOURNEY_COURSES),
  hasProject: z.boolean(),
  projectTitleEn: line,
  projectTitleTh: line,
  projectBriefEn: text,
  projectBriefTh: text,
  projectDeliverableEn: text,
  projectDeliverableTh: text,
  finalPoints: points,
});

export async function saveJourney(input: z.input<typeof draftSchema>): Promise<JourneyResult> {
  return guarded(async (viewer) => {
    const parsed = draftSchema.safeParse(input);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      return field === "titleEn"
        ? fail("The journey needs an English name.", "เส้นทางต้องมีชื่อภาษาอังกฤษ")
        : field === "steps" || field === "finalPoints"
          ? fail(`Points go from 0 to ${MAX_CHEST_POINTS}.`, `คะแนนต้องอยู่ระหว่าง 0–${MAX_CHEST_POINTS}`)
          : fail("Something in the form is too long.", "มีข้อความบางช่องยาวเกินไป");
    }
    const d = parsed.data;
    if (d.hasProject && !d.projectTitleEn) {
      return fail("The final project needs an English name.", "โปรเจกต์สุดท้ายต้องมีชื่อภาษาอังกฤษ");
    }
    const ids = d.steps.map((s) => s.courseId);
    if (new Set(ids).size !== ids.length) {
      return fail("A course can stand on a journey only once.", "คอร์สเดียวกันอยู่ในเส้นทางได้ครั้งเดียว");
    }
    const [path, known, usable] = await Promise.all([
      db.learningPath.findUnique({ where: { id: d.id }, select: { id: true, status: true, cover: true } }),
      db.course.count({ where: { id: { in: ids } } }),
      db.course.count({ where: { id: { in: ids }, ...USABLE_COURSE } }),
    ]);
    if (!path) return gone();
    if (known !== ids.length) {
      return fail("One of these courses was deleted. Reload the page.", "มีคอร์สที่ถูกลบไปแล้ว กรุณาโหลดหน้าใหม่");
    }
    if (path.status === "PUBLISHED" && !usable) return noCourse();

    const opt = (v: string) => v || null;
    const p = (v: string) => (d.hasProject && v ? v : null);
    await db.$transaction([
      db.learningPath.update({
        where: { id: d.id },
        data: {
          titleEn: d.titleEn,
          titleTh: opt(d.titleTh),
          descriptionEn: opt(d.descriptionEn),
          descriptionTh: opt(d.descriptionTh),
          audience: opt(d.audience),
          cover: opt(d.cover),
          projectTitleEn: p(d.projectTitleEn),
          projectTitleTh: p(d.projectTitleTh),
          projectBriefEn: p(d.projectBriefEn),
          projectBriefTh: p(d.projectBriefTh),
          projectDeliverableEn: p(d.projectDeliverableEn),
          projectDeliverableTh: p(d.projectDeliverableTh),
          // 0 is the switch, the same one as under "Edit How to earn points";
          // the amount stays for when it is switched on again
          ...(d.finalPoints ? { projectPoints: d.finalPoints, projectPointsOn: true } : { projectPointsOn: false }),
        },
      }),
      db.learningPathStep.deleteMany({ where: { pathId: d.id } }),
      db.learningPathStep.createMany({ data: d.steps.map((s, i) => ({ ...s, pathId: d.id, sortOrder: i })) }),
    ]);
    if (path.cover !== d.cover) await removeBlobs([path.cover]);
    await recordActivity({
      viewer,
      action: "Updated training journey",
      targetType: "LearningPath",
      targetId: d.id,
      targetLabel: d.titleEn,
      detail: `${ids.length} course(s)`,
    });
    changed();
    return { ok: true, id: d.id, message: { en: "Saved", th: "บันทึกแล้ว" } };
  });
}

const noCourse = () =>
  fail(
    "Learners would see nothing yet. Put at least one published course on it first.",
    "ผู้เรียนจะยังไม่เห็นอะไร กรุณาใส่คอร์สที่เผยแพร่แล้วอย่างน้อย 1 คอร์สก่อน",
  );

const statusSchema = z.object({ id: z.string().min(1).max(64), status: z.enum(["DRAFT", "PUBLISHED"]) });

export async function setJourneyStatus(input: z.input<typeof statusSchema>): Promise<JourneyResult> {
  return guarded(async (viewer) => {
    const parsed = statusSchema.safeParse(input);
    if (!parsed.success) return gone();
    const { id, status } = parsed.data;
    const path = await db.learningPath.findUnique({ where: { id }, select: { titleEn: true, titleTh: true } });
    if (!path) return gone();
    const live = status === "PUBLISHED";
    if (live && !(await db.learningPathStep.count({ where: { pathId: id, course: USABLE_COURSE } }))) return noCourse();

    await db.learningPath.update({ where: { id }, data: { status } });
    await recordActivity({
      viewer,
      action: live ? "Published training journey" : "Unpublished training journey",
      targetType: "LearningPath",
      targetId: id,
      targetLabel: path.titleEn,
    });
    changed();
    const th = path.titleTh ?? path.titleEn;
    return {
      ok: true,
      id,
      message: live
        ? { en: `"${path.titleEn}" is live for learners.`, th: `เผยแพร่ "${th}" ให้พนักงานเห็นแล้ว` }
        : { en: `"${path.titleEn}" is hidden from learners.`, th: `ซ่อน "${th}" จากพนักงานแล้ว` },
    };
  });
}

/** Only one nobody has finished: the record of who finished goes with it. */
export async function deleteJourney(input: { id: string }): Promise<JourneyResult> {
  return guarded(async (viewer) => {
    const id = z.string().min(1).max(64).safeParse(input?.id);
    if (!id.success) return gone();
    const path = await db.learningPath.findUnique({
      where: { id: id.data },
      select: { titleEn: true, titleTh: true, cover: true, _count: { select: { completions: true, certificates: true } } },
    });
    if (!path) return gone();
    if (path._count.completions || path._count.certificates) {
      return fail(
        `People have finished "${path.titleEn}", so it stays on record. Hide it instead.`,
        `มีพนักงานเรียนจบ "${path.titleTh ?? path.titleEn}" แล้ว จึงลบไม่ได้ ให้ซ่อนแทน`,
      );
    }
    await db.learningPath.delete({ where: { id: id.data } });
    await removeBlobs([path.cover]);
    await recordActivity({
      viewer,
      action: "Deleted training journey",
      targetType: "LearningPath",
      targetId: id.data,
      targetLabel: path.titleEn,
    });
    changed();
    return { ok: true, id: id.data, message: { en: `Deleted "${path.titleEn}".`, th: `ลบ "${path.titleTh ?? path.titleEn}" แล้ว` } };
  });
}
