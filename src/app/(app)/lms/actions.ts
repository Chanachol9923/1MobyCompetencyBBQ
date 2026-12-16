"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertEmployee, recordActivity } from "@/server/session";
import { courseProgress } from "@/server/learning";
import { chestRef, getPathView } from "@/server/journeys";
import { settleBadgesQuietly, type AwardedBadge } from "@/server/badges";
import { unmetPrerequisites } from "@/server/course-prerequisites";
import {
  disclose,
  markSpots,
  gradePaper,
  publicPaper,
  type PublicPaper,
  type ReviewItem,
  type TestKind,
} from "@/server/course-test";
import { getPointRules, projectPay } from "@/server/point-rules";
import {
  PASS_MARK,
  POINT_REASON,
  POINT_REF,
} from "@/components/learning/model";

/**
 * Every write the LMS makes.
 *
 * The shape is the same each time: validate with zod, `assertEmployee()` to
 * find out *who is asking* — the browser never supplies an employee id — write,
 * record the activity, then revalidate. Expected failures come back as a code
 * the client renders through `tt()`; only a genuine bug throws.
 *
 * Two things are guarded rather than assumed:
 *   - **points are append-only.** Nothing here reads a balance and writes it
 *     back. An award is a `PointLedger` row, and the guard against awarding it
 *     twice is a lookup on `(refType, refId)`, not a flag on the enrolment.
 *   - **completion is claimed atomically.** `completedAt` is set with a
 *     conditional `updateMany`, so of two tabs finishing the last chapter at
 *     once exactly one wins the award.
 */

export type LmsError =
  | "not_authorised"
  | "invalid"
  | "not_found"
  | "not_complete"
  | "pretest_required"
  | "pretest_taken"
  /** the question bank changed after the paper was handed out */
  | "paper_changed"
  /** a course this one requires is not completed yet */
  | "prerequisites";

export type LmsResult<T> = { ok: true; data: T } | { ok: false; error: LmsError };

const fail = (error: LmsError): LmsResult<never> => ({ ok: false, error });

/** A competency name in both languages, so a toast can be bilingual. */
export type GoalNotice = { nameEn: string; nameTh: string | null };

function revalidateLearning(slug?: string) {
  revalidatePath("/lms");
  if (slug) revalidatePath(`/lms/${slug}`);
  revalidatePath("/idp");
  revalidatePath("/dashboard");
  revalidatePath("/badges");
  revalidatePath("/reward");
  // the notification bell lives in the shell
  revalidatePath("/", "layout");
}

/* ------------------------------------------------------------- certificates */

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function candidateCode(): string {
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `1M-${out.slice(0, 4)}-${out.slice(4)}`;
}

/** A code nobody holds yet. `Certificate.code` is unique and is printed. */
async function freshCertificateCode(): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = candidateCode();
    const clash = await db.certificate.findUnique({
      where: { code },
      select: { id: true },
    });
    if (!clash) return code;
  }
  // astronomically unlikely; fall back to something that cannot collide
  return `1M-${Date.now().toString(36).toUpperCase()}`;
}

/* ------------------------------------------------------------------ points */

/**
 * Appends a ledger row unless this exact award already exists.
 * Returns what was actually awarded, which is 0 on a repeat.
 */
async function awardOnce(input: {
  employeeId: string;
  delta: number;
  reason: string;
  refType: string;
  refId: string;
}): Promise<number> {
  // set to pay nothing: no line on the ledger either
  if (input.delta <= 0) return 0;
  const existing = await db.pointLedger.findFirst({
    where: {
      employeeId: input.employeeId,
      refType: input.refType,
      refId: input.refId,
    },
    select: { id: true },
  });
  if (existing) return 0;
  await db.pointLedger.create({
    data: {
      employeeId: input.employeeId,
      delta: input.delta,
      reason: input.reason,
      refType: input.refType,
      refId: input.refId,
    },
  });
  return input.delta;
}

/* --------------------------------------------------------- chapter progress */

const chapterSchema = z.object({
  slug: z.string().trim().min(1).max(200),
  chapterId: z.string().trim().min(1).max(200),
});

export type ChapterResult = {
  progress: number;
  courseComplete: boolean;
  /** 0 when the chapter was already done, so nothing was awarded again */
  pointsAwarded: number;
  /** badges this call earned, each with points of its own */
  badges: AwardedBadge[];
  /** the viewer's own goals this course finishes */
  goals: GoalNotice[];
};

/**
 * "เมื่อผู้เรียนเรียนจบใน LMS ระบบสามารถอัปเดตสถานะใน IDP อัตโนมัติ".
 *
 * Each chapter earns its points the first time it is finished. Marking the last
 * one closes the enrolment, hands over any badge it completes and tells the learner that the development goal built on this course is now
 * done — which earns that goal's own points, once per goal. The goal's own percentage is *derived* from these chapter rows, so
 * nothing is written onto it — the notification is the only new fact.
 */
export async function completeChapterAction(
  input: z.infer<typeof chapterSchema>,
): Promise<LmsResult<ChapterResult>> {
  const parsed = chapterSchema.safeParse(input);
  if (!parsed.success) return fail("invalid");
  const { slug, chapterId } = parsed.data;

  let viewer;
  try {
    viewer = await assertEmployee();
  } catch {
    return fail("not_authorised");
  }
  const employeeId = viewer.employeeId;

  const course = await db.course.findUnique({
    where: { slug },
    select: {
      id: true,
      titleEn: true,
      titleTh: true,
      status: true,
      chapters: { select: { id: true } },
    },
  });
  if (!course || course.status !== "PUBLISHED") return fail("not_found");
  // the chapter id came from the browser, so it is checked against the course
  if (!course.chapters.some((c) => c.id === chapterId)) return fail("not_found");

  // the courses this one builds on come first (someone already in it carries on)
  if ((await unmetPrerequisites(employeeId, course.id)).length) return fail("prerequisites");

  // the pre-test comes first: chapters open only once a baseline is on record.
  // Someone who was already part-way through before it was required carries on.
  const [pre, started] = await Promise.all([
    db.testResult.findUnique({
      where: { employeeId_courseId_kind: { employeeId, courseId: course.id, kind: "PRE" } },
      select: { id: true },
    }),
    db.chapterProgress.count({ where: { enrollment: { employeeId, courseId: course.id } } }),
  ]);
  if (!pre && started === 0) return fail("pretest_required");

  const enrollment = await db.enrollment.upsert({
    where: { employeeId_courseId: { employeeId, courseId: course.id } },
    update: {},
    create: { employeeId, courseId: course.id },
    select: { id: true, completedAt: true },
  });

  // only a chapter that was not done before pays; someone revisiting one they
  // finished under the old rules is not paid for it again
  const fresh = await db.chapterProgress.createMany({
    data: [{ enrollmentId: enrollment.id, chapterId }],
    skipDuplicates: true,
  });

  const done = await db.chapterProgress.count({
    where: { enrollmentId: enrollment.id },
  });
  const total = course.chapters.length;
  const finished = total > 0 && done >= total;

  let pointsAwarded = fresh.count
    ? await awardOnce({
        employeeId,
        delta: (await getPointRules()).chapter,
        reason: POINT_REASON.chapter,
        refType: POINT_REF.chapter,
        refId: chapterId,
      })
    : 0;
  let badges: AwardedBadge[] = [];
  let goals: GoalNotice[] = [];

  if (finished) {
    // exactly one caller flips this, whatever the concurrency
    const claimed = await db.enrollment.updateMany({
      where: { id: enrollment.id, completedAt: null },
      data: { completedAt: new Date() },
    });

    if (claimed.count === 1) {
      badges = await settleBadgesQuietly(employeeId);

      const linked = await db.idpGoal.findMany({
        where: { employeeId, courseId: course.id },
        select: {
          id: true,
          fromLevel: true,
          toLevel: true,
          competency: { select: { nameEn: true, nameTh: true } },
        },
      });
      goals = linked.map((g) => ({
        nameEn: g.competency.nameEn,
        nameTh: g.competency.nameTh,
      }));

      // each goal this course closes earns its own points, once per goal —
      // keyed on the goal id, so a goal re-linked to another course or a
      // course finished again never pays twice
      for (const g of linked) {
        pointsAwarded += await awardOnce({
          employeeId,
          delta: (await getPointRules()).idpGoal,
          reason: POINT_REASON.idpGoal,
          refType: POINT_REF.idpGoal,
          refId: g.id,
        });
      }

      if (linked.length) {
        await db.notification.createMany({
          data: linked.map((g) => ({
            employeeId,
            kind: "IDP" as const,
            channel: "BOTH" as const,
            titleEn: `Development goal complete — ${g.competency.nameEn}`,
            titleTh: `เป้าหมายพัฒนาเสร็จสิ้น — ${g.competency.nameTh ?? g.competency.nameEn}`,
            bodyEn: `You finished ${course.titleEn}, so ${g.competency.nameEn} (level ${g.fromLevel} → ${g.toLevel}) now shows as complete in your development plan.`,
            bodyTh: `คุณเรียนจบ ${course.titleTh ?? course.titleEn} แล้ว เป้าหมาย ${g.competency.nameTh ?? g.competency.nameEn} (ระดับ ${g.fromLevel} → ${g.toLevel}) จึงแสดงว่าเสร็จสิ้นในแผนพัฒนาของคุณ`,
            href: `/idp?goal=${g.id}`,
          })),
        });
      }

      await recordActivity({
        viewer,
        action: "Completed course",
        targetType: "Course",
        targetId: course.id,
        targetLabel: course.titleEn,
        detail: linked.length
          ? `100% · closes ${linked.length} development goal(s)`
          : "100%",
      });
    }
  } else {
    await recordActivity({
      viewer,
      action: "Completed chapter",
      targetType: "Course",
      targetId: course.id,
      targetLabel: course.titleEn,
      detail: `${done}/${total}`,
    });
  }

  revalidateLearning(slug);
  return {
    ok: true,
    data: {
      progress: courseProgress(done, total, finished ? new Date() : null),
      courseComplete: finished,
      pointsAwarded,
      badges,
      goals,
    },
  };
}

/* -------------------------------------------------------------------- tests */

const paperSchema = z.object({
  slug: z.string().trim().min(1).max(200),
  kind: z.enum(["PRE", "POST"]),
});

const testSchema = paperSchema.extend({
  /** the key of the paper the browser was given, from getTestPaperAction */
  paperKey: z.string().trim().min(1).max(64),
  /** the option picked for each question, in paper order; null = unanswered */
  answers: z.array(z.number().int().min(0).max(9).nullable()).max(50),
});

export type TestOutcome = {
  score: number;
  passed: boolean;
  /** true only when this call is what issued it */
  certificateIssued: boolean;
  certificateCode: string | null;
  pointsAwarded: number;
  badges: AwardedBadge[];
  /**
   * What the learner may see of the key now that the paper is in: nothing for
   * the pre-test, right/wrong only for a failed post-test, the full key and
   * explanations for a passed one (see `disclose`).
   */
  review: ReviewItem[];
};

type TestCourse = { id: string; titleEn: string; titleTh: string | null; chapterCount: number };

/**
 * Who may sit which test, checked both when the paper is handed out and when
 * it is handed in: the pre-test once, before chapter 1; the post-test once
 * every chapter is done.
 */
async function testGate(
  employeeId: string,
  slug: string,
  kind: TestKind,
): Promise<{ ok: true; course: TestCourse } | { ok: false; error: LmsError }> {
  const course = await db.course.findUnique({
    where: { slug },
    select: {
      id: true,
      titleEn: true,
      titleTh: true,
      status: true,
      _count: { select: { chapters: true } },
    },
  });
  if (!course || course.status !== "PUBLISHED") return { ok: false, error: "not_found" };

  // a locked course hands out no paper (someone already in it carries on)
  if ((await unmetPrerequisites(employeeId, course.id)).length) {
    return { ok: false, error: "prerequisites" };
  }

  if (kind === "PRE") {
    const [taken, started] = await Promise.all([
      db.testResult.findUnique({
        where: { employeeId_courseId_kind: { employeeId, courseId: course.id, kind: "PRE" } },
        select: { id: true },
      }),
      db.chapterProgress.count({ where: { enrollment: { employeeId, courseId: course.id } } }),
    ]);
    if (taken || started > 0) return { ok: false, error: "pretest_taken" };
  }

  if (kind === "POST") {
    // the post-test only exists once the course itself is finished
    const enrollment = await db.enrollment.findUnique({
      where: { employeeId_courseId: { employeeId, courseId: course.id } },
      select: { completedAt: true, _count: { select: { chapters: true } } },
    });
    const complete =
      Boolean(enrollment?.completedAt) ||
      (course._count.chapters > 0 &&
        (enrollment?._count.chapters ?? 0) >= course._count.chapters);
    if (!complete) return { ok: false, error: "not_complete" };
  }

  return {
    ok: true,
    course: {
      id: course.id,
      titleEn: course.titleEn,
      titleTh: course.titleTh,
      chapterCount: course._count.chapters,
    },
  };
}

/**
 * Hands out the paper for a pre- or post-test — questions and options only.
 * The paper is derived from the course and the kind, so asking again returns
 * the same one; its `key` is what the answers are handed in against.
 */
export async function getTestPaperAction(
  input: z.infer<typeof paperSchema>,
): Promise<LmsResult<PublicPaper>> {
  const parsed = paperSchema.safeParse(input);
  if (!parsed.success) return fail("invalid");

  let viewer;
  try {
    viewer = await assertEmployee();
  } catch {
    return fail("not_authorised");
  }

  const gate = await testGate(viewer.employeeId, parsed.data.slug, parsed.data.kind);
  if (!gate.ok) return fail(gate.error);

  return { ok: true, data: await publicPaper(gate.course.id, parsed.data.kind) };
}

/**
 * Grades and records a pre- or post-test.
 *
 * The browser sends the options it picked, never a score: the server rebuilds
 * the paper from the course and the kind, checks it is the one that was handed
 * out, and grades it. Only then does any of the answer key go back, and only
 * as much as `disclose` allows for this kind and result.
 *
 * The pre-test is taken once, before chapter 1: it is the baseline, so a retake
 * after studying would only make the improvement look bigger than it is. The
 * post-test may be retaken (`@@unique([employeeId, courseId, kind])` replaces
 * the score), and the certificate is issued at most once per person and course
 * however many times it is passed.
 */
export async function recordTestAction(
  input: z.infer<typeof testSchema>,
): Promise<LmsResult<TestOutcome>> {
  const parsed = testSchema.safeParse(input);
  if (!parsed.success) return fail("invalid");
  const { slug, kind, paperKey, answers } = parsed.data;

  let viewer;
  try {
    viewer = await assertEmployee();
  } catch {
    return fail("not_authorised");
  }
  const employeeId = viewer.employeeId;

  const gate = await testGate(employeeId, slug, kind);
  if (!gate.ok) return fail(gate.error);
  const { course } = gate;

  const graded = await gradePaper(course.id, kind, paperKey, answers);
  if (!graded.ok) return fail(graded.error);
  const { score } = graded;

  await db.testResult.upsert({
    where: {
      employeeId_courseId_kind: { employeeId, courseId: course.id, kind },
    },
    update: { score, takenAt: new Date() },
    create: { employeeId, courseId: course.id, kind, score },
  });

  await recordActivity({
    viewer,
    action: kind === "PRE" ? "Completed pre-test" : "Completed post-test",
    targetType: "Course",
    targetId: course.id,
    targetLabel: course.titleEn,
    detail: `${score}%`,
  });

  const passed = kind === "POST" && score >= PASS_MARK;
  let certificateIssued = false;
  let certificateCode: string | null = null;
  let pointsAwarded = 0;
  let badges: AwardedBadge[] = [];

  if (kind === "PRE") {
    pointsAwarded = await awardOnce({
      employeeId,
      delta: (await getPointRules()).preTest,
      reason: POINT_REASON.preTest,
      refType: POINT_REF.preTest,
      refId: course.id,
    });
  }

  if (passed) {
    const existing = await db.certificate.findFirst({
      where: { employeeId, courseId: course.id },
      select: { code: true },
    });
    if (existing) {
      certificateCode = existing.code;
    } else {
      const code = await freshCertificateCode();
      const created = await db.certificate.create({
        data: {
          employeeId,
          courseId: course.id,
          titleEn: course.titleEn,
          titleTh: course.titleTh,
          score,
          code,
        },
        select: { id: true, code: true },
      });
      certificateIssued = true;
      certificateCode = created.code;

      pointsAwarded = await awardOnce({
        employeeId,
        delta: (await getPointRules()).postTest,
        reason: POINT_REASON.postTest,
        refType: POINT_REF.postTest,
        refId: course.id,
      });
      badges = await settleBadgesQuietly(employeeId);

      await db.notification.create({
        data: {
          employeeId,
          kind: "LMS",
          channel: "BOTH",
          titleEn: `Certificate issued — ${course.titleEn}`,
          titleTh: `ออกใบรับรองแล้ว — ${course.titleTh ?? course.titleEn}`,
          bodyEn: `You passed the post-test with ${score}%. Certificate ${created.code} is on your Achievements page and can be attached to a development goal as evidence.`,
          bodyTh: `คุณผ่านแบบทดสอบหลังเรียนด้วยคะแนน ${score}% ใบรับรองเลขที่ ${created.code} อยู่ในหน้าความสำเร็จ และสามารถแนบเป็นหลักฐานของเป้าหมายพัฒนาได้`,
          href: `/badges?certificate=${created.id}#certificates`,
        },
      });

      await recordActivity({
        viewer,
        action: "Certificate issued",
        targetType: "Certificate",
        targetId: created.code,
        targetLabel: course.titleEn,
        detail: `${score}%`,
      });
    }
  }

  let review = disclose(kind, passed, graded.review);
  // a missing mark must never cost someone the result they just got
  if (kind === "POST" && !passed) {
    review = await markSpots(course.id, review, graded.topics).catch(() => review);
  }

  revalidateLearning(slug);
  return {
    ok: true,
    data: {
      score,
      passed,
      certificateIssued,
      certificateCode,
      pointsAwarded,
      badges,
      review,
    },
  };
}

/* -------------------------------------------------------- training journey */

const projectSchema = z.object({
  slug: z.string().trim().min(1).max(200),
  /** empty for a journey that ends without a project */
  deliverable: z.string().trim().max(4000),
});

export type PathProjectResult = {
  certificateCode: string | null;
  pointsAwarded: number;
  badges: AwardedBadge[];
  /** false when the submission was already on file */
  firstSubmission: boolean;
};

/**
 * Closes a training journey: the final project, or just the certificate when it
 * has none. Every course is checked again here rather than trusted from the
 * client, by the same reading the screen is drawn from.
 */
export async function submitPathProjectAction(
  input: z.infer<typeof projectSchema>,
): Promise<LmsResult<PathProjectResult>> {
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return fail("invalid");
  const { slug, deliverable } = parsed.data;

  let viewer;
  try {
    viewer = await assertEmployee();
  } catch {
    return fail("not_authorised");
  }
  const employeeId = viewer.employeeId;

  const [view, path] = await Promise.all([
    getPathView(employeeId, slug),
    db.learningPath.findUnique({
      where: { slug },
      select: { id: true, titleEn: true, titleTh: true, projectTitleEn: true, projectPoints: true, projectPointsOn: true },
    }),
  ]);
  if (!view || !path) return fail("not_found");
  if (path.projectTitleEn && deliverable.length < 10) return fail("invalid");
  if (view.finalState === "locked") return fail("not_complete");

  const existing = await db.pathCompletion.findUnique({
    where: { pathId_employeeId: { pathId: path.id, employeeId } },
    select: { id: true },
  });

  await db.pathCompletion.upsert({
    where: { pathId_employeeId: { pathId: path.id, employeeId } },
    update: { deliverable: deliverable || null },
    create: { pathId: path.id, employeeId, deliverable: deliverable || null },
  });

  let certificate = await db.certificate.findFirst({
    where: { employeeId, pathId: path.id },
    select: { id: true, code: true },
  });
  if (!certificate) {
    certificate = await db.certificate.create({
      data: {
        employeeId,
        pathId: path.id,
        titleEn: path.titleEn,
        titleTh: path.titleTh,
        score: 100,
        code: await freshCertificateCode(),
      },
      select: { id: true, code: true },
    });
  }

  const pointsAwarded = await awardOnce({
    employeeId,
    delta: projectPay(path),
    reason: POINT_REASON.path,
    refType: POINT_REF.path,
    refId: path.id,
  });
  const badges = await settleBadgesQuietly(employeeId);

  if (!existing) {
    await db.notification.create({
      data: {
        employeeId,
        kind: "LMS",
        channel: "BOTH",
        titleEn: `Learning path complete — ${path.titleEn}`,
        titleTh: `จบเส้นทางการเรียนรู้ — ${path.titleTh ?? path.titleEn}`,
        bodyEn: `${path.projectTitleEn ? "Your final project was submitted and certificate" : "Certificate"} ${certificate.code} has been issued.`,
        bodyTh: `${path.projectTitleEn ? "ระบบได้รับโปรเจกต์สุดท้ายของคุณแล้ว และ" : "ระบบ"}ออกใบรับรองเลขที่ ${certificate.code} ให้เรียบร้อย`,
        href: `/badges?certificate=${certificate.id}#certificates`,
      },
    });
  }

  await recordActivity({
    viewer,
    action: !path.projectTitleEn
      ? "Completed learning path"
      : existing
        ? "Updated learning path project"
        : "Submitted learning path project",
    targetType: "LearningPath",
    targetId: path.id,
    targetLabel: path.titleEn,
    detail: path.projectTitleEn ?? undefined,
  });

  revalidatePath(`/lms/path/${slug}`);
  revalidateLearning();
  return {
    ok: true,
    data: {
      certificateCode: certificate.code,
      pointsAwarded,
      badges,
      firstSubmission: !existing,
    },
  };
}

const chestSchema = z.object({
  slug: z.string().trim().min(1).max(200),
  courseId: z.string().trim().min(1).max(200),
});

/** Opens the chest after a course of a journey; it pays once, for good. */
export async function openChestAction(input: z.infer<typeof chestSchema>): Promise<LmsResult<{ points: number }>> {
  const parsed = chestSchema.safeParse(input);
  if (!parsed.success) return fail("invalid");

  let viewer;
  try {
    viewer = await assertEmployee();
  } catch {
    return fail("not_authorised");
  }
  const path = await getPathView(viewer.employeeId, parsed.data.slug);
  const chest = path?.steps.find((s) => s.courseId === parsed.data.courseId)?.chest;
  if (!path || !chest) return fail("not_found");
  if (chest.state === "locked") return fail("not_complete");

  const points =
    chest.state === "opened"
      ? 0
      : await awardOnce({
          employeeId: viewer.employeeId,
          delta: chest.points,
          reason: POINT_REASON.chest,
          refType: POINT_REF.chest,
          refId: chestRef(path.id, parsed.data.courseId),
        }).catch((err: { code?: string }) => {
          // opened in another tab at the same moment
          if (err?.code === "P2002") return 0;
          throw err;
        });
  if (points) {
    await recordActivity({
      viewer,
      action: "Opened journey chest",
      targetType: "LearningPath",
      targetId: path.id,
      targetLabel: path.titleEn,
      detail: `+${points}`,
    });
  }
  revalidatePath(`/lms/path/${path.slug}`);
  revalidateLearning();
  return { ok: true, data: { points } };
}
