"use server";

/**
 * Content administration: rewards, badges, the organisation chart, the course
 * library, the assessment cycle and the overview.
 *
 * Same contract as `src/server/admin-users.ts`. Every export is an async,
 * permission-guarded entry point; writes validate with zod, re-read every id
 * from the database before trusting it, record an activity row and revalidate.
 * Expected failures come back as typed bilingual values rather than throws, so
 * the screen can say *why* in the language the person is reading.
 *
 * Two things here are not ordinary CRUD:
 *
 *  - **Stock and points are money-like.** Adjusting stock, cancelling a
 *    redemption and granting a badge that carries points all go through a
 *    transaction and re-read the row inside it. The ledger is append-only: a
 *    revoked badge writes a compensating negative entry, it never deletes the
 *    original.
 *  - **`ExpectedLevel` decides who is assessed on what.** Setting a cell to null
 *    removes a competency from every holder of that career role, across the
 *    whole product. The action reports how many people it touched so the screen
 *    can show the consequence rather than a silent "saved".
 */

import { Prisma } from "@prisma/client";
import { readDesign } from "@/lib/badge-design";
import { isUploadedPicture } from "@/lib/reward-picture";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { BLOB_URL, removeBlobs } from "@/server/blob";
import { PERMISSIONS } from "@/lib/permissions";
import { getActiveCycle } from "@/server/competency";
import { awardBadge, hasReached, holdsNow } from "@/server/badges";
import {
  NotAuthorised,
  assertPermission,
  recordActivity,
  type Viewer,
} from "@/server/session";
import type { ActionResult, Bilingual } from "@/components/admin/admin-types";
import type {
  ActivityFeedRow,
  AdminBadgeRow,
  AdminCertificateRow,
  AdminCourseRow,
  AdminEmployeeRow,
  AdminOverviewData,
  AdminRewardRow,
  AssessmentAdminData,
  BadgeAdminData,
  BadgeHolder,
  CycleStatusRow,
  CycleSummary,
  CycleListItem,
  DepartmentProgressRow,
  EmployeeAdminData,
  ExpectedLevelOutcome,
  ExpectedLevelResult,
  JobRoleRow,
  LmsAdminData,
  MatrixCompetency,
  OrgEntity,
  OrgUnitRow,
  OverviewEmployeeRow,
  RedemptionQueueRow,
  RewardAdminData,
} from "@/components/admin/content-types";
import { enqueueTranscript, recheckTranscripts } from "@/server/transcribe";
import { kickTranscription } from "@/server/transcript-kick";
import { enqueueDocumentText } from "@/server/pdf-text";
import { fileType } from "@/components/learning/model";
import { syncCourseAssignments } from "@/server/course-assignment";
import { canSupervise, supervisorProblem } from "@/lib/org-rules";
import { findCurrentCycle } from "@/server/competency";
import { getBadgePay, getBadgePoints, getPointSettings } from "@/server/point-rules";
import {
  MAX_RULE_POINTS,
  POINT_RULE_KEYS,
  POINT_SWITCHES,
  type PointRuleKey,
  type PointRules,
  type PointSwitch,
} from "@/lib/point-rules";
import { chapterKind, MAX_CHAPTER_FILES } from "@/components/learning/model";
import { COMPETENCY_GROUPS, tallyByGroup } from "@/components/profile/gap";
import { cyclePhase, STATUS_OF_PHASE, todayIso } from "@/lib/cycle-phase";
import { pathOf } from "@/lib/course-path";
import {
  assessedSetOf,
  expectedCell,
  functionalSetOf,
  loadAssessmentRules,
  type AssessmentRules,
} from "@/server/assessed-competencies";

/* ------------------------------------------------------------------ plumbing */

const CONTENT_PATHS = [
  "/admin",
  "/admin/reward",
  "/admin/employee",
  "/admin/employee/accounts",
  "/admin/lms",
  "/admin/assessment",
  "/reward",
  "/badges",
];

function revalidateContent(...extra: string[]) {
  for (const p of [...CONTENT_PATHS, ...extra]) revalidatePath(p);
}

const msg = (en: string, th: string): Bilingual => ({ en, th });
const fail = (en: string, th: string): { ok: false; error: Bilingual } => ({
  ok: false,
  error: msg(en, th),
});
const done = (en: string, th: string, id?: string): ActionResult => ({
  ok: true,
  message: msg(en, th),
  ...(id ? { id } : {}),
});

/**
 * Guard + run. A permission failure comes back as a value so the screen can say
 * so in place; anything unexpected still throws to the error boundary.
 */
async function guarded<T extends ActionResult = ActionResult>(
  permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS],
  run: (viewer: Viewer) => Promise<T | Extract<ActionResult, { ok: false }>>,
): Promise<T | Extract<ActionResult, { ok: false }>> {
  try {
    const viewer = await assertPermission(permission);
    return await run(viewer);
  } catch (err) {
    if (err instanceof NotAuthorised) {
      return fail(err.message, "คุณไม่มีสิทธิ์ดำเนินการนี้");
    }
    throw err;
  }
}

const idSchema = z.string().min(1).max(64);
const shortText = z.string().trim().min(1).max(160);
const optionalText = z.string().trim().max(160).optional().default("");
const longText = z.string().trim().max(4000).optional().default("");

/** A url-safe, unique-ish key derived from a name — `Reward.key` and friends. */
function slugify(value: string, fallback: string) {
  const base = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base || fallback;
}

/** Appends a counter until the key is free, so a rename never collides. */
async function uniqueKey(
  base: string,
  exists: (key: string) => Promise<boolean>,
): Promise<string> {
  if (!(await exists(base))) return base;
  for (let i = 2; i < 200; i++) {
    const candidate = `${base}-${i}`;
    if (!(await exists(candidate))) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/* ==========================================================================
   /admin/reward — catalogue, stock and the redemption queue
   ========================================================================== */

export async function getRewardAdminData(): Promise<RewardAdminData> {
  await assertPermission(PERMISSIONS.MANAGE_REWARDS);

  const [rewards, byRewardStatus, queue, spentAgg, rules, badges] = await Promise.all([
    db.reward.findMany({
      orderBy: [{ active: "desc" }, { points: "asc" }],
      select: {
        id: true,
        key: true,
        nameEn: true,
        nameTh: true,
        points: true,
        stock: true,
        tone: true,
        image: true,
        active: true,
      },
    }),
    // one grouped query instead of a count per reward
    db.redemption.groupBy({ by: ["rewardId", "status"], _count: { _all: true } }),
    db.redemption.findMany({
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 200,
      select: {
        id: true,
        points: true,
        status: true,
        createdAt: true,
        rewardId: true,
        employeeId: true,
        employee: { select: { name: true, employeeCode: true } },
        reward: { select: { nameEn: true, nameTh: true } },
      },
    }),
    db.redemption.aggregate({
      where: { status: { not: "CANCELLED" } },
      _sum: { points: true },
    }),
    getPointSettings(),
    getBadgePoints(),
  ]);

  const redeemed = new Map<string, number>();
  const preparing = new Map<string, number>();
  for (const g of byRewardStatus) {
    const n = g._count._all;
    if (g.status !== "CANCELLED") {
      redeemed.set(g.rewardId, (redeemed.get(g.rewardId) ?? 0) + n);
    }
    if (g.status === "PREPARING") preparing.set(g.rewardId, n);
  }

  const rows: AdminRewardRow[] = rewards.map((r) => ({
    ...r,
    redeemedCount: redeemed.get(r.id) ?? 0,
    preparingCount: preparing.get(r.id) ?? 0,
  }));

  const queueRows: RedemptionQueueRow[] = queue.map((r) => ({
    id: r.id,
    employeeId: r.employeeId,
    employeeName: r.employee.name,
    employeeCode: r.employee.employeeCode,
    rewardId: r.rewardId,
    rewardNameEn: r.reward.nameEn,
    rewardNameTh: r.reward.nameTh,
    points: r.points,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
  }));

  return {
    earning: {
      rules: rules.amounts,
      on: rules.on,
      badges,
    },
    rewards: rows,
    queue: queueRows,
    counts: {
      total: rows.length,
      active: rows.filter((r) => r.active).length,
      inStock: rows.filter((r) => r.active && r.stock > 0).length,
      redeemed: [...redeemed.values()].reduce((a, b) => a + b, 0),
      preparing: [...preparing.values()].reduce((a, b) => a + b, 0),
      pointsSpent: spentAgg._sum.points ?? 0,
    },
  };
}

const rulePoints = z.number().int().min(0).max(MAX_RULE_POINTS);
const pointRulesSchema = z.object({
  rules: z.object(
    Object.fromEntries(POINT_RULE_KEYS.map((k) => [k, rulePoints])) as Record<PointRuleKey, typeof rulePoints>,
  ),
  on: z.object(
    Object.fromEntries(POINT_SWITCHES.map((k) => [k, z.boolean()])) as Record<PointSwitch, z.ZodBoolean>,
  ),
});

/** One change for the activity log: "chapter 10 → 12, off". */
const told = (name: string, from: number, to: number, wasOn: boolean, isOn: boolean) =>
  [from === to ? name : `${name} ${from} → ${to}`, wasOn === isOn ? null : isOn ? "on" : "off"]
    .filter(Boolean)
    .join(" ");

/**
 * Sets what things pay and which of them pay at all. It counts from the next award on: the ledger is
 * append-only, so what people already earned keeps the amount it was paid at.
 */
export async function savePointRules(input: z.input<typeof pointRulesSchema>): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = pointRulesSchema.safeParse(input);
    if (!parsed.success) {
      return fail(
        `Every amount must be a whole number from 0 to ${MAX_RULE_POINTS}.`,
        `คะแนนทุกช่องต้องเป็นจำนวนเต็ม 0 ถึง ${MAX_RULE_POINTS}`,
      );
    }
    const { rules, on } = parsed.data;
    const before = await getPointSettings();
    const amountOf = (from: PointRules, key: PointSwitch) => (from as Partial<Record<PointSwitch, number>>)[key] ?? 0;
    const changedRules = POINT_SWITCHES.filter(
      (k) => amountOf(rules, k) !== amountOf(before.amounts, k) || on[k] !== before.on[k],
    );
    if (!changedRules.length) {
      return fail("Nothing to change.", "ไม่มีการเปลี่ยนแปลง");
    }

    await db.$transaction([
      ...changedRules.map((key) =>
        db.pointRule.upsert({
          where: { key },
          create: { key, points: amountOf(rules, key), active: on[key] },
          update: { points: amountOf(rules, key), active: on[key] },
        }),
      ),
    ]);
    await recordActivity({
      viewer,
      action: "Changed how points are earned",
      targetType: "PointRule",
      targetLabel: "How to earn points",
      detail: [
        ...changedRules.map((k) =>
          told(k, amountOf(before.amounts, k), amountOf(rules, k), before.on[k], on[k]),
        ),
      ].join(", "),
    });
    // the amounts stand on many pages: the course, documents, badges, rewards
    revalidatePath("/", "layout");
    return done(
      "Saved. Employees see it right away, and it counts from the next award.",
      "บันทึกแล้ว พนักงานเห็นตามนี้ทันที และมีผลกับการได้คะแนนครั้งต่อไป",
    );
  });
}

const rewardFields = z.object({
  nameEn: shortText,
  nameTh: optionalText,
  points: z.coerce.number().int().min(0).max(1_000_000),
  stock: z.coerce.number().int().min(0).max(100_000),
  tone: z.string().trim().max(120).optional().default(""),
  // a kind of our own photo ("voucher"), or a picture uploaded to our Blob storage
  image: z
    .string()
    .trim()
    .max(400)
    .refine((v) => /^[a-z-]{0,40}$/.test(v) || isUploadedPicture(v))
    .optional()
    .default(""),
});

const createRewardSchema = rewardFields;
const updateRewardSchema = rewardFields.extend({ rewardId: idSchema });

const BAD_REWARD = fail(
  "Give the reward a name, a point price and a stock figure.",
  "กรุณากรอกชื่อของรางวัล คะแนนที่ใช้แลก และจำนวนคงเหลือ",
);

export async function createReward(
  input: z.input<typeof createRewardSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = createRewardSchema.safeParse(input);
    if (!parsed.success) return BAD_REWARD;
    const d = parsed.data;

    const key = await uniqueKey(slugify(d.nameEn, "reward"), async (k) =>
      Boolean(await db.reward.findUnique({ where: { key: k }, select: { id: true } })),
    );

    const reward = await db.reward.create({
      data: {
        key,
        nameEn: d.nameEn,
        nameTh: d.nameTh || null,
        points: d.points,
        stock: d.stock,
        tone: d.tone || null,
        image: d.image || null,
        active: true,
      },
      select: { id: true, nameEn: true, nameTh: true },
    });

    await recordActivity({
      viewer,
      action: "Created reward",
      targetType: "reward",
      targetId: reward.id,
      targetLabel: reward.nameEn,
      detail: `${d.points} points, stock ${d.stock}`,
    });
    revalidateContent();
    return done(
      `"${d.nameEn}" added to the rewards — ${d.points} points, ${d.stock} in stock.`,
      `เพิ่ม "${d.nameTh || d.nameEn}" เข้ารายการแล้ว — ${d.points} คะแนน คงเหลือ ${d.stock} ชิ้น`,
      reward.id,
    );
  });
}

export async function updateReward(
  input: z.input<typeof updateRewardSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = updateRewardSchema.safeParse(input);
    if (!parsed.success) return BAD_REWARD;
    const { rewardId, ...d } = parsed.data;

    const reward = await db.reward.findUnique({
      where: { id: rewardId },
      select: { id: true, nameEn: true, points: true, stock: true },
    });
    if (!reward) {
      return fail("That reward no longer exists.", "ไม่พบของรางวัลนี้แล้ว");
    }

    await db.reward.update({
      where: { id: reward.id },
      data: {
        nameEn: d.nameEn,
        nameTh: d.nameTh || null,
        points: d.points,
        stock: d.stock,
        tone: d.tone || null,
        image: d.image || null,
      },
    });

    await recordActivity({
      viewer,
      action: "Edited reward",
      targetType: "reward",
      targetId: reward.id,
      targetLabel: d.nameEn,
      detail: `${reward.points} → ${d.points} points, stock ${reward.stock} → ${d.stock}`,
    });
    revalidateContent();
    return done(
      `"${d.nameEn}" updated — ${d.points} points, ${d.stock} in stock.`,
      `อัปเดต "${d.nameTh || d.nameEn}" แล้ว — ${d.points} คะแนน คงเหลือ ${d.stock} ชิ้น`,
    );
  });
}

const stockSchema = z.object({
  rewardId: idSchema,
  delta: z.coerce.number().int().min(-1000).max(1000),
});

/**
 * Nudge the stock up or down. The decrement is a conditional `updateMany` so it
 * can never push the column below zero, even if two administrators click at the
 * same instant — the same shape the employee-facing redemption uses.
 */
export async function adjustRewardStock(
  input: z.input<typeof stockSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = stockSchema.safeParse(input);
    if (!parsed.success || parsed.data.delta === 0) {
      return fail("Nothing to change.", "ไม่มีการเปลี่ยนแปลง");
    }
    const { rewardId, delta } = parsed.data;

    const reward = await db.reward.findUnique({
      where: { id: rewardId },
      select: { id: true, nameEn: true, nameTh: true },
    });
    if (!reward) {
      return fail("That reward no longer exists.", "ไม่พบของรางวัลนี้แล้ว");
    }

    const changed = await db.reward.updateMany({
      where:
        delta < 0
          ? { id: reward.id, stock: { gte: -delta } }
          : { id: reward.id },
      data: { stock: { increment: delta } },
    });
    if (changed.count !== 1) {
      return fail(
        `"${reward.nameEn}" has nothing left to take out of stock.`,
        `"${reward.nameTh ?? reward.nameEn}" ไม่มีของเหลือให้ลดแล้ว`,
      );
    }

    const after = await db.reward.findUnique({
      where: { id: reward.id },
      select: { stock: true },
    });

    await recordActivity({
      viewer,
      action: "Adjusted reward stock",
      targetType: "reward",
      targetId: reward.id,
      targetLabel: reward.nameEn,
      detail: `${delta > 0 ? "+" : ""}${delta} → ${after?.stock ?? "?"}`,
    });
    revalidateContent();
    return done(
      `"${reward.nameEn}" stock is now ${after?.stock ?? 0}.`,
      `คงเหลือของ "${reward.nameTh ?? reward.nameEn}" เป็น ${after?.stock ?? 0} ชิ้น`,
    );
  });
}

const activeSchema = z.object({ rewardId: idSchema, active: z.boolean() });

export async function setRewardActive(
  input: z.input<typeof activeSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = activeSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown reward.", "ไม่พบของรางวัลที่ระบุ");
    const { rewardId, active } = parsed.data;

    const reward = await db.reward.findUnique({
      where: { id: rewardId },
      select: { id: true, nameEn: true, nameTh: true },
    });
    if (!reward) {
      return fail("That reward no longer exists.", "ไม่พบของรางวัลนี้แล้ว");
    }

    await db.reward.update({ where: { id: reward.id }, data: { active } });
    await recordActivity({
      viewer,
      action: active ? "Listed reward" : "Delisted reward",
      targetType: "reward",
      targetId: reward.id,
      targetLabel: reward.nameEn,
    });
    revalidateContent();
    return active
      ? done(
          `"${reward.nameEn}" is back in the catalogue.`,
          `นำ "${reward.nameTh ?? reward.nameEn}" กลับเข้ารายการแล้ว`,
        )
      : done(
          `"${reward.nameEn}" is hidden from the catalogue. Past redemptions are untouched.`,
          `ซ่อน "${reward.nameTh ?? reward.nameEn}" จากรายการแล้ว ประวัติการแลกที่ผ่านมายังคงอยู่`,
        );
  });
}

const deleteRewardSchema = z.object({ rewardId: idSchema });

/**
 * Deleting is only allowed while nothing points at the row. A reward somebody
 * has redeemed is part of their history, so the answer there is to delist it.
 */
export async function deleteReward(
  input: z.input<typeof deleteRewardSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = deleteRewardSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown reward.", "ไม่พบของรางวัลที่ระบุ");

    const reward = await db.reward.findUnique({
      where: { id: parsed.data.rewardId },
      select: {
        id: true,
        nameEn: true,
        nameTh: true,
        _count: { select: { redemptions: true } },
      },
    });
    if (!reward) {
      return fail("That reward no longer exists.", "ไม่พบของรางวัลนี้แล้ว");
    }
    if (reward._count.redemptions > 0) {
      return fail(
        `${reward._count.redemptions} redemption(s) refer to "${reward.nameEn}". Delist it instead — deleting it would erase people's history.`,
        `มีประวัติการแลก ${reward._count.redemptions} รายการที่อ้างถึง "${reward.nameTh ?? reward.nameEn}" กรุณาใช้การซ่อนจากรายการแทน เพราะการลบจะทำให้ประวัติของพนักงานหายไป`,
      );
    }

    await db.reward.delete({ where: { id: reward.id } });
    await recordActivity({
      viewer,
      action: "Deleted reward",
      targetType: "reward",
      targetId: reward.id,
      targetLabel: reward.nameEn,
    });
    revalidateContent();
    return done(
      `"${reward.nameEn}" deleted.`,
      `ลบ "${reward.nameTh ?? reward.nameEn}" แล้ว`,
    );
  });
}

const redemptionStatusSchema = z.object({
  redemptionId: idSchema,
  status: z.enum(["DELIVERED", "CANCELLED", "PREPARING"]),
});

/**
 * Move a redemption along.
 *
 * "Delivered" is a status change. "Cancelled" is a refund: the points go back on
 * the ledger as a fresh positive entry and the item goes back into stock, both
 * inside one transaction, and only from PREPARING — you cannot un-hand-over
 * something that has already been handed over.
 */
export async function setRedemptionStatus(
  input: z.input<typeof redemptionStatusSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = redemptionStatusSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown request.", "ไม่พบคำขอที่ระบุ");
    const { redemptionId, status } = parsed.data;

    const redemption = await db.redemption.findUnique({
      where: { id: redemptionId },
      select: {
        id: true,
        status: true,
        points: true,
        employeeId: true,
        rewardId: true,
        employee: { select: { name: true } },
        reward: { select: { nameEn: true, nameTh: true } },
      },
    });
    if (!redemption) {
      return fail("That request no longer exists.", "ไม่พบคำขอนี้แล้ว");
    }
    // the only way back: a delivery ticked by mistake. Nothing else was touched
    // when it was ticked, so nothing else has to be put right.
    if (status === "PREPARING") {
      if (redemption.status !== "DELIVERED") {
        return fail("Only a delivered request can go back to the queue.", "ย้อนกลับเข้าคิวได้เฉพาะรายการที่ส่งมอบแล้ว");
      }
      await db.redemption.update({ where: { id: redemption.id }, data: { status: "PREPARING" } });
      await recordActivity({
        viewer,
        action: "Took back a delivery mark",
        targetType: "redemption",
        targetId: redemption.id,
        targetLabel: redemption.reward.nameEn,
        detail: redemption.employee.name,
      });
      revalidateContent();
      return done(
        `"${redemption.reward.nameEn}" for ${redemption.employee.name} is waiting again.`,
        `"${redemption.reward.nameTh ?? redemption.reward.nameEn}" ของ ${redemption.employee.name} กลับไปรอส่งมอบ`,
      );
    }
    if (redemption.status !== "PREPARING") {
      return fail(
        `That request is already ${redemption.status.toLowerCase()}.`,
        "คำขอนี้ถูกดำเนินการไปแล้ว",
      );
    }

    if (status === "DELIVERED") {
      // only from PREPARING, in the one statement, so a cancel at the same moment cannot also go through
      const moved = await db.redemption.updateMany({
        where: { id: redemption.id, status: "PREPARING" },
        data: { status: "DELIVERED" },
      });
      if (moved.count !== 1) return fail("That request was changed a moment ago.", "คำขอนี้เพิ่งถูกเปลี่ยนสถานะไป");
      await recordActivity({
        viewer,
        action: "Marked redemption delivered",
        targetType: "redemption",
        targetId: redemption.id,
        targetLabel: redemption.reward.nameEn,
        detail: `${redemption.employee.name}, ${redemption.points} points`,
      });
      revalidateContent();
      return done(
        `"${redemption.reward.nameEn}" marked delivered to ${redemption.employee.name}.`,
        `บันทึกว่าส่งมอบ "${redemption.reward.nameTh ?? redemption.reward.nameEn}" ให้ ${redemption.employee.name} แล้ว`,
      );
    }

    // claimed from PREPARING inside the transaction: two cancels at once (a
    // double press, two administrators) refund once, never twice
    const refunded = await db.$transaction(async (tx) => {
      const claimed = await tx.redemption.updateMany({
        where: { id: redemption.id, status: "PREPARING" },
        data: { status: "CANCELLED" },
      });
      if (claimed.count !== 1) return false;
      await tx.reward.update({
        where: { id: redemption.rewardId },
        data: { stock: { increment: 1 } },
      });
      // the ledger is append-only: the refund is a new row, never an edit
      await tx.pointLedger.create({
        data: {
          employeeId: redemption.employeeId,
          delta: redemption.points,
          reason: `Refund — ${redemption.reward.nameEn}`,
          refType: "redemption",
          refId: redemption.id,
        },
      });
      return true;
    });
    if (!refunded) return fail("That request was changed a moment ago.", "คำขอนี้เพิ่งถูกเปลี่ยนสถานะไป");

    await recordActivity({
      viewer,
      action: "Cancelled redemption",
      targetType: "redemption",
      targetId: redemption.id,
      targetLabel: redemption.reward.nameEn,
      detail: `${redemption.employee.name} refunded ${redemption.points} points`,
    });
    revalidateContent();
    return done(
      `Cancelled — ${redemption.employee.name} got ${redemption.points} points back and the item returned to stock.`,
      `ยกเลิกแล้ว — คืน ${redemption.points} คะแนนให้ ${redemption.employee.name} และนำของกลับเข้าสต๊อก`,
    );
  });
}

/* ==========================================================================
   /admin/reward — badges and who holds them, certificates
   ========================================================================== */

/** Every certificate issued, newest first. */
export async function getCertificateAdminData(): Promise<AdminCertificateRow[]> {
  await assertPermission(PERMISSIONS.MANAGE_REWARDS);
  const rows = await db.certificate.findMany({
    orderBy: { issuedAt: "desc" },
    select: {
      id: true,
      code: true,
      titleEn: true,
      titleTh: true,
      courseId: true,
      pathId: true,
      score: true,
      issuedAt: true,
      employee: { select: { name: true, employeeCode: true, department: { select: { name: true } } } },
    },
  });
  return rows.map((c) => ({
    id: c.id,
    code: c.code,
    titleEn: c.titleEn,
    titleTh: c.titleTh,
    kind: c.courseId ? "COURSE" : c.pathId ? "PATH" : "OTHER",
    score: c.score,
    issuedAt: c.issuedAt.toISOString(),
    holderName: c.employee.name,
    employeeCode: c.employee.employeeCode,
    departmentName: c.employee.department?.name ?? null,
  }));
}

export async function getBadgeAdminData(): Promise<BadgeAdminData> {
  await assertPermission(PERMISSIONS.MANAGE_REWARDS);

  const [cycle, badges, held, employees] = await Promise.all([
    getActiveCycle(),
    db.badge.findMany({
      orderBy: [{ active: "desc" }, { nameEn: "asc" }],
      select: {
        id: true,
        key: true,
        nameEn: true,
        nameTh: true,
        requirementEn: true,
        requirementTh: true,
        points: true,
        tone: true,
        icon: true,
        design: true,
        source: true,
        target: true,
        active: true,
        perCycle: true,
      },
    }),
    // every holder of every badge in one query, grouped in memory afterwards
    db.employeeBadge.findMany({
      orderBy: { earnedAt: "desc" },
      select: {
        badgeId: true,
        earnedAt: true,
        cycleKey: true,
        employee: { select: { id: true, name: true, employeeCode: true } },
      },
    }),
    db.employee.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        employeeCode: true,
        department: { select: { name: true } },
      },
    }),
  ]);

  const holdersByBadge = new Map<string, BadgeHolder[]>();
  for (const h of held) {
    const list = holdersByBadge.get(h.badgeId) ?? [];
    list.push({
      employeeId: h.employee.id,
      name: h.employee.name,
      employeeCode: h.employee.employeeCode,
      earnedAt: h.earnedAt.toISOString(),
      cycleKey: h.cycleKey,
    });
    holdersByBadge.set(h.badgeId, list);
  }

  const rows: AdminBadgeRow[] = badges.map((b) => {
    const holders = holdersByBadge.get(b.id) ?? [];
    return { ...b, holders, holderCount: new Set(holders.map((h) => h.employeeId)).size };
  });

  return {
    cycleKey: cycle?.key ?? null,
    badges: rows,
    employees: employees.map((e) => ({
      id: e.id,
      name: e.name,
      employeeCode: e.employeeCode,
      departmentName: e.department?.name ?? null,
    })),
    counts: {
      total: rows.length,
      active: rows.filter((b) => b.active).length,
      awarded: held.length,
    },
  };
}

const BADGE_SOURCES = ["manual", "courses", "certificates", "assessments", "paths", "streak"] as const;

const badgeFields = z.object({
  nameEn: shortText,
  nameTh: optionalText,
  requirementEn: z.string().trim().max(200).optional().default(""),
  requirementTh: z.string().trim().max(200).optional().default(""),
  points: z.coerce.number().int().min(0).max(100_000),
  tone: z.string().trim().max(120).optional().default(""),
  /** a name in BADGE_ICONS; empty keeps the badge's own picture */
  icon: z.string().trim().max(40).regex(/^[a-z-]*$/).optional().default(""),
  // a put-together badge; anything that is not one is dropped (plain medal)
  design: z.unknown().optional().transform((v) => readDesign(v)),
  source: z.enum(BADGE_SOURCES),
  /** ignored for a manual badge — there is no counter to compare it against */
  target: z.coerce.number().int().min(1).max(3000).optional(),
  /** true: earned again every assessment cycle; false: once, for good */
  perCycle: z.boolean(),
});

const createBadgeSchema = badgeFields;
const updateBadgeSchema = badgeFields.extend({ badgeId: idSchema });

const BAD_BADGE = fail(
  "Give the badge a name and say what earns it.",
  "กรุณากรอกชื่อเหรียญตราและเงื่อนไขการได้รับ",
);

/** A counter-driven badge needs a target; a manual one must not carry one. */
function targetFor(source: string, target: number | undefined) {
  return source === "manual" ? null : (target ?? 1);
}

export async function createBadge(
  input: z.input<typeof createBadgeSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = createBadgeSchema.safeParse(input);
    if (!parsed.success) return BAD_BADGE;
    const d = parsed.data;

    const key = await uniqueKey(slugify(d.nameEn, "badge"), async (k) =>
      Boolean(await db.badge.findUnique({ where: { key: k }, select: { id: true } })),
    );

    const badge = await db.badge.create({
      data: {
        key,
        nameEn: d.nameEn,
        nameTh: d.nameTh || null,
        requirementEn: d.requirementEn || null,
        requirementTh: d.requirementTh || null,
        points: d.points,
        tone: d.tone || null,
        icon: d.icon || null,
        design: d.design ?? Prisma.DbNull,
        source: d.source,
        target: targetFor(d.source, d.target),
        perCycle: d.perCycle,
        active: true,
      },
      select: { id: true, nameEn: true },
    });

    await recordActivity({
      viewer,
      action: "Created badge",
      targetType: "badge",
      targetId: badge.id,
      targetLabel: badge.nameEn,
      detail: `source: ${d.source}${d.source === "manual" ? "" : ` × ${targetFor(d.source, d.target)}`}, ${d.perCycle ? "every cycle" : "permanent"}`,
    });
    revalidateContent();
    return done(
      d.source === "manual"
        ? `"${d.nameEn}" created. Grant it to people from the holders list.`
        : `"${d.nameEn}" created — it unlocks itself at ${targetFor(d.source, d.target)} ${d.source}.`,
      d.source === "manual"
        ? `สร้างเหรียญตรา "${d.nameTh || d.nameEn}" แล้ว มอบให้พนักงานได้จากรายชื่อผู้ถือครอง`
        : `สร้างเหรียญตรา "${d.nameTh || d.nameEn}" แล้ว จะปลดล็อกอัตโนมัติเมื่อถึง ${targetFor(d.source, d.target)} รายการ`,
      badge.id,
    );
  });
}

export async function updateBadge(
  input: z.input<typeof updateBadgeSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = updateBadgeSchema.safeParse(input);
    if (!parsed.success) return BAD_BADGE;
    const { badgeId, ...d } = parsed.data;

    const badge = await db.badge.findUnique({
      where: { id: badgeId },
      select: { id: true, nameEn: true, source: true, target: true },
    });
    if (!badge) return fail("That badge no longer exists.", "ไม่พบเหรียญตรานี้แล้ว");

    await db.badge.update({
      where: { id: badge.id },
      data: {
        nameEn: d.nameEn,
        nameTh: d.nameTh || null,
        requirementEn: d.requirementEn || null,
        requirementTh: d.requirementTh || null,
        points: d.points,
        tone: d.tone || null,
        icon: d.icon || null,
        design: d.design ?? Prisma.DbNull,
        source: d.source,
        target: targetFor(d.source, d.target),
        perCycle: d.perCycle,
      },
    });

    await recordActivity({
      viewer,
      action: "Edited badge",
      targetType: "badge",
      targetId: badge.id,
      targetLabel: d.nameEn,
      detail: `${badge.source}/${badge.target ?? "—"} → ${d.source}/${targetFor(d.source, d.target) ?? "—"}, ${d.perCycle ? "every cycle" : "permanent"}`,
    });
    revalidateContent();
    return done(
      `"${d.nameEn}" updated.`,
      `อัปเดตเหรียญตรา "${d.nameTh || d.nameEn}" แล้ว`,
    );
  });
}

const badgeActiveSchema = z.object({ badgeId: idSchema, active: z.boolean() });

export async function setBadgeActive(
  input: z.input<typeof badgeActiveSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = badgeActiveSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown badge.", "ไม่พบเหรียญตราที่ระบุ");
    const { badgeId, active } = parsed.data;

    const badge = await db.badge.findUnique({
      where: { id: badgeId },
      select: { id: true, nameEn: true, nameTh: true },
    });
    if (!badge) return fail("That badge no longer exists.", "ไม่พบเหรียญตรานี้แล้ว");

    await db.badge.update({ where: { id: badge.id }, data: { active } });
    await recordActivity({
      viewer,
      action: active ? "Activated badge" : "Deactivated badge",
      targetType: "badge",
      targetId: badge.id,
      targetLabel: badge.nameEn,
    });
    revalidateContent();
    return done(
      active
        ? `"${badge.nameEn}" is showing in the collection again.`
        : `"${badge.nameEn}" is hidden. People who already hold it keep it.`,
      active
        ? `แสดง "${badge.nameTh ?? badge.nameEn}" ในคลังเหรียญตราอีกครั้ง`
        : `ซ่อน "${badge.nameTh ?? badge.nameEn}" แล้ว ผู้ที่ได้รับไปแล้วยังคงถือครองอยู่`,
    );
  });
}

const deleteBadgeSchema = z.object({ badgeId: idSchema });

export async function deleteBadge(
  input: z.input<typeof deleteBadgeSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = deleteBadgeSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown badge.", "ไม่พบเหรียญตราที่ระบุ");

    const badge = await db.badge.findUnique({
      where: { id: parsed.data.badgeId },
      select: {
        id: true,
        nameEn: true,
        nameTh: true,
        _count: { select: { holders: true } },
      },
    });
    if (!badge) return fail("That badge no longer exists.", "ไม่พบเหรียญตรานี้แล้ว");
    if (badge._count.holders > 0) {
      return fail(
        `${badge._count.holders} people hold "${badge.nameEn}". Deactivate it instead so they keep what they earned.`,
        `มีพนักงาน ${badge._count.holders} คนถือครอง "${badge.nameTh ?? badge.nameEn}" กรุณาปิดใช้งานแทนการลบ เพื่อให้พวกเขายังคงเหรียญที่ได้รับไว้`,
      );
    }

    await db.badge.delete({ where: { id: badge.id } });
    await recordActivity({
      viewer,
      action: "Deleted badge",
      targetType: "badge",
      targetId: badge.id,
      targetLabel: badge.nameEn,
    });
    revalidateContent();
    return done(
      `"${badge.nameEn}" deleted.`,
      `ลบเหรียญตรา "${badge.nameTh ?? badge.nameEn}" แล้ว`,
    );
  });
}

const grantSchema = z.object({ badgeId: idSchema, employeeId: idSchema });

/**
 * Award a badge by hand, with its points and a notification (`awardBadge`). One
 * that recurs is given for the current cycle and can be given again in the next.
 */
export async function grantBadge(
  input: z.input<typeof grantSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = grantSchema.safeParse(input);
    if (!parsed.success) {
      return fail("Pick a badge and a person.", "กรุณาเลือกเหรียญตราและพนักงาน");
    }
    const { badgeId, employeeId } = parsed.data;

    const [found, employee, rows, cycle, pay] = await Promise.all([
      db.badge.findUnique({
        where: { id: badgeId },
        select: { id: true, key: true, nameEn: true, nameTh: true, tone: true, points: true, source: true, perCycle: true },
      }),
      db.employee.findUnique({
        where: { id: employeeId },
        select: { id: true, name: true },
      }),
      db.employeeBadge.findMany({
        where: { employeeId, badgeId },
        select: { cycleKey: true, earnedAt: true },
      }),
      getActiveCycle(),
      getBadgePay(),
    ]);
    // what it pays today: nothing while badge points are switched off
    const badge = found && { ...found, points: pay(found) };
    if (!badge) return fail("That badge no longer exists.", "ไม่พบเหรียญตรานี้แล้ว");
    if (!employee) return fail("That employee no longer exists.", "ไม่พบพนักงานคนนี้แล้ว");
    if (badge.perCycle && !cycle) {
      return fail(
        "This badge is given per assessment cycle, and no cycle has started yet.",
        "เหรียญนี้มอบเป็นรายรอบการประเมิน แต่ยังไม่มีรอบใดเริ่ม",
      );
    }

    const given = holdsNow(badge, rows, cycle)
      ? null
      : await awardBadge(employee.id, badge, badge.perCycle ? cycle!.key : "");
    if (!given) {
      return fail(
        badge.perCycle
          ? `${employee.name} already has "${badge.nameEn}" this cycle.`
          : `${employee.name} already holds "${badge.nameEn}".`,
        badge.perCycle
          ? `${employee.name} ได้รับ "${badge.nameTh ?? badge.nameEn}" ของรอบนี้แล้ว`
          : `${employee.name} ถือครอง "${badge.nameTh ?? badge.nameEn}" อยู่แล้ว`,
      );
    }

    await recordActivity({
      viewer,
      action: "Granted badge",
      targetType: "badge",
      targetId: badge.id,
      targetLabel: badge.nameEn,
      detail: `${employee.name}${badge.points > 0 ? ` (+${badge.points} points)` : ""}`,
    });
    revalidateContent();
    return done(
      badge.points > 0
        ? `${employee.name} earned "${badge.nameEn}" and ${badge.points} points.`
        : `${employee.name} earned "${badge.nameEn}".`,
      badge.points > 0
        ? `${employee.name} ได้รับ "${badge.nameTh ?? badge.nameEn}" และ ${badge.points} คะแนนแล้ว`
        : `${employee.name} ได้รับ "${badge.nameTh ?? badge.nameEn}" แล้ว`,
    );
  });
}

export async function revokeBadge(
  input: z.input<typeof grantSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_REWARDS, async (viewer) => {
    const parsed = grantSchema.safeParse(input);
    if (!parsed.success) {
      return fail("Pick a badge and a person.", "กรุณาเลือกเหรียญตราและพนักงาน");
    }
    const { badgeId, employeeId } = parsed.data;

    const [badge, employee, rows, cycle, paid] = await Promise.all([
      db.badge.findUnique({
        where: { id: badgeId },
        select: { id: true, nameEn: true, nameTh: true, source: true, target: true, perCycle: true },
      }),
      db.employee.findUnique({
        where: { id: employeeId },
        select: { id: true, name: true },
      }),
      db.employeeBadge.findMany({
        where: { employeeId, badgeId },
        orderBy: { earnedAt: "desc" },
        select: { cycleKey: true, earnedAt: true },
      }),
      getActiveCycle(),
      // what this badge has paid them so far, withdrawals included
      db.pointLedger.findMany({
        where: { employeeId, refType: "badge", refId: badgeId },
        orderBy: { createdAt: "desc" },
        select: { delta: true },
      }),
    ]);
    if (!badge) return fail("That badge no longer exists.", "ไม่พบเหรียญตรานี้แล้ว");
    if (!employee) return fail("That employee no longer exists.", "ไม่พบพนักงานคนนี้แล้ว");
    const held = holdsNow(badge, rows, cycle) ?? rows[0];
    if (!held) {
      return fail(
        `${employee.name} does not hold "${badge.nameEn}".`,
        `${employee.name} ไม่ได้ถือครอง "${badge.nameTh ?? badge.nameEn}"`,
      );
    }
    if (await hasReached(employee.id, badge)) {
      return fail(
        `${employee.name} has met what "${badge.nameEn}" asks for, so it would come straight back. Change its condition or turn it off instead.`,
        `${employee.name} ทำครบเงื่อนไขของ "${badge.nameTh ?? badge.nameEn}" แล้ว เหรียญจะกลับมาเองทันที กรุณาแก้เงื่อนไขหรือปิดใช้งานเหรียญแทน`,
      );
    }

    // take back what was paid, not today's amount, and never more than is left
    const net = paid.reduce((n, p) => n + p.delta, 0);
    const points = Math.max(0, Math.min(net, paid.find((p) => p.delta > 0)?.delta ?? 0));
    const lastOne = rows.length === 1;
    await db.$transaction(async (tx) => {
      await tx.employeeBadge.delete({
        where: {
          employeeId_badgeId_cycleKey: {
            employeeId: employee.id,
            badgeId: badge.id,
            cycleKey: held.cycleKey,
          },
        },
      });
      // a badge they no longer hold cannot stay pinned beside their name
      if (lastOne) {
        await tx.badgePin.deleteMany({ where: { employeeId: employee.id, badgeId: badge.id } });
      }
      if (points > 0) {
        // a compensating entry, because the ledger is never rewritten
        await tx.pointLedger.create({
          data: {
            employeeId: employee.id,
            delta: -points,
            reason: `Badge withdrawn — ${badge.nameEn}`,
            refType: "badge",
            refId: badge.id,
          },
        });
      }
    });

    await recordActivity({
      viewer,
      action: "Revoked badge",
      targetType: "badge",
      targetId: badge.id,
      targetLabel: badge.nameEn,
      detail: `${employee.name}${points > 0 ? ` (-${points} points)` : ""}`,
    });
    revalidateContent();
    return done(
      points > 0
        ? `"${badge.nameEn}" withdrawn from ${employee.name}, and ${points} points with it.`
        : `"${badge.nameEn}" withdrawn from ${employee.name}.`,
      points > 0
        ? `ถอน "${badge.nameTh ?? badge.nameEn}" จาก ${employee.name} พร้อมหัก ${points} คะแนนแล้ว`
        : `ถอน "${badge.nameTh ?? badge.nameEn}" จาก ${employee.name} แล้ว`,
    );
  });
}

/* ==========================================================================
   workforce arithmetic — shared by the overview and the cycle screen
   ========================================================================== */

/**
 * Everything those screens need about the workforce, in a fixed number of
 * queries.
 *
 * The naive version asks "how is this person doing?" once per
 * employee, which is twenty-two round trips on a twenty-two person company and
 * a thousand on a thousand-person one. Instead: one query for the people, one
 * for the whole expected-level matrix, one for the cycle's assessments and one
 * for the points — and the arithmetic happens here.
 */
async function loadWorkforce(cycleId: string | null, rulesIn?: AssessmentRules) {
  const [employees, rules, assessments, points] = await Promise.all([
    db.employee.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        employeeCode: true,
        name: true,
        email: true,
        grade: true,
        businessUnit: true,
        remark: true,
        jobRoleId: true,
        positionId: true,
        managerId: true,
        jobRole: { select: { name: true, level: true } },
        department: { select: { id: true, name: true } },
        division: { select: { name: true } },
        position: { select: { name: true } },
      },
    }),
    rulesIn ?? loadAssessmentRules(),
    cycleId
      ? db.assessment.findMany({
          where: { cycleId },
          select: {
            subjectId: true,
            mode: true,
            submittedAt: true,
            scores: { select: { competencyId: true, score: true } },
          },
        })
      : Promise.resolve([]),
    db.pointLedger.groupBy({ by: ["employeeId"], _sum: { delta: true } }),
  ]);

  type Scores = { self: Map<string, number>; manager: Map<string, number> };
  const scoresBySubject = new Map<string, Scores>();
  const selfSubmitted = new Set<string>();
  const supervisorSubmitted = new Set<string>();
  for (const a of assessments) {
    const entry = scoresBySubject.get(a.subjectId) ?? {
      self: new Map<string, number>(),
      manager: new Map<string, number>(),
    };
    const target = a.mode === "SELF" ? entry.self : entry.manager;
    for (const s of a.scores) target.set(s.competencyId, s.score);
    scoresBySubject.set(a.subjectId, entry);
    if (a.submittedAt) {
      (a.mode === "SELF" ? selfSubmitted : supervisorSubmitted).add(a.subjectId);
    }
  }

  const pointsById = new Map(points.map((p) => [p.employeeId, p._sum.delta ?? 0]));
  const nameById = new Map(employees.map((e) => [e.id, e.name]));

  const rows = employees.map((e) => {
    // what this person is assessed on: career role, and position for functional
    const assessed = assessedSetOf(rules, e);
    const scores = scoresBySubject.get(e.id);
    // the admin's staff table shows the supervisor's scores only: a self score
    // is the employee's own view and is not shown here
    const results = rules.competencies
      .filter((c) => assessed.has(c.id))
      .map((c) => ({
        group: c.group,
        expected: assessed.get(c.id)!,
        score: scores?.manager.get(c.id) ?? null,
      }));
    const scoredCount = results.filter((r) => r.score !== null).length;

    return {
      id: e.id,
      employeeCode: e.employeeCode,
      name: e.name,
      email: e.email,
      jobRoleId: e.jobRoleId,
      jobRoleName: e.jobRole.name,
      level: e.jobRole.level,
      positionName: e.position?.name ?? null,
      departmentName: e.department?.name ?? null,
      divisionName: e.division?.name ?? null,
      businessUnit: e.businessUnit,
      grade: e.grade,
      remark: e.remark,
      managerId: e.managerId,
      managerName: e.managerId ? (nameById.get(e.managerId) ?? null) : null,
      groups: tallyByGroup(results),
      phase: assessed.size ? Math.round((scoredCount / assessed.size) * 100) : 0,
      assessedCount: assessed.size,
      points: pointsById.get(e.id) ?? 0,
      selfSubmitted: selfSubmitted.has(e.id),
      supervisorSubmitted: supervisorSubmitted.has(e.id),
    };
  });

  // the submission totals count only people assessed on something: a C Suite
  // member has nothing to submit and must not hold the cycle below complete
  const assessable = rows.filter((r) => r.assessedCount > 0);
  return {
    rows,
    assessableCount: assessable.length,
    selfSubmittedCount: assessable.filter((r) => r.selfSubmitted).length,
    supervisorSubmittedCount: assessable.filter((r) => r.supervisorSubmitted).length,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toCycleSummary(cycle: {
  id: string;
  key: string;
  nameEn: string;
  nameTh: string;
  startsAt: Date;
  endsAt: Date;
  status: "DRAFT" | "OPEN" | "REVIEW" | "CLOSED";
}): CycleSummary {
  return {
    id: cycle.id,
    key: cycle.key,
    nameEn: cycle.nameEn,
    nameTh: cycle.nameTh,
    startsAt: cycle.startsAt.toISOString().slice(0, 10),
    endsAt: cycle.endsAt.toISOString().slice(0, 10),
    // the dates decide where a cycle stands, not the last stored status
    status: STATUS_OF_PHASE[cyclePhase(cycle)],
    daysRemaining: Math.max(
      0,
      Math.ceil((cycle.endsAt.getTime() - Date.now()) / DAY_MS),
    ),
  };
}

/** The cycle running today, or the last one that started. */
const currentCycleRow = findCurrentCycle;

/* ==========================================================================
   /admin — the overview
   ========================================================================== */

export async function getAdminOverviewData(): Promise<AdminOverviewData> {
  await assertPermission(PERMISSIONS.MANAGE_USERS);

  const cycle = await currentCycleRow();
  const [workforce, certificates, activity] = await Promise.all([
    loadWorkforce(cycle?.id ?? null),
    db.certificate.count(),
    db.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      select: {
        id: true,
        actorLabel: true,
        action: true,
        targetLabel: true,
        createdAt: true,
      },
    }),
  ]);

  // the department rollup is folded from the rows we already have, not requeried
  const byDepartment = new Map<string, OverviewEmployeeRow[]>();
  for (const row of workforce.rows) {
    const key = row.departmentName ?? "—";
    byDepartment.set(key, [...(byDepartment.get(key) ?? []), row]);
  }

  const departments: DepartmentProgressRow[] = [...byDepartment.entries()]
    .map(([name, members]) => {
      // progress is over the people assessed on something; headcount stays the
      // real staff count. A department of only unassessed roles reads complete.
      const assessable = members.filter((m) => m.assessedCount > 0);
      const progress = assessable.length
        ? Math.round(assessable.reduce((a, m) => a + m.phase, 0) / assessable.length)
        : 100;
      return {
        id: name,
        name,
        headcount: members.length,
        assessable: assessable.length,
        assessed: assessable.filter((m) => m.phase >= 100).length,
        progress,
        status:
          progress >= 100
            ? ("complete" as const)
            : progress >= 60
              ? ("on-track" as const)
              : ("follow-up" as const),
      };
    })
    .sort((a, b) => b.headcount - a.headcount);

  const feed: ActivityFeedRow[] = activity.map((a) => ({
    id: a.id,
    actorLabel: a.actorLabel,
    action: a.action,
    targetLabel: a.targetLabel,
    createdAt: a.createdAt.toISOString(),
  }));

  return {
    cycle: cycle ? toCycleSummary(cycle) : null,
    counts: {
      headcount: workforce.rows.length,
      assessable: workforce.assessableCount,
      selfSubmitted: workforce.selfSubmittedCount,
      supervisorSubmitted: workforce.supervisorSubmittedCount,
      certificates,
    },
    departments,
    employees: workforce.rows,
    activity: feed,
  };
}

function csvCell(value: string | number | null | undefined) {
  const s = String(value ?? "");
  return /["\n\r,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * The organisation-wide skills export.
 *
 * Built on the server from the same derivation the table shows, behind its own
 * permission: reading the dashboard and being allowed to walk out with the whole
 * staff list are two different things, and `export_employee_list` decides the
 * second one.
 */
export async function exportOrgSkillsCsv(): Promise<
  { ok: true; csv: string; rows: number } | { ok: false; error: Bilingual }
> {
  let viewer: Viewer;
  try {
    viewer = await assertPermission(PERMISSIONS.EXPORT_EMPLOYEE_LIST);
  } catch (err) {
    if (err instanceof NotAuthorised) {
      return fail(err.message, "คุณไม่มีสิทธิ์ส่งออกรายชื่อพนักงาน");
    }
    throw err;
  }

  const cycle = await currentCycleRow();
  const { rows } = await loadWorkforce(cycle?.id ?? null);

  const header = [
    "employee_id",
    "name",
    "email",
    "career_role",
    "level",
    "position",
    "grade",
    "business_unit",
    "department",
    "division",
    "report_to",
    ...COMPETENCY_GROUPS.flatMap((g) => [
      `${g.toLowerCase()}_on_target`,
      `${g.toLowerCase()}_scored`,
    ]),
    "assessment_phase_pct",
    "competencies_assessed",
    "points",
    "self_submitted",
    "supervisor_submitted",
  ];
  const body = rows.map((r) =>
    [
      r.employeeCode,
      r.name,
      r.email,
      r.jobRoleName,
      r.level,
      r.positionName,
      r.grade,
      r.businessUnit,
      r.departmentName,
      r.divisionName,
      r.managerName,
      // two plain counts: "3/4" in one cell would open as a date in Excel
      ...COMPETENCY_GROUPS.flatMap((g) => {
        const own = r.groups.find((x) => x.group === g);
        return [own?.met ?? "", own?.scored ?? ""];
      }),
      r.phase,
      r.assessedCount,
      r.points,
      r.selfSubmitted ? "yes" : "no",
      r.supervisorSubmitted ? "yes" : "no",
    ]
      .map(csvCell)
      .join(","),
  );

  await recordActivity({
    viewer,
    action: "Exported org skills report",
    targetType: "report",
    targetLabel: cycle?.nameEn ?? "No cycle",
    detail: `${rows.length} employees`,
  });

  return { ok: true, csv: [header.join(","), ...body].join("\r\n"), rows: rows.length };
}

const remindSchema = z.object({ employeeId: idSchema });

/**
 * Nudge one person about the open cycle.
 *
 * `manage_cycle` is the permission whose own description covers "cycle dates,
 * reminders and completion tracking", so it is the one that gates this — not the
 * broader announcements permission, which is about publishing to the company.
 */
export async function remindEmployee(
  input: z.input<typeof remindSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_CYCLE, async (viewer) => {
    const parsed = remindSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown employee.", "ไม่พบพนักงานที่ระบุ");

    const employee = await db.employee.findUnique({
      where: { id: parsed.data.employeeId },
      select: { id: true, name: true, active: true },
    });
    if (!employee) return fail("That employee no longer exists.", "ไม่พบพนักงานคนนี้แล้ว");
    if (!employee.active) {
      return fail(
        `${employee.name} is deactivated and will not see a reminder.`,
        `${employee.name} ถูกปิดใช้งานอยู่ จะไม่ได้รับการแจ้งเตือน`,
      );
    }

    const cycle = await currentCycleRow();
    const due = cycle ? cycle.endsAt.toISOString().slice(0, 10) : null;
    await db.notification.create({
      data: {
        employeeId: employee.id,
        kind: "ASSESSMENT",
        channel: "IN_APP",
        titleEn: "Assessment reminder",
        titleTh: "แจ้งเตือนการประเมิน",
        bodyEn: cycle
          ? `Your self assessment for ${cycle.nameEn} closes on ${due}.`
          : "Your self assessment is still open — please finish it.",
        bodyTh: cycle
          ? `การประเมินตนเองรอบ ${cycle.nameTh} จะปิดวันที่ ${due}`
          : "การประเมินตนเองของคุณยังไม่เสร็จ กรุณาดำเนินการให้เรียบร้อย",
        href: "/assessment#self",
      },
    });

    await recordActivity({
      viewer,
      action: "Sent assessment reminder",
      targetType: "employee",
      targetId: employee.id,
      targetLabel: employee.name,
      detail: cycle?.nameEn ?? "No open cycle",
    });
    revalidateContent("/admin/announcement");
    return done(
      `Reminder sent to ${employee.name}.`,
      `ส่งการแจ้งเตือนถึง ${employee.name} แล้ว`,
    );
  });
}

/**
 * Nudge the supervisor of one person whose review is still outstanding.
 *
 * The notification goes to the *manager* and links straight to that person's
 * supervisor review — the subject cannot do anything about it themselves.
 */
export async function remindSupervisor(
  input: z.input<typeof remindSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_CYCLE, async (viewer) => {
    const parsed = remindSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown employee.", "ไม่พบพนักงานที่ระบุ");

    const employee = await db.employee.findUnique({
      where: { id: parsed.data.employeeId },
      select: {
        id: true,
        name: true,
        manager: { select: { id: true, name: true, active: true } },
      },
    });
    if (!employee) return fail("That employee no longer exists.", "ไม่พบพนักงานคนนี้แล้ว");
    const manager = employee.manager;
    if (!manager) {
      return fail(
        `${employee.name} has no supervisor to remind.`,
        `${employee.name} ไม่มีหัวหน้าที่จะแจ้งเตือน`,
      );
    }
    if (!manager.active) {
      return fail(
        `${manager.name} is deactivated and will not see a reminder.`,
        `${manager.name} ถูกปิดใช้งานอยู่ จะไม่ได้รับการแจ้งเตือน`,
      );
    }

    const cycle = await currentCycleRow();
    const due = cycle ? cycle.endsAt.toISOString().slice(0, 10) : null;
    await db.notification.create({
      data: {
        employeeId: manager.id,
        kind: "ASSESSMENT",
        channel: "IN_APP",
        titleEn: "Supervisor review reminder",
        titleTh: "แจ้งเตือนการประเมินลูกน้อง",
        bodyEn: cycle
          ? `Please review ${employee.name} for ${cycle.nameEn} before ${due}.`
          : `Please finish your review of ${employee.name}.`,
        bodyTh: cycle
          ? `กรุณาประเมิน ${employee.name} รอบ ${cycle.nameTh} ให้เสร็จก่อนวันที่ ${due}`
          : `กรุณาประเมิน ${employee.name} ให้เรียบร้อย`,
        href: `/assessment/supervisor/${employee.id}`,
      },
    });

    await recordActivity({
      viewer,
      action: "Sent supervisor review reminder",
      targetType: "employee",
      targetId: manager.id,
      targetLabel: manager.name,
      detail: `${employee.name} · ${cycle?.nameEn ?? "No open cycle"}`,
    });
    revalidateContent("/admin/announcement");
    return done(
      `Reminder sent to ${manager.name}.`,
      `ส่งการแจ้งเตือนถึง ${manager.name} แล้ว`,
    );
  });
}

const remindAllSchema = z.object({ mode: z.enum(["SELF", "SUPERVISOR"]) });

/**
 * The same nudge to everyone still outstanding — one insert, not one per row.
 *
 * SELF reminds each person who has not submitted their own assessment.
 * SUPERVISOR reminds each *manager* once, listing the people still waiting on
 * their review; people with no (active) manager have nobody to remind.
 */
export async function remindEveryonePending(
  input: z.input<typeof remindAllSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_CYCLE, async (viewer) => {
    const parsed = remindAllSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown reminder.", "ไม่พบรูปแบบการแจ้งเตือน");

    const cycle = await currentCycleRow();
    if (!cycle) {
      return fail(
        "There is no assessment cycle to remind anyone about.",
        "ยังไม่มีรอบการประเมินที่จะแจ้งเตือน",
      );
    }

    const { rows } = await loadWorkforce(cycle.id);
    // a career role assessed on nothing (C Suite) never owes an assessment
    const pending = rows.filter(
      (r) =>
        r.assessedCount > 0 &&
        (parsed.data.mode === "SELF" ? !r.selfSubmitted : !r.supervisorSubmitted),
    );
    if (pending.length === 0) {
      return done(
        "Everybody has submitted — nobody to remind.",
        "ทุกคนส่งเรียบร้อยแล้ว ไม่มีใครต้องแจ้งเตือน",
      );
    }

    const due = cycle.endsAt.toISOString().slice(0, 10);

    if (parsed.data.mode === "SUPERVISOR") {
      // loadWorkforce holds active people only, so a deactivated manager is
      // simply absent here and gets nothing
      const activeIds = new Set(rows.map((r) => r.id));
      const byManager = new Map<string, string[]>();
      for (const p of pending) {
        if (!p.managerId || !activeIds.has(p.managerId)) continue;
        byManager.set(p.managerId, [...(byManager.get(p.managerId) ?? []), p.name]);
      }
      if (byManager.size === 0) {
        return fail(
          "Nobody pending has an active supervisor to remind.",
          "ผู้ที่ยังไม่ได้รับการประเมินไม่มีหัวหน้าที่ใช้งานอยู่ให้แจ้งเตือน",
        );
      }

      await db.notification.createMany({
        data: [...byManager].map(([managerId, names]) => ({
          employeeId: managerId,
          kind: "ASSESSMENT" as const,
          channel: "IN_APP" as const,
          titleEn: "Supervisor review reminder",
          titleTh: "แจ้งเตือนการประเมินลูกน้อง",
          bodyEn: `${names.length} ${names.length === 1 ? "person is" : "people are"} still waiting for your ${cycle.nameEn} review (${names.join(", ")}). It closes on ${due}.`,
          bodyTh: `ยังมีลูกน้อง ${names.length} คนที่รอการประเมินรอบ ${cycle.nameTh} จากคุณ (${names.join(", ")}) จะปิดวันที่ ${due}`,
          href: "/assessment#reviews",
        })),
      });

      const reviews = [...byManager.values()].reduce((a, n) => a + n.length, 0);
      await recordActivity({
        viewer,
        action: "Sent bulk supervisor review reminder",
        targetType: "cycle",
        targetId: cycle.id,
        targetLabel: cycle.nameEn,
        detail: `${byManager.size} supervisors, ${reviews} reviews`,
      });
      revalidateContent("/admin/announcement");
      return done(
        `Reminder sent to ${byManager.size} ${byManager.size === 1 ? "supervisor" : "supervisors"} (${reviews} pending ${reviews === 1 ? "review" : "reviews"}).`,
        `ส่งการแจ้งเตือนถึงหัวหน้า ${byManager.size} คนแล้ว (รอประเมิน ${reviews} คน)`,
      );
    }

    await db.notification.createMany({
      data: pending.map((p) => ({
        employeeId: p.id,
        kind: "ASSESSMENT" as const,
        channel: "IN_APP" as const,
        titleEn: "Assessment reminder",
        titleTh: "แจ้งเตือนการประเมิน",
        bodyEn: `${cycle.nameEn} is still open for you. It closes on ${due}.`,
        bodyTh: `รอบ ${cycle.nameTh} ของคุณยังไม่เสร็จ จะปิดวันที่ ${due}`,
        href: "/assessment#self",
      })),
    });

    await recordActivity({
      viewer,
      action: "Sent bulk assessment reminder",
      targetType: "cycle",
      targetId: cycle.id,
      targetLabel: cycle.nameEn,
      detail: `${pending.length} people, ${parsed.data.mode.toLowerCase()}`,
    });
    revalidateContent("/admin/announcement");
    return done(
      `Reminder sent to ${pending.length} ${pending.length === 1 ? "person" : "people"}.`,
      `ส่งการแจ้งเตือนถึงพนักงาน ${pending.length} คนแล้ว`,
    );
  });
}

/* ==========================================================================
   /admin/employee — the staff data set and the organisation chart
   ========================================================================== */

export async function getEmployeeAdminData(): Promise<EmployeeAdminData> {
  await assertPermission(PERMISSIONS.MANAGE_USERS);

  const [employees, departments, divisions, positions, jobRoles, expectedCounts] =
    await Promise.all([
      db.employee.findMany({
        orderBy: [{ active: "desc" }, { name: "asc" }],
        select: {
          id: true,
          employeeCode: true,
          name: true,
          email: true,
          grade: true,
          businessUnit: true,
          remark: true,
          active: true,
          userId: true,
          managerId: true,
          jobRoleId: true,
          jobRole: { select: { name: true, level: true } },
          department: { select: { id: true, name: true } },
          division: { select: { id: true, name: true } },
          divisions: { orderBy: { createdAt: "asc" }, select: { division: { select: { id: true, name: true } } } },
          position: { select: { id: true, name: true } },
          _count: { select: { reports: true } },
        },
      }),
      db.department.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          _count: { select: { employees: true, divisions: true } },
        },
      }),
      db.division.findMany({
        orderBy: [{ department: { name: "asc" } }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          departmentId: true,
          department: { select: { name: true } },
          _count: { select: { employees: true } },
        },
      }),
      db.position.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          departmentId: true,
          jobRoleId: true,
          department: { select: { name: true } },
          _count: { select: { employees: true } },
        },
      }),
      db.jobRole.findMany({
        orderBy: [{ sortOrder: "asc" }, { levelRank: "asc" }],
        select: {
          id: true,
          key: true,
          name: true,
          level: true,
          levelRank: true,
          gradeFrom: true,
          gradeTo: true,
          _count: { select: { employees: true } },
        },
      }),
      // one grouped query for the whole matrix rather than one per career role
      db.expectedLevel.groupBy({
        by: ["jobRoleId"],
        where: { level: { not: null } },
        _count: { _all: true },
      }),
    ]);

  const nameById = new Map(employees.map((e) => [e.id, e.name]));
  const assessedByRole = new Map(
    expectedCounts.map((g) => [g.jobRoleId, g._count._all]),
  );

  const rows: AdminEmployeeRow[] = employees.map((e) => ({
    id: e.id,
    employeeCode: e.employeeCode,
    name: e.name,
    email: e.email,
    grade: e.grade,
    businessUnit: e.businessUnit,
    remark: e.remark,
    active: e.active,
    jobRoleId: e.jobRoleId,
    jobRoleName: e.jobRole.name,
    level: e.jobRole.level,
    departmentId: e.department?.id ?? null,
    departmentName: e.department?.name ?? null,
    divisionId: e.division?.id ?? null,
    divisionName: e.division?.name ?? null,
    // the primary division first, then the rest in the order they were added
    divisions: [
      ...(e.division ? [e.division] : []),
      ...e.divisions.map((x) => x.division).filter((x) => x.id !== e.division?.id),
    ],
    positionId: e.position?.id ?? null,
    positionName: e.position?.name ?? null,
    managerId: e.managerId,
    managerName: e.managerId ? (nameById.get(e.managerId) ?? null) : null,
    hasLogin: Boolean(e.userId),
    reportCount: e._count.reports,
  }));

  const jobRoleRows: JobRoleRow[] = jobRoles.map((r) => ({
    id: r.id,
    key: r.key,
    name: r.name,
    level: r.level,
    levelRank: r.levelRank,
    gradeFrom: r.gradeFrom,
    gradeTo: r.gradeTo,
    employeeCount: r._count.employees,
    assessedCount: assessedByRole.get(r.id) ?? 0,
  }));

  return {
    employees: rows,
    departments: departments.map(
      (d): OrgUnitRow => ({
        id: d.id,
        name: d.name,
        parentId: null,
        parentName: null,
        employeeCount: d._count.employees,
        childCount: d._count.divisions,
      }),
    ),
    divisions: divisions.map(
      (d): OrgUnitRow => ({
        id: d.id,
        name: d.name,
        parentId: d.departmentId,
        parentName: d.department.name,
        employeeCount: d._count.employees,
        childCount: 0,
      }),
    ),
    positions: positions.map(
      (p): OrgUnitRow => ({
        id: p.id,
        name: p.name,
        parentId: p.departmentId,
        parentName: p.department?.name ?? null,
        employeeCount: p._count.employees,
        childCount: 0,
        jobRoleId: p.jobRoleId,
      }),
    ),
    jobRoles: jobRoleRows,
    counts: {
      active: rows.filter((r) => r.active).length,
      inactive: rows.filter((r) => !r.active).length,
      withLogin: rows.filter((r) => r.hasLogin).length,
    },
  };
}

const employeeFields = z.object({
  // Employee_ID in the HR data set: 3 to 4 digits only (brief §4; also a CHECK in the database)
  employeeCode: z.string().trim().regex(/^[0-9]{3,4}$/, "bad-code"),
  name: shortText,
  email: z.string().trim().email().max(160),
  businessUnit: z.string().trim().max(120).optional().default(""),
  remark: longText,
  jobRoleId: idSchema,
  departmentId: z.string().max(64).optional().default(""),
  /** one or more divisions of the department; the first is the primary one */
  divisionIds: z.array(z.string().max(64)).max(200).optional().default([]),
  positionId: z.string().max(64).optional().default(""),
  managerId: z.string().max(64).optional().default(""),
});

const createEmployeeSchema = employeeFields;
const updateEmployeeSchema = employeeFields.extend({ employeeId: idSchema });

const BAD_EMPLOYEE = fail(
  "An employee needs a name, an employee ID, a valid email and a career role.",
  "ต้องระบุชื่อ รหัสพนักงาน อีเมลที่ถูกต้อง และบทบาทสายอาชีพ",
);
const BAD_CODE = fail(
  "The employee ID must be 3 to 4 digits.",
  "รหัสพนักงานต้องเป็นตัวเลข 3–4 หลักเท่านั้น",
);

function badEmployee(error: z.ZodError) {
  return error.issues.some((i) => i.message === "bad-code") ? BAD_CODE : BAD_EMPLOYEE;
}

/**
 * The org-chart checks a create or an edit both have to pass: the career role
 * has to exist, a division has to sit under the department it was filed against,
 * and a reporting line must not close a loop — "A reports to B reports to A"
 * would send `getTeamSummaries` round forever.
 */
async function validateEmployeeShape(
  d: z.infer<typeof employeeFields>,
  employeeId: string | null,
): Promise<{ ok: false; error: Bilingual } | { ok: true }> {
  const divisionIds = [...new Set(d.divisionIds.filter(Boolean))];
  const [jobRole, divisions, departmentDivisions, position, manager, reports] = await Promise.all([
    db.jobRole.findUnique({
      where: { id: d.jobRoleId },
      select: { id: true, key: true, levelRank: true, name: true },
    }),
    divisionIds.length
      ? db.division.findMany({ where: { id: { in: divisionIds } }, select: { departmentId: true, name: true } })
      : Promise.resolve([]),
    d.departmentId ? db.division.count({ where: { departmentId: d.departmentId } }) : Promise.resolve(0),
    d.positionId
      ? db.position.findUnique({
          where: { id: d.positionId },
          select: { departmentId: true, name: true, jobRoleId: true, jobRole: { select: { name: true } } },
        })
      : Promise.resolve(null),
    d.managerId
      ? db.employee.findUnique({
          where: { id: d.managerId },
          select: { name: true, jobRole: { select: { key: true, levelRank: true } } },
        })
      : Promise.resolve(null),
    // the people this person already supervises must stay valid under a new role
    employeeId
      ? db.employee.findMany({
          where: { managerId: employeeId, active: true },
          select: { name: true, jobRole: { select: { key: true, levelRank: true } } },
        })
      : Promise.resolve([]),
  ]);
  // the form walks department → divisions → position → supervisor; each step depends on the one above
  if (!d.departmentId) return fail("Pick a department.", "กรุณาเลือกฝ่าย");
  if (!departmentDivisions) {
    return fail(
      "This department has no divisions yet. Add one in the Divisions tab first.",
      "ฝ่ายนี้ยังไม่มีแผนก กรุณาเพิ่มแผนกที่แท็บแผนกก่อน",
    );
  }
  if (!divisionIds.length) return fail("Pick at least one division.", "กรุณาเลือกแผนกอย่างน้อย 1 แผนก");
  if (divisions.length !== divisionIds.length) {
    return fail("One of the divisions no longer exists.", "มีแผนกที่เลือกไว้ถูกลบไปแล้ว");
  }
  if (!d.positionId || !position) return fail("Pick a position.", "กรุณาเลือกตำแหน่ง");
  if (!jobRole) {
    return fail("Pick a career role that exists.", "กรุณาเลือกบทบาทสายอาชีพที่มีอยู่จริง");
  }
  const stray = divisions.find((v) => v.departmentId !== d.departmentId);
  if (stray) {
    return fail(
      `"${stray.name}" is not a division of the department you picked.`,
      `"${stray.name}" ไม่ได้อยู่ภายใต้ฝ่ายที่คุณเลือก`,
    );
  }
  if (position && d.departmentId && position.departmentId && position.departmentId !== d.departmentId) {
    return fail(
      `"${position.name}" is a position of another department.`,
      `ตำแหน่ง "${position.name}" เป็นของฝ่ายอื่น`,
    );
  }
  if (position?.jobRoleId && position.jobRoleId !== jobRole.id) {
    return fail(
      `"${position.name}" is a ${position.jobRole?.name ?? "different"} position, not a ${jobRole.name} one.`,
      `ตำแหน่ง "${position.name}" เป็นบทบาท ${position.jobRole?.name ?? "อื่น"} ไม่ใช่ ${jobRole.name}`,
    );
  }
  if (d.managerId && !manager) {
    return fail("Pick a supervisor who exists.", "กรุณาเลือกหัวหน้าที่มีอยู่จริง");
  }
  if (manager?.jobRole) {
    const problem = supervisorProblem({ ...manager.jobRole, name: manager.name }, jobRole);
    if (problem) return { ok: false, error: problem };
  }
  for (const r of reports) {
    if (r.jobRole && !canSupervise(jobRole, r.jobRole)) {
      return fail(
        `${r.name} reports to this person and would then be on the same or a higher level. Move ${r.name} to another supervisor first.`,
        `${r.name} รายงานต่อคนนี้อยู่ และจะกลายเป็นระดับเท่ากันหรือสูงกว่า กรุณาย้าย ${r.name} ไปหัวหน้าคนอื่นก่อน`,
      );
    }
  }

  if (d.managerId) {
    if (employeeId && d.managerId === employeeId) {
      return fail(
        "Somebody cannot report to themselves.",
        "พนักงานไม่สามารถเป็นผู้บังคับบัญชาของตนเองได้",
      );
    }
    if (employeeId) {
      // walk up the chain; if we come back to this person, the line is a loop
      let cursor: string | null = d.managerId;
      for (let hops = 0; cursor && hops < 50; hops++) {
        if (cursor === employeeId) {
          return fail(
            "That reporting line loops back on itself.",
            "สายการบังคับบัญชานี้วนกลับมาที่ตัวพนักงานเอง",
          );
        }
        const next: { managerId: string | null } | null = await db.employee.findUnique({
          where: { id: cursor },
          select: { managerId: true },
        });
        cursor = next?.managerId ?? null;
      }
    }
  }
  return { ok: true };
}

/** the person's divisions become exactly the ones picked */
function setDivisions(employeeId: string, divisionIds: string[]) {
  const ids = [...new Set(divisionIds.filter(Boolean))];
  return [
    db.employeeDivision.deleteMany({ where: { employeeId, divisionId: { notIn: ids } } }),
    db.employeeDivision.createMany({
      data: ids.map((divisionId) => ({ employeeId, divisionId })),
      skipDuplicates: true,
    }),
  ];
}

function employeeData(d: z.infer<typeof employeeFields>) {
  // the split the login-id rule works from: first word, then the rest
  const [firstName, ...rest] = d.name.split(/\s+/);
  return {
    employeeCode: d.employeeCode,
    name: d.name,
    firstName: firstName || null,
    lastName: rest.join(" ") || null,
    email: d.email.toLowerCase(),
    businessUnit: d.businessUnit || null,
    remark: d.remark || null,
    jobRoleId: d.jobRoleId,
    departmentId: d.departmentId || null,
    divisionId: d.divisionIds[0] || null,
    positionId: d.positionId || null,
    managerId: d.managerId || null,
  };
}

export async function createEmployee(
  input: z.input<typeof createEmployeeSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_USERS, async (viewer) => {
    const parsed = createEmployeeSchema.safeParse(input);
    if (!parsed.success) return badEmployee(parsed.error);
    const d = parsed.data;

    const shape = await validateEmployeeShape(d, null);
    if (!shape.ok) return shape;

    const clash = await db.employee.findFirst({
      where: {
        OR: [{ employeeCode: d.employeeCode }, { email: d.email.toLowerCase() }],
      },
      select: { employeeCode: true, email: true },
    });
    if (clash) {
      return clash.employeeCode === d.employeeCode
        ? fail(
            `Employee ID "${d.employeeCode}" is already taken.`,
            `รหัสพนักงาน "${d.employeeCode}" ถูกใช้ไปแล้ว`,
          )
        : fail(
            `"${d.email}" already belongs to another employee.`,
            `อีเมล "${d.email}" ถูกใช้กับพนักงานคนอื่นแล้ว`,
          );
    }

    const employee = await db.employee.create({
      data: employeeData(d),
      select: { id: true, name: true, jobRole: { select: { name: true } } },
    });
    await db.$transaction(setDivisions(employee.id, d.divisionIds));

    await recordActivity({
      viewer,
      action: "Added employee",
      targetType: "employee",
      targetId: employee.id,
      targetLabel: employee.name,
      detail: `${d.employeeCode} · ${employee.jobRole.name}`,
    });
    revalidateContent();
    return done(
      `${d.name} added and will be assessed as "${employee.jobRole.name}".`,
      `เพิ่ม ${d.name} แล้ว จะถูกประเมินตามบทบาท "${employee.jobRole.name}"`,
    );
  });
}

export async function updateEmployee(
  input: z.input<typeof updateEmployeeSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_USERS, async (viewer) => {
    const parsed = updateEmployeeSchema.safeParse(input);
    if (!parsed.success) return badEmployee(parsed.error);
    const { employeeId, ...d } = parsed.data;

    const existing = await db.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        name: true,
        email: true,
        userId: true,
        jobRoleId: true,
        positionId: true,
        jobRole: { select: { name: true } },
      },
    });
    if (!existing) {
      return fail("That employee no longer exists.", "ไม่พบพนักงานคนนี้แล้ว");
    }
    // with an account, the email is the login id — it changes in one place only
    if (existing.userId && d.email.toLowerCase() !== existing.email) {
      return fail(
        `${existing.name} signs in with ${existing.email}. Change it from Accounts → Change login ID, so the account and the record stay the same.`,
        `${existing.name} ใช้ ${existing.email} เข้าสู่ระบบ กรุณาเปลี่ยนที่หน้าบัญชีผู้ใช้ → เปลี่ยนไอดีเข้าสู่ระบบ เพื่อให้บัญชีและข้อมูลพนักงานตรงกัน`,
      );
    }

    const shape = await validateEmployeeShape(d, existing.id);
    if (!shape.ok) return shape;

    const clash = await db.employee.findFirst({
      where: {
        id: { not: existing.id },
        OR: [{ employeeCode: d.employeeCode }, { email: d.email.toLowerCase() }],
      },
      select: { employeeCode: true },
    });
    if (clash) {
      return clash.employeeCode === d.employeeCode
        ? fail(
            `Employee ID "${d.employeeCode}" belongs to somebody else.`,
            `รหัสพนักงาน "${d.employeeCode}" เป็นของพนักงานคนอื่น`,
          )
        : fail(
            `"${d.email}" belongs to somebody else.`,
            `อีเมล "${d.email}" เป็นของพนักงานคนอื่น`,
          );
    }

    const roleChanged = existing.jobRoleId !== d.jobRoleId;
    const nextRole = roleChanged
      ? await db.jobRole.findUnique({
          where: { id: d.jobRoleId },
          select: { name: true },
        })
      : null;

    await db.$transaction([
      db.employee.update({ where: { id: existing.id }, data: employeeData(d) }),
      ...setDivisions(existing.id, d.divisionIds),
    ]);
    // career role and position decide what they are assessed on, and so which
    // courses the assessment assigns them
    if (roleChanged || (existing.positionId ?? "") !== (d.positionId || "")) {
      await syncCourseAssignments([existing.id]).catch((err) => console.error("course assignment failed", err));
    }

    await recordActivity({
      viewer,
      action: "Updated employee",
      targetType: "employee",
      targetId: existing.id,
      targetLabel: d.name,
      detail: roleChanged
        ? `Career role ${existing.jobRole.name} → ${nextRole?.name ?? "?"}`
        : "Updated details",
    });
    revalidateContent();
    return roleChanged
      ? done(
          `${d.name} updated. Moving them to "${nextRole?.name}" changes which competencies they are assessed on.`,
          `อัปเดต ${d.name} แล้ว การย้ายไปบทบาท "${nextRole?.name}" จะเปลี่ยนสมรรถนะที่ใช้ประเมิน`,
        )
      : done(`${d.name} updated.`, `อัปเดตข้อมูล ${d.name} แล้ว`);
  });
}

const employeeActiveSchema = z.object({ employeeId: idSchema, active: z.boolean() });

/**
 * Deactivate rather than delete. An employee is the anchor of their scores,
 * certificates, ledger and IDP; removing the row would take all of it with them.
 * Somebody who still has direct reports has to hand them over first, or the
 * people underneath are left reporting to nobody.
 */
export async function setEmployeeActive(
  input: z.input<typeof employeeActiveSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_USERS, async (viewer) => {
    const parsed = employeeActiveSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown employee.", "ไม่พบพนักงานที่ระบุ");
    const { employeeId, active } = parsed.data;

    const employee = await db.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        name: true,
        active: true,
        user: { select: { id: true, status: true } },
        _count: { select: { reports: true } },
      },
    });
    if (!employee) {
      return fail("That employee no longer exists.", "ไม่พบพนักงานคนนี้แล้ว");
    }
    if (!active && employee.user?.id === viewer.userId) {
      return fail(
        "You cannot deactivate your own staff record.",
        "คุณไม่สามารถปิดใช้งานข้อมูลพนักงานของตนเองได้",
      );
    }
    if (!active && employee._count.reports > 0) {
      return fail(
        `${employee._count.reports} ${employee._count.reports === 1 ? "person reports" : "people report"} to ${employee.name}. Move them to another manager first.`,
        `มีพนักงาน ${employee._count.reports} คนอยู่ใต้บังคับบัญชาของ ${employee.name} กรุณาย้ายไปหัวหน้าคนอื่นก่อน`,
      );
    }

    // someone who has left must not keep a working login: deactivating the
    // record suspends the account. Reactivating leaves the account to HROD.
    const suspendLogin = !active && employee.user?.status === "ACTIVE";
    await db.$transaction(async (tx) => {
      await tx.employee.update({ where: { id: employee.id }, data: { active } });
      if (suspendLogin && employee.user) {
        await tx.user.update({ where: { id: employee.user.id }, data: { status: "SUSPENDED" } });
        await tx.accessToken.updateMany({
          where: { userId: employee.user.id, usedAt: null },
          data: { usedAt: new Date() },
        });
      }
    });
    await recordActivity({
      viewer,
      action: active ? "Reactivated employee" : "Deactivated employee",
      targetType: "employee",
      targetId: employee.id,
      targetLabel: employee.name,
      detail: suspendLogin ? "Login suspended with the record" : undefined,
    });
    revalidateContent();
    return active
      ? done(
          `${employee.name} is back in the active roster.${employee.user?.status === "SUSPENDED" ? " Their login is still suspended — reactivate it on Accounts." : ""}`,
          `นำ ${employee.name} กลับเข้ารายชื่อพนักงานที่ทำงานอยู่แล้ว${employee.user?.status === "SUSPENDED" ? " บัญชีเข้าสู่ระบบยังถูกระงับ เปิดได้ที่หน้าบัญชีผู้ใช้" : ""}`,
        )
      : done(
          `${employee.name} is deactivated${suspendLogin ? " and their login suspended" : ""}. Their history, scores and certificates are all kept.`,
          `ปิดใช้งาน ${employee.name} แล้ว${suspendLogin ? " และระงับบัญชีเข้าสู่ระบบ" : ""} ประวัติ คะแนน และใบรับรองยังคงอยู่ครบ`,
        );
  });
}

/* ------------------------------------------- departments / divisions / positions */

const orgSchema = z.object({
  entity: z.enum(["department", "division", "position"]),
  /** empty when creating */
  id: z.string().max(64).optional().default(""),
  name: shortText,
  /** the owning department, required for a division */
  parentId: z.string().max(64).optional().default(""),
  /** a position's career role; empty = any role */
  jobRoleId: z.string().max(64).optional().default(""),
});

const ORG_NOUN: Record<OrgEntity, Bilingual> = {
  department: { en: "Department", th: "ฝ่าย" },
  division: { en: "Division", th: "แผนก" },
  position: { en: "Position", th: "ตำแหน่ง" },
};

/**
 * One entry point for the three org tabs, because they are genuinely the same
 * operation against three tables — a division simply has to name its department.
 */
export async function saveOrgUnit(
  input: z.input<typeof orgSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_USERS, async (viewer) => {
    const parsed = orgSchema.safeParse(input);
    if (!parsed.success) {
      return fail("Give it a name.", "กรุณากรอกชื่อ");
    }
    const { entity, id, name, parentId, jobRoleId } = parsed.data;
    const noun = ORG_NOUN[entity];

    if (entity === "division" && !parentId) {
      return fail(
        "A division has to belong to a department.",
        "แผนกต้องสังกัดฝ่ายใดฝ่ายหนึ่ง",
      );
    }
    if (parentId) {
      const parent = await db.department.findUnique({
        where: { id: parentId },
        select: { id: true },
      });
      if (!parent) {
        return fail("That department no longer exists.", "ไม่พบฝ่ายนี้แล้ว");
      }
    }

    let savedId = id;
    if (entity === "department") {
      const clash = await db.department.findFirst({
        where: { name: { equals: name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) },
        select: { id: true },
      });
      if (clash) {
        return fail(
          `A department called "${name}" already exists.`,
          `มีฝ่ายชื่อ "${name}" อยู่แล้ว`,
        );
      }
      const row = id
        ? await db.department.update({ where: { id }, data: { name } })
        : await db.department.create({ data: { name } });
      await recordActivity({
        viewer,
        action: id ? "Renamed department" : "Created department",
        targetType: "department",
        targetId: (savedId = row.id),
        targetLabel: name,
      });
    } else if (entity === "division") {
      const clash = await db.division.findFirst({
        where: {
          name: { equals: name, mode: "insensitive" },
          departmentId: parentId,
          ...(id ? { id: { not: id } } : {}),
        },
        select: { id: true },
      });
      if (clash) {
        return fail(
          `That department already has a division called "${name}".`,
          `ฝ่ายนี้มีแผนกชื่อ "${name}" อยู่แล้ว`,
        );
      }
      const row = id
        ? await db.division.update({
            where: { id },
            data: { name, departmentId: parentId },
          })
        : await db.division.create({ data: { name, departmentId: parentId } });
      await recordActivity({
        viewer,
        action: id ? "Updated division" : "Created division",
        targetType: "division",
        targetId: (savedId = row.id),
        targetLabel: name,
      });
    } else {
      const clash = await db.position.findFirst({
        where: {
          name: { equals: name, mode: "insensitive" },
          departmentId: parentId || null,
          ...(id ? { id: { not: id } } : {}),
        },
        select: { id: true },
      });
      if (clash) {
        return fail(
          `A position called "${name}" already exists there.`,
          `มีตำแหน่งชื่อ "${name}" อยู่แล้วในฝ่ายนี้`,
        );
      }
      const role = jobRoleId
        ? await db.jobRole.findUnique({ where: { id: jobRoleId }, select: { id: true, name: true } })
        : null;
      if (jobRoleId && !role) {
        return fail("Pick a career role that exists.", "กรุณาเลือกบทบาทสายอาชีพที่มีอยู่จริง");
      }
      if (id && role) {
        // the people already in it have to be on that role too
        const off = await db.employee.findMany({
          where: { positionId: id, active: true, jobRoleId: { not: role.id } },
          select: { name: true },
          take: 3,
        });
        if (off.length) {
          const names = off.map((e) => e.name).join(", ");
          return fail(
            `${names} hold this position on another career role. Change their career role first, or leave the position's role empty.`,
            `${names} อยู่ในตำแหน่งนี้แต่มีบทบาทสายอาชีพอื่น กรุณาแก้บทบาทของพนักงานก่อน หรือเว้นบทบาทของตำแหน่งไว้`,
          );
        }
      }
      const row = id
        ? await db.position.update({
            where: { id },
            data: { name, departmentId: parentId || null, jobRoleId: role?.id ?? null },
          })
        : await db.position.create({
            data: { name, departmentId: parentId || null, jobRoleId: role?.id ?? null },
          });
      await recordActivity({
        viewer,
        action: id ? "Updated position" : "Created position",
        targetType: "position",
        targetId: (savedId = row.id),
        targetLabel: name,
      });
    }

    revalidateContent();
    return id
      ? done(`${noun.en} "${name}" updated.`, `อัปเดต${noun.th} "${name}" แล้ว`)
      : done(`${noun.en} "${name}" created.`, `สร้าง${noun.th} "${name}" แล้ว`, savedId);
  });
}

const deleteOrgSchema = z.object({
  entity: z.enum(["department", "division", "position"]),
  id: idSchema,
});

/** Nothing with people in it can be deleted — they would silently lose it. */
export async function deleteOrgUnit(
  input: z.input<typeof deleteOrgSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_USERS, async (viewer) => {
    const parsed = deleteOrgSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown record.", "ไม่พบรายการที่ระบุ");
    const { entity, id } = parsed.data;
    const noun = ORG_NOUN[entity];

    const inUse = async (employeeCount: number, extra?: { count: number; en: string; th: string }) => {
      if (extra && extra.count > 0) {
        return fail(
          `"${extra.en}" — move or remove those first.`,
          `"${extra.th}" กรุณาย้ายหรือลบออกก่อน`,
        );
      }
      if (employeeCount > 0) {
        return fail(
          `${employeeCount} employee(s) are assigned to this ${noun.en.toLowerCase()}. Move them first.`,
          `มีพนักงาน ${employeeCount} คนอยู่ภายใต้${noun.th}นี้ กรุณาย้ายออกก่อน`,
        );
      }
      return null;
    };

    if (entity === "department") {
      const row = await db.department.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          _count: { select: { employees: true, divisions: true, positions: true } },
        },
      });
      if (!row) return fail("That department no longer exists.", "ไม่พบฝ่ายนี้แล้ว");
      const refused = await inUse(row._count.employees, {
        count: row._count.divisions,
        en: `${row.name} still has ${row._count.divisions} division(s)`,
        th: `ฝ่าย ${row.name} ยังมีแผนกอยู่ ${row._count.divisions} แผนก`,
      });
      if (refused) return refused;
      await db.department.delete({ where: { id: row.id } });
      await recordActivity({
        viewer,
        action: "Deleted department",
        targetType: "department",
        targetId: row.id,
        targetLabel: row.name,
      });
      revalidateContent();
      return done(`Department "${row.name}" deleted.`, `ลบฝ่าย "${row.name}" แล้ว`);
    }

    if (entity === "division") {
      const row = await db.division.findUnique({
        where: { id },
        select: { id: true, name: true, _count: { select: { employees: true } } },
      });
      if (!row) return fail("That division no longer exists.", "ไม่พบแผนกนี้แล้ว");
      const refused = await inUse(row._count.employees);
      if (refused) return refused;
      await db.division.delete({ where: { id: row.id } });
      await recordActivity({
        viewer,
        action: "Deleted division",
        targetType: "division",
        targetId: row.id,
        targetLabel: row.name,
      });
      revalidateContent();
      return done(`Division "${row.name}" deleted.`, `ลบแผนก "${row.name}" แล้ว`);
    }

    const row = await db.position.findUnique({
      where: { id },
      select: { id: true, name: true, _count: { select: { employees: true } } },
    });
    if (!row) return fail("That position no longer exists.", "ไม่พบตำแหน่งนี้แล้ว");
    const refused = await inUse(row._count.employees);
    if (refused) return refused;
    await db.position.delete({ where: { id: row.id } });
    await recordActivity({
      viewer,
      action: "Deleted position",
      targetType: "position",
      targetId: row.id,
      targetLabel: row.name,
    });
    revalidateContent();
    return done(`Position "${row.name}" deleted.`, `ลบตำแหน่ง "${row.name}" แล้ว`);
  });
}

/* ------------------------------------------------------------- career roles */

const jobRoleFields = z.object({
  name: shortText,
  level: shortText,
  levelRank: z.coerce.number().int().min(1).max(20),
  gradeFrom: z.string().trim().max(20).optional().default(""),
  gradeTo: z.string().trim().max(20).optional().default(""),
});

const createJobRoleSchema = jobRoleFields;
const updateJobRoleSchema = jobRoleFields.extend({ jobRoleId: idSchema });

const BAD_JOB_ROLE = fail(
  "A career role needs a name and a level.",
  "บทบาทสายอาชีพต้องมีชื่อและระดับ",
);

export async function createJobRole(
  input: z.input<typeof createJobRoleSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_USERS, async (viewer) => {
    const parsed = createJobRoleSchema.safeParse(input);
    if (!parsed.success) return BAD_JOB_ROLE;
    const d = parsed.data;

    const clash = await db.jobRole.findUnique({
      where: { name: d.name },
      select: { id: true },
    });
    if (clash) {
      return fail(
        `A career role called "${d.name}" already exists.`,
        `มีบทบาทสายอาชีพชื่อ "${d.name}" อยู่แล้ว`,
      );
    }

    const key = await uniqueKey(slugify(d.name, "role"), async (k) =>
      Boolean(await db.jobRole.findUnique({ where: { key: k }, select: { id: true } })),
    );
    const last = await db.jobRole.findFirst({
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });

    const role = await db.jobRole.create({
      data: {
        key,
        name: d.name,
        level: d.level,
        levelRank: d.levelRank,
        gradeFrom: d.gradeFrom || "—",
        gradeTo: d.gradeTo || d.gradeFrom || "—",
        sortOrder: (last?.sortOrder ?? 0) + 1,
      },
      select: { id: true, name: true },
    });

    await recordActivity({
      viewer,
      action: "Created career role",
      targetType: "jobRole",
      targetId: role.id,
      targetLabel: role.name,
      detail: `${d.level} (rank ${d.levelRank}) — no expected levels yet`,
    });
    revalidateContent();
    return done(
      `"${d.name}" created. It is assessed on nothing until you set its expected levels on the Assessment screen.`,
      `สร้างบทบาท "${d.name}" แล้ว จะยังไม่ถูกประเมินสมรรถนะใดจนกว่าจะกำหนดระดับที่คาดหวังในหน้าจัดการการประเมิน`,
      role.id,
    );
  });
}

export async function updateJobRole(
  input: z.input<typeof updateJobRoleSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_USERS, async (viewer) => {
    const parsed = updateJobRoleSchema.safeParse(input);
    if (!parsed.success) return BAD_JOB_ROLE;
    const { jobRoleId, ...d } = parsed.data;

    const role = await db.jobRole.findUnique({
      where: { id: jobRoleId },
      select: { id: true, name: true },
    });
    if (!role) {
      return fail("That career role no longer exists.", "ไม่พบบทบาทสายอาชีพนี้แล้ว");
    }
    const clash = await db.jobRole.findFirst({
      where: { name: d.name, id: { not: role.id } },
      select: { id: true },
    });
    if (clash) {
      return fail(
        `A career role called "${d.name}" already exists.`,
        `มีบทบาทสายอาชีพชื่อ "${d.name}" อยู่แล้ว`,
      );
    }

    await db.jobRole.update({
      where: { id: role.id },
      data: {
        name: d.name,
        level: d.level,
        levelRank: d.levelRank,
        gradeFrom: d.gradeFrom || "—",
        gradeTo: d.gradeTo || d.gradeFrom || "—",
      },
    });
    await recordActivity({
      viewer,
      action: "Updated career role",
      targetType: "jobRole",
      targetId: role.id,
      targetLabel: d.name,
      detail: role.name === d.name ? "Updated details" : `Renamed from ${role.name}`,
    });
    revalidateContent();
    return done(`"${d.name}" updated.`, `อัปเดตบทบาท "${d.name}" แล้ว`);
  });
}

const deleteJobRoleSchema = z.object({ jobRoleId: idSchema });

export async function deleteJobRole(
  input: z.input<typeof deleteJobRoleSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_USERS, async (viewer) => {
    const parsed = deleteJobRoleSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown career role.", "ไม่พบบทบาทที่ระบุ");

    const role = await db.jobRole.findUnique({
      where: { id: parsed.data.jobRoleId },
      select: { id: true, name: true, _count: { select: { employees: true } } },
    });
    if (!role) {
      return fail("That career role no longer exists.", "ไม่พบบทบาทสายอาชีพนี้แล้ว");
    }
    if (role._count.employees > 0) {
      return fail(
        `${role._count.employees} employee(s) hold "${role.name}". Move them to another career role first — deleting it would delete its expected levels with it.`,
        `มีพนักงาน ${role._count.employees} คนอยู่ในบทบาท "${role.name}" กรุณาย้ายไปบทบาทอื่นก่อน เพราะการลบจะลบระดับที่คาดหวังของบทบาทนี้ไปด้วย`,
      );
    }

    await db.jobRole.delete({ where: { id: role.id } });
    await recordActivity({
      viewer,
      action: "Deleted career role",
      targetType: "jobRole",
      targetId: role.id,
      targetLabel: role.name,
    });
    revalidateContent();
    return done(
      `"${role.name}" deleted, along with its expected levels.`,
      `ลบบทบาท "${role.name}" พร้อมระดับที่คาดหวังแล้ว`,
    );
  });
}

/* ==========================================================================
   /admin/lms — the course library
   ========================================================================== */

export async function getLmsAdminData(): Promise<LmsAdminData> {
  await assertPermission(PERMISSIONS.MANAGE_LMS);

  const [courses, competencies] = await Promise.all([
    db.course.findMany({
      orderBy: [{ status: "asc" }, { titleEn: "asc" }],
      select: {
        id: true,
        slug: true,
        titleEn: true,
        titleTh: true,
        descriptionEn: true,
        descriptionTh: true,
        category: true,
        competencyId: true,
        hours: true,
        cover: true,
        status: true,
        glossary: true,
        aiEnabled: true,
        level: true,
        pathOrder: true,
        competency: { select: { nameEn: true, nameTh: true } },
        chapters: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            sortOrder: true,
            kind: true,
            titleEn: true,
            titleTh: true,
            summaryEn: true,
            summaryTh: true,
            bodyEn: true,
            bodyTh: true,
            minutes: true,
            pages: true,
            mediaUrl: true,
            mediaBytes: true,
            files: { orderBy: { sortOrder: "asc" }, select: { name: true, url: true, bytes: true, inLesson: true } },
          },
        },
        _count: {
          select: { enrollments: true, certificates: true, pathSteps: true, questions: true },
        },
      },
    }),
    db.competency.findMany({
      orderBy: [{ group: "asc" }, { sortOrder: "asc" }],
      select: { id: true, key: true, group: true, nameEn: true, nameTh: true },
    }),
    // null until migration 0018 creates the table
  ]);

  // "how many finished it" in one grouped query rather than one per course
  const completed = await db.enrollment.groupBy({
    by: ["courseId"],
    where: { completedAt: { not: null } },
    _count: { _all: true },
  });
  const completedByCourse = new Map(completed.map((g) => [g.courseId, g._count._all]));

  const rows: AdminCourseRow[] = courses.map((c) => ({
    id: c.id,
    slug: c.slug,
    titleEn: c.titleEn,
    titleTh: c.titleTh,
    descriptionEn: c.descriptionEn,
    descriptionTh: c.descriptionTh,
    category: c.category,
    competencyId: c.competencyId,
    competencyName: c.competency?.nameEn ?? null,
    competencyNameTh: c.competency?.nameTh ?? null,
    hours: c.hours,
    cover: c.cover,
    status: c.status,
    glossary: c.glossary,
    aiEnabled: c.aiEnabled,
    level: c.level,
    pathOrder: c.pathOrder,
    chapters: c.chapters.map((ch) => ({ ...ch, kind: chapterKind(ch.kind) })),
    enrolledCount: c._count.enrollments,
    completedCount: completedByCourse.get(c.id) ?? 0,
    certificateCount: c._count.certificates,
    pathStepCount: c._count.pathSteps,
    questionCount: c._count.questions,
  }));

  return {
    courses: rows,
    competencies,
    counts: {
      total: rows.length,
      published: rows.filter((c) => c.status === "PUBLISHED").length,
      draft: rows.filter((c) => c.status === "DRAFT").length,
      archived: rows.filter((c) => c.status === "ARCHIVED").length,
      chapters: rows.reduce((a, c) => a + c.chapters.length, 0),
      taggedCompetencies: new Set(
        rows.map((c) => c.competencyId).filter(Boolean),
      ).size,
    },
  };
}

const chapterSchema = z.object({
  /** a cuid for a chapter that already exists, empty for a new one */
  id: z.string().max(64).optional().default(""),
  kind: z.enum(["VIDEO", "PDF"]),
  titleEn: shortText,
  titleTh: optionalText,
  summaryEn: z.string().trim().max(1000).optional().default(""),
  summaryTh: z.string().trim().max(1000).optional().default(""),
  /** the text of a document that has no PDF; blank lines separate paragraphs */
  bodyEn: z.string().trim().max(20000).optional().default(""),
  bodyTh: z.string().trim().max(20000).optional().default(""),
  minutes: z.coerce.number().int().min(0).max(1000),
  pages: z.coerce.number().int().min(0).max(5000).optional(),
  /** an uploaded video or PDF — only ever a file from our own Blob store */
  mediaUrl: z
    .string()
    .max(600)
    .regex(BLOB_URL)
    .optional()
    .or(z.literal(""))
    .default(""),
  mediaBytes: z.coerce.number().int().min(0).max(500 * 1024 * 1024).optional().default(0),
  /** files to take away, in order; leaving this out leaves them as they are */
  files: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200),
        url: z.string().max(600).regex(BLOB_URL),
        bytes: z.coerce.number().int().min(0).max(500 * 1024 * 1024).default(0),
        /** played or read as a further part of the lesson, not only taken away */
        inLesson: z.boolean().optional().default(false),
      }),
    )
    .max(MAX_CHAPTER_FILES)
    .optional(),
});

const courseFields = z.object({
  titleEn: shortText,
  titleTh: optionalText,
  descriptionEn: longText,
  descriptionTh: longText,
  /** absent while the editor has not had one picked: an existing course keeps its own */
  category: z.enum(["CORE", "FUNCTIONAL", "MANAGERIAL"]).optional(),
  competencyId: z.string().max(64).optional().default(""),
  // hours are not asked: `saveCourse` works them out from the chapters' minutes (owner, 2026-12-18)
  /** the competency level (1-4) the course brings a learner up to; "" for none */
  level: z
    .union([z.literal(""), z.coerce.number().int().min(1).max(4)])
    .optional()
    .default("")
    .transform((v) => (v === "" ? null : v)),
  /** one of the gradients, or a picture uploaded for the course */
  cover: z
    .string()
    .trim()
    .max(600)
    .refine((c) => !c || BLOB_URL.test(c) || /^from-\[#[0-9a-fA-F]{3,8}\] to-\[#[0-9a-fA-F]{3,8}\]$/.test(c))
    .optional()
    .default(""),
  /** Moby can be asked in it; a switch in the editor (owner, 2026-12-19) */
  aiEnabled: z.boolean().optional().default(true),
  /** comma- or line-separated words the subtitles should spell this way */
  glossary: z
    .string()
    .max(3000)
    .optional()
    .default("")
    .transform((s) => [
      ...new Set(
        s
          .split(/[,\n]/)
          .map((w) => w.trim())
          .filter((w) => w && w.length <= 60),
      ),
    ].slice(0, 80)),
  chapters: z.array(chapterSchema).max(60),
  /** the learning path of its competency and level, in order, this course included
   *  (empty string for one being created); absent = leave the order as it is */
  path: z.array(z.string().max(64)).max(80).optional(),
});

const saveCourseSchema = courseFields.extend({
  /** empty when creating */
  courseId: z.string().max(64).optional().default(""),
});

/**
 * Saving also says which course it was and the ids of its chapters in order, so
 * an editor that stays open saves the same chapters again instead of new ones.
 */
export type SavedCourse =
  | { ok: true; message: Bilingual; courseId: string; chapterIds: string[] }
  | Extract<ActionResult, { ok: false }>;

const BAD_COURSE = fail(
  "A course needs a title and a category.",
  "หลักสูตรต้องมีชื่อและหมวดหมู่",
);

/**
 * Puts a saved course in its place on the learning path of its competency and
 * level (owner, 2026-12-18). With `path` the administrator's order is written:
 * the courses listed take 1, 2, 3, ... ("" stands for this course when it was
 * just created) and the rest of that path follow in their order. Without it, a
 * course that moved to another competency or level goes to the end of its new
 * path, and one that stayed keeps its place.
 */
async function placeOnPath(
  id: string,
  before: { competencyId: string | null; level: number | null } | null,
  path: string[] | undefined,
) {
  const self = await db.course.findUnique({ where: { id }, select: { competencyId: true, level: true } });
  if (!self?.competencyId || !self.level) return;
  const moved = !before || before.competencyId !== self.competencyId || before.level !== self.level;
  const members = await db.course.findMany({
    where: { competencyId: self.competencyId, level: self.level, status: { not: "ARCHIVED" } },
    select: { id: true, competencyId: true, level: true, pathOrder: true, titleEn: true },
  });
  let order: string[];
  if (path?.length) {
    const wanted = path.map((x) => x || id).filter((x, i, all) => all.indexOf(x) === i && members.some((m) => m.id === x));
    order = [...wanted, ...pathOf(members, self.competencyId, self.level).map((m) => m.id).filter((x) => !wanted.includes(x))];
  } else if (moved) {
    order = [...pathOf(members.filter((m) => m.id !== id), self.competencyId, self.level).map((m) => m.id), id];
  } else return;
  await db.$transaction(order.map((x, i) => db.course.update({ where: { id: x }, data: { pathOrder: i + 1 } })));
}

/**
 * Create or update a course and its chapters in one transaction.
 *
 * Chapters are reconciled rather than wiped and rewritten: a chapter that keeps
 * its id keeps its `ChapterProgress`, so re-ordering a syllabus does not quietly
 * mark everybody's finished lessons unfinished. `Chapter` is unique on
 * (course, sortOrder), so every surviving row is pushed out of the way first and
 * then dropped onto its final position — otherwise swapping chapters 1 and 2
 * collides halfway through.
 */
export async function saveCourse(
  input: z.input<typeof saveCourseSchema>,
): Promise<SavedCourse> {
  return guarded<Extract<SavedCourse, { ok: true }>>(PERMISSIONS.MANAGE_LMS, async (viewer) => {
    const parsed = saveCourseSchema.safeParse(input);
    if (!parsed.success) return BAD_COURSE;
    const { courseId, chapters, path, ...d } = parsed.data;
    // the time it takes, from its chapters: whole hours, at least one
    const hours = Math.max(1, Math.round(chapters.reduce((a, c) => a + (c.minutes || 0), 0) / 60));

    if (d.competencyId) {
      const competency = await db.competency.findUnique({
        where: { id: d.competencyId },
        select: { id: true },
      });
      if (!competency) {
        return fail("That competency no longer exists.", "ไม่พบสมรรถนะนี้แล้ว");
      }
    }

    const existing = courseId
      ? await db.course.findUnique({
          where: { id: courseId },
          select: { id: true, titleEn: true, status: true, glossary: true, cover: true, competencyId: true, level: true, category: true },
        })
      : null;
    if (courseId && !existing) {
      return fail("That course no longer exists.", "ไม่พบหลักสูตรนี้แล้ว");
    }

    const data = {
      titleEn: d.titleEn,
      titleTh: d.titleTh || null,
      descriptionEn: d.descriptionEn || null,
      descriptionTh: d.descriptionTh || null,
      // a new course has a category in the database before one is picked; the
      // editor asks for it again while the course has no competency
      category: d.category ?? existing?.category ?? "CORE",
      competencyId: d.competencyId || null,
      hours,
      cover: d.cover || null,
      glossary: d.glossary,
      aiEnabled: d.aiEnabled,
      level: d.level,
    };

    // files the course pointed at before this save, to tidy up afterwards
    const before = existing
      ? await db.chapter.findMany({
          where: { courseId: existing.id },
          select: { id: true, mediaUrl: true, files: { select: { url: true } } },
        })
      : [];

    const { id, chapterIds } = await db.$transaction(async (tx) => {
      let target = existing?.id ?? "";
      const chapterIds: string[] = [];
      if (target) {
        await tx.course.update({ where: { id: target }, data });
      } else {
        const slug = await uniqueKey(slugify(d.titleEn, "course"), async (k) =>
          Boolean(
            await tx.course.findUnique({ where: { slug: k }, select: { id: true } }),
          ),
        );
        // a new course starts as a draft: nothing reaches learners by accident
        const created = await tx.course.create({
          data: { ...data, slug, status: "DRAFT" },
          select: { id: true },
        });
        target = created.id;
      }

      const keptIds = chapters.map((c) => c.id).filter(Boolean);
      await tx.chapter.deleteMany({
        where: { courseId: target, id: { notIn: keptIds.length ? keptIds : ["-"] } },
      });
      // park the survivors above every final position so re-ordering cannot clash
      await tx.chapter.updateMany({
        where: { courseId: target },
        data: { sortOrder: { increment: 1000 } },
      });

      for (const [index, ch] of chapters.entries()) {
        const body = {
          sortOrder: index,
          kind: ch.kind,
          titleEn: ch.titleEn,
          titleTh: ch.titleTh || null,
          summaryEn: ch.summaryEn || null,
          summaryTh: ch.summaryTh || null,
          bodyEn: ch.bodyEn || null,
          bodyTh: ch.bodyTh || null,
          minutes: ch.minutes,
          pages: ch.kind === "PDF" ? (ch.pages ?? null) : null,
          mediaUrl: ch.mediaUrl || null,
          mediaBytes: ch.mediaUrl ? ch.mediaBytes : null,
        };
        if (ch.id) {
          await tx.chapter.update({ where: { id: ch.id }, data: body });
          chapterIds.push(ch.id);
        } else {
          const added = await tx.chapter.create({ data: { ...body, courseId: target }, select: { id: true } });
          chapterIds.push(added.id);
        }
        if (ch.files) {
          const chapterId = chapterIds[index]!;
          await tx.chapterFile.deleteMany({ where: { chapterId } });
          await tx.chapterFile.createMany({ data: ch.files.map((f, sortOrder) => ({ ...f, chapterId, sortOrder })) });
        }
      }

      return { id: target, chapterIds };
    });
    await placeOnPath(id, existing, path);

    const kept = new Set(
      chapters.flatMap((c) => [
        c.mediaUrl,
        // not mentioned in this save: still there
        ...(c.files ?? before.find((b) => b.id === c.id)?.files ?? []).map((f) => f.url),
      ]),
    );
    // every chapter video gets subtitles and a summary, made once per file
    const videos = chapters.filter((c) => c.kind === "VIDEO" && c.mediaUrl).map((c) => c.mediaUrl);
    if (videos.length) {
      await Promise.all(videos.map((u) => enqueueTranscript(u)));
      // new words to listen for: the subtitles are checked again, then re-summarised
      if (existing && existing.glossary.join("\n") !== d.glossary.join("\n")) {
        await recheckTranscripts(videos);
      }
      await kickTranscription();
    }
    // and every PDF of a chapter is read, once per file, for the assistant
    const pdfs = chapters.flatMap((c) => [
      ...(c.kind === "PDF" && c.mediaUrl ? [c.mediaUrl] : []),
      ...(c.files ?? []).filter((f) => fileType(f.name)?.mime === "application/pdf").map((f) => f.url),
    ]);
    if (pdfs.length) {
      await Promise.all(pdfs.map((u) => enqueueDocumentText(u)));
      await kickTranscription();
    }
    await removeBlobs(
      before.flatMap((b) => [b.mediaUrl, ...b.files.map((f) => f.url)]).filter((u): u is string => !!u && !kept.has(u)),
    );
    // likewise the old cover picture; `removeBlobs` passes over a gradient
    if (existing?.cover && existing.cover !== d.cover) await removeBlobs([existing.cover]);
    // its level, competency or status may have moved what is assigned to whom
    await syncCourseAssignments().catch((err) => console.error("course assignment failed", err));

    await recordActivity({
      viewer,
      action: existing ? "Updated course" : "Created course",
      targetType: "course",
      targetId: id,
      targetLabel: d.titleEn,
      detail: `${chapters.length} chapter(s), ${hours}h`,
    });
    revalidateContent("/lms");
    return {
      ok: true,
      courseId: id,
      chapterIds,
      message: existing
        ? msg(`"${d.titleEn}" is saved.`, `บันทึก "${d.titleTh || d.titleEn}" แล้ว`)
        : msg(
            `"${d.titleEn}" created as a draft. Publish it when the syllabus is ready.`,
            `สร้าง "${d.titleTh || d.titleEn}" เป็นฉบับร่างแล้ว กดเผยแพร่เมื่อเนื้อหาพร้อม`,
          ),
    };
  });
}

const courseStatusSchema = z.object({
  courseId: idSchema,
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
});

export async function setCourseStatus(
  input: z.input<typeof courseStatusSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_LMS, async (viewer) => {
    const parsed = courseStatusSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown course.", "ไม่พบหลักสูตรที่ระบุ");
    const { courseId, status } = parsed.data;

    const course = await db.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        titleEn: true,
        titleTh: true,
        status: true,
        _count: { select: { chapters: true, enrollments: true } },
      },
    });
    if (!course) return fail("That course no longer exists.", "ไม่พบหลักสูตรนี้แล้ว");

    if (status === "PUBLISHED" && course._count.chapters === 0) {
      return fail(
        `"${course.titleEn}" has no chapters yet. Add at least one before publishing.`,
        `"${course.titleTh ?? course.titleEn}" ยังไม่มีบทเรียน กรุณาเพิ่มอย่างน้อยหนึ่งบทก่อนเผยแพร่`,
      );
    }

    await db.course.update({ where: { id: course.id }, data: { status } });
    await recordActivity({
      viewer,
      action:
        status === "PUBLISHED"
          ? "Published course"
          : status === "ARCHIVED"
            ? "Archived course"
            : "Unpublished course",
      targetType: "course",
      targetId: course.id,
      targetLabel: course.titleEn,
      detail: `${course.status} → ${status}`,
    });
    // publishing or withdrawing a course changes what can be assigned
    await syncCourseAssignments().catch((err) => console.error("course assignment failed", err));
    revalidateContent("/lms");

    if (status === "PUBLISHED") {
      return done(
        `"${course.titleEn}" is published.`,
        `"${course.titleTh ?? course.titleEn}" เผยแพร่ในคลังหลักสูตรแล้ว`,
      );
    }
    if (status === "ARCHIVED") {
      return done(
        `"${course.titleEn}" is archived. The ${course._count.enrollments} people already enrolled keep their progress.`,
        `เก็บ "${course.titleTh ?? course.titleEn}" เข้าคลังแล้ว ผู้ที่ลงทะเบียนไว้ ${course._count.enrollments} คนยังคงความคืบหน้าเดิม`,
      );
    }
    return done(
      `"${course.titleEn}" is back to draft and hidden from the library.`,
      `เปลี่ยน "${course.titleTh ?? course.titleEn}" กลับเป็นฉบับร่างและซ่อนจากคลังหลักสูตรแล้ว`,
    );
  });
}

const deleteCourseSchema = z.object({ courseId: idSchema });

/**
 * Deleting is refused as soon as anything real hangs off the course — an
 * enrolment, a certificate or a step of a learning path. Archiving is the answer
 * for a course that has simply stopped being offered.
 */
export async function deleteCourse(
  input: z.input<typeof deleteCourseSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_LMS, async (viewer) => {
    const parsed = deleteCourseSchema.safeParse(input);
    if (!parsed.success) return fail("Unknown course.", "ไม่พบหลักสูตรที่ระบุ");

    const course = await db.course.findUnique({
      where: { id: parsed.data.courseId },
      select: {
        id: true,
        titleEn: true,
        titleTh: true,
        cover: true,
        _count: {
          select: {
            enrollments: true,
            certificates: true,
            pathSteps: true,
            idpGoals: true,
            chapters: true,
            shorts: true,
            documents: true,
          },
        },
      },
    });
    if (!course) return fail("That course no longer exists.", "ไม่พบหลักสูตรนี้แล้ว");

    const c = course._count;
    if (c.enrollments || c.certificates || c.pathSteps || c.idpGoals || c.shorts || c.documents) {
      const parts = [
        c.enrollments ? `${c.enrollments} enrolment(s)` : null,
        c.certificates ? `${c.certificates} certificate(s)` : null,
        c.pathSteps ? `${c.pathSteps} learning-path step(s)` : null,
        c.idpGoals ? `${c.idpGoals} development goal(s)` : null,
        // a short or a document always belongs to a course, so it cannot be left behind
        c.shorts ? `${c.shorts} short(s)` : null,
        c.documents ? `${c.documents} document(s)` : null,
      ].filter(Boolean);
      return fail(
        `"${course.titleEn}" still has ${parts.join(", ")}. Archive it instead — deleting it would take that with it.`,
        `"${course.titleTh ?? course.titleEn}" ยังมีข้อมูลเชื่อมโยงอยู่ (${parts.join(", ")}) กรุณาเก็บเข้าคลังแทน เพราะการลบจะทำให้ข้อมูลเหล่านั้นหายไปด้วย`,
      );
    }

    const files = await db.chapter.findMany({
      where: { courseId: course.id },
      select: { mediaUrl: true, files: { select: { url: true } } },
    });
    await db.course.delete({ where: { id: course.id } });
    await removeBlobs([...files.flatMap((f) => [f.mediaUrl, ...f.files.map((x) => x.url)]), course.cover]);
    await recordActivity({
      viewer,
      action: "Deleted course",
      targetType: "course",
      targetId: course.id,
      targetLabel: course.titleEn,
      detail: `${c.chapters} chapter(s)`,
    });
    revalidateContent("/lms");
    return done(
      `"${course.titleEn}" and its ${c.chapters} chapter(s) deleted.`,
      `ลบ "${course.titleTh ?? course.titleEn}" พร้อมบทเรียน ${c.chapters} บทแล้ว`,
    );
  });
}

/* ==========================================================================
   /admin/assessment — the cycle and the framework itself
   ========================================================================== */

const cellKey = (jobRoleId: string, competencyId: string) =>
  `${jobRoleId}:${competencyId}`;

export async function getAssessmentAdminData(selectedId?: string): Promise<AssessmentAdminData> {
  await assertPermission(PERMISSIONS.MANAGE_CYCLE);

  // `cycle` is the one running today: matrix edits are weighed against its scores.
  // `selected` is the one being looked at, any cycle from the list.
  const [cycle, allCycles, submittedCounts] = await Promise.all([
    currentCycleRow(),
    db.assessmentCycle.findMany({ orderBy: { startsAt: "desc" } }),
    db.assessment.groupBy({
      by: ["cycleId", "mode"],
      where: { submittedAt: { not: null } },
      _count: { _all: true },
    }),
  ]);
  const submitted = (cycleId: string, mode: "SELF" | "SUPERVISOR") =>
    submittedCounts.find((g) => g.cycleId === cycleId && g.mode === mode)?._count._all ?? 0;
  const cycles: CycleListItem[] = allCycles.map((c) => ({
    ...toCycleSummary(c),
    phase: cyclePhase(c),
    selfSubmitted: submitted(c.id, "SELF"),
    supervisorSubmitted: submitted(c.id, "SUPERVISOR"),
  }));
  const selectedRow =
    allCycles.find((c) => c.id === selectedId) ??
    cycle ??
    // nothing has started yet: open the next one to set it up
    [...allCycles].reverse().find((c) => cyclePhase(c) === "upcoming") ??
    null;

  const rules = await loadAssessmentRules();
  const [jobRoles, competencies, workforce, employeesByRole, scores] =
    await Promise.all([
      db.jobRole.findMany({
        orderBy: [{ sortOrder: "asc" }, { levelRank: "asc" }],
        select: {
          id: true,
          name: true,
          level: true,
          levelRank: true,
          _count: { select: { employees: true } },
        },
      }),
      db.competency.findMany({
        orderBy: [{ group: "asc" }, { sortOrder: "asc" }],
        select: {
          id: true,
          key: true,
          group: true,
          nameEn: true,
          nameTh: true,
          definitionEn: true,
          definitionTh: true,
          levels: {
            orderBy: { score: "asc" },
            select: {
              score: true,
              labelEn: true,
              labelTh: true,
              descEn: true,
              descTh: true,
            },
          },
        },
      }),
      loadWorkforce(selectedRow?.id ?? null, rules),
      db.employee.findMany({
        where: { active: true },
        select: { id: true, jobRoleId: true, positionId: true },
      }),
      // every score in the open cycle, so the blast radius of a matrix edit can
      // be shown before it is applied rather than discovered afterwards
      cycle
        ? db.assessmentScore.findMany({
            where: { assessment: { cycleId: cycle.id } },
            select: {
              competencyId: true,
              assessment: { select: { subjectId: true } },
            },
          })
        : Promise.resolve([]),
    ]);

  // every cell as the rules apply it, so a functional competency a role has
  // no row for shows the default level it is really assessed at
  const matrix: Record<string, number | null> = {};
  let assessedCells = 0;
  for (const r of jobRoles) {
    for (const c of competencies) {
      const level = expectedCell(rules, r.id, c.id);
      matrix[cellKey(r.id, c.id)] = level;
      if (level !== null) assessedCells++;
    }
  }

  // who a cell actually reaches: everyone in the role for core and
  // managerial, but for a functional competency only the people whose
  // position's functional set includes it
  const competencyGroup = new Map(competencies.map((c) => [c.id, c.group]));
  const reaches = (person: { jobRoleId: string; positionId: string | null }, competencyId: string) =>
    competencyGroup.get(competencyId) !== "FUNCTIONAL" ||
    functionalSetOf(rules, person.positionId).has(competencyId);
  const affected: Record<string, number> = {};
  for (const e of employeesByRole) {
    for (const c of competencies) {
      if (!reaches(e, c.id)) continue;
      const key = cellKey(e.jobRoleId, c.id);
      affected[key] = (affected[key] ?? 0) + 1;
    }
  }

  const personById = new Map(employeesByRole.map((e) => [e.id, e]));
  const scoredPairs = new Map<string, Set<string>>();
  for (const s of scores) {
    const person = personById.get(s.assessment.subjectId);
    if (!person || !reaches(person, s.competencyId)) continue;
    const key = cellKey(person.jobRoleId, s.competencyId);
    const set = scoredPairs.get(key) ?? new Set<string>();
    set.add(s.assessment.subjectId);
    scoredPairs.set(key, set);
  }
  const scored: Record<string, number> = {};
  for (const [key, people] of scoredPairs) scored[key] = people.size;

  const employees: CycleStatusRow[] = workforce.rows.map((r) => ({
    id: r.id,
    name: r.name,
    jobRoleName: r.jobRoleName,
    level: r.level,
    departmentName: r.departmentName,
    managerName: r.managerName,
    assessedCount: r.assessedCount,
    phase: r.phase,
    selfSubmitted: r.selfSubmitted,
    supervisorSubmitted: r.supervisorSubmitted,
  }));

  return {
    cycle: selectedRow ? toCycleSummary(selectedRow) : null,
    currentCycleId: cycle?.id ?? null,
    cycles,
    jobRoles: jobRoles.map((r) => ({
      id: r.id,
      name: r.name,
      level: r.level,
      levelRank: r.levelRank,
      employeeCount: r._count.employees,
    })),
    competencies: competencies.map((c) => ({
      ...c,
      defaultFunctional:
        rules.competencies.find((x) => x.id === c.id)?.defaultFunctional ?? false,
    })) as MatrixCompetency[],
    matrix,
    scored,
    affected,
    functionalSetsReady: rules.ready,
    employees,
    counts: {
      headcount: employees.length,
      assessable: workforce.assessableCount,
      selfSubmitted: workforce.selfSubmittedCount,
      supervisorSubmitted: workforce.supervisorSubmittedCount,
      assessedCells,
      notAssessedCells: jobRoles.length * competencies.length - assessedCells,
    },
  };
}

const cycleSchema = z.object({
  /** empty creates a new cycle */
  cycleId: z.string().max(64).optional().default(""),
  nameEn: shortText,
  nameTh: shortText,
  startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date"),
  endsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date"),
});

const CYCLE_STARTED = fail(
  "This cycle has already started, so it can only be viewed. Create a new cycle instead.",
  "รอบนี้เริ่มไปแล้ว จึงดูได้อย่างเดียว หากต้องการเปลี่ยน ให้สร้างรอบใหม่",
);

/**
 * Creates a cycle, or changes one that has not started.
 *
 * A cycle is set up ahead of its quarter — names and dates — and is
 * frozen from its first day: everyone rates in the same window, and an
 * old cycle stays an honest record. Where a cycle stands comes from its dates
 * (`cyclePhase`); `status` is written to match for older readers.
 */
export async function saveCycle(
  input: z.input<typeof cycleSchema>,
): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_CYCLE, async (viewer) => {
    const parsed = cycleSchema.safeParse(input);
    if (!parsed.success) {
      return fail(
        "A cycle needs a name in both languages, a start date and an end date.",
        "รอบการประเมินต้องมีชื่อทั้งสองภาษา วันที่เริ่ม และวันที่สิ้นสุด",
      );
    }
    const d = parsed.data;
    const startsAt = new Date(`${d.startsAt}T00:00:00.000Z`);
    const endsAt = new Date(`${d.endsAt}T00:00:00.000Z`);
    if (endsAt <= startsAt) {
      return fail("The cycle has to end after it starts.", "วันสิ้นสุดต้องอยู่หลังวันเริ่ม");
    }
    if (d.startsAt < todayIso()) {
      return fail(
        "A cycle cannot start in the past. Pick today or a later date.",
        "วันเริ่มย้อนหลังไม่ได้ กรุณาเลือกวันนี้หรือวันถัดไป",
      );
    }

    const existing = d.cycleId
      ? await db.assessmentCycle.findUnique({
          where: { id: d.cycleId },
          select: { id: true, nameEn: true, startsAt: true, endsAt: true },
        })
      : null;
    if (d.cycleId && !existing) {
      return fail("That cycle no longer exists.", "ไม่พบรอบการประเมินนี้แล้ว");
    }
    if (existing && cyclePhase(existing) !== "upcoming") return CYCLE_STARTED;

    // two cycles running on one day would leave "the current cycle" ambiguous
    const overlap = await db.assessmentCycle.findFirst({
      where: {
        id: existing ? { not: existing.id } : undefined,
        startsAt: { lte: endsAt },
        endsAt: { gte: startsAt },
      },
      select: { nameEn: true, nameTh: true },
    });
    if (overlap) {
      return fail(
        `These dates overlap "${overlap.nameEn}". Cycles cannot run at the same time.`,
        `ช่วงวันที่ทับกับรอบ "${overlap.nameTh}" รอบการประเมินต้องไม่ซ้อนกัน`,
      );
    }

    const data = {
      nameEn: d.nameEn,
      nameTh: d.nameTh,
      startsAt,
      endsAt,
      status: STATUS_OF_PHASE[cyclePhase({ startsAt, endsAt })],
    };

    if (existing) {
      await db.assessmentCycle.update({ where: { id: existing.id }, data });
      await recordActivity({
        viewer,
        action: "Updated assessment cycle",
        targetType: "cycle",
        targetId: existing.id,
        targetLabel: d.nameEn,
        detail: `${d.startsAt} → ${d.endsAt}`,
      });
      revalidateContent("/assessment");
      return done(`"${d.nameEn}" saved.`, `บันทึกรอบ "${d.nameTh}" แล้ว`);
    }

    const key = await uniqueKey(slugify(d.nameEn, "cycle"), async (k) =>
      Boolean(await db.assessmentCycle.findUnique({ where: { key: k }, select: { id: true } })),
    );
    const created = await db.assessmentCycle.create({ data: { key, ...data }, select: { id: true } });
    await recordActivity({
      viewer,
      action: "Created assessment cycle",
      targetType: "cycle",
      targetId: created.id,
      targetLabel: d.nameEn,
      detail: `${d.startsAt} → ${d.endsAt}`,
    });
    revalidateContent("/assessment");
    return done(
      `"${d.nameEn}" created — it opens on ${d.startsAt}.`,
      `สร้างรอบ "${d.nameTh}" แล้ว — เริ่ม ${d.startsAt}`,
      created.id,
    );
  });
}

/** Removes a cycle that has not started. One with any assessment in it stays. */
export async function deleteCycle(input: { cycleId: string }): Promise<ActionResult> {
  return guarded(PERMISSIONS.MANAGE_CYCLE, async (viewer) => {
    const parsed = z.object({ cycleId: idSchema }).safeParse(input);
    if (!parsed.success) return fail("That cycle no longer exists.", "ไม่พบรอบการประเมินนี้แล้ว");
    const cycle = await db.assessmentCycle.findUnique({
      where: { id: parsed.data.cycleId },
      select: { id: true, nameEn: true, nameTh: true, startsAt: true, endsAt: true, _count: { select: { assessments: true } } },
    });
    if (!cycle) return fail("That cycle no longer exists.", "ไม่พบรอบการประเมินนี้แล้ว");
    if (cyclePhase(cycle) !== "upcoming" || cycle._count.assessments > 0) return CYCLE_STARTED;

    await db.assessmentCycle.delete({ where: { id: cycle.id } });
    await recordActivity({
      viewer,
      action: "Deleted assessment cycle",
      targetType: "cycle",
      targetId: cycle.id,
      targetLabel: cycle.nameEn,
    });
    revalidateContent("/assessment");
    return done(`"${cycle.nameEn}" deleted.`, `ลบรอบ "${cycle.nameTh}" แล้ว`);
  });
}

const expectedLevelSchema = z.object({
  jobRoleId: idSchema,
  competencyId: idSchema,
  /** 1-4, or null for "this role is not assessed on this competency" */
  level: z.union([z.coerce.number().int().min(1).max(4), z.null()]),
});

/**
 * One cell of the expected-level matrix.
 *
 * This is the screen where the framework genuinely becomes editable, and it is
 * the most consequential write in the product: a null means that career role is
 * **not assessed** on that competency, so the competency disappears from the gap
 * report of everybody who holds the role — it is never rendered as a zero. Their
 * existing scores are not deleted; they simply stop being counted, which is why
 * the result says how many of them there were.
 */
export async function setExpectedLevel(
  input: z.input<typeof expectedLevelSchema>,
): Promise<ExpectedLevelResult> {
  let viewer: Viewer;
  try {
    viewer = await assertPermission(PERMISSIONS.MANAGE_FRAMEWORK);
  } catch (err) {
    if (err instanceof NotAuthorised) {
      return fail(err.message, "คุณไม่มีสิทธิ์แก้ไขกรอบสมรรถนะ");
    }
    throw err;
  }

  const parsed = expectedLevelSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "An expected level is 1 to 4, or Not assessed.",
      "ระดับที่คาดหวังต้องเป็น 1 ถึง 4 หรือ ไม่ประเมิน",
    );
  }
  const { jobRoleId, competencyId, level } = parsed.data;

  const [jobRole, competency, rules, inRole] = await Promise.all([
    db.jobRole.findUnique({
      where: { id: jobRoleId },
      select: { id: true, name: true },
    }),
    db.competency.findUnique({
      where: { id: competencyId },
      select: { id: true, nameEn: true, nameTh: true, group: true },
    }),
    loadAssessmentRules(),
    db.employee.findMany({
      where: { jobRoleId, active: true },
      select: { id: true, positionId: true },
    }),
  ]);
  if (!jobRole) {
    return fail("That career role no longer exists.", "ไม่พบบทบาทสายอาชีพนี้แล้ว");
  }
  if (!competency) {
    return fail("That competency no longer exists.", "ไม่พบสมรรถนะนี้แล้ว");
  }

  // the level as it applies today, defaults included
  const from = expectedCell(rules, jobRoleId, competencyId);
  if (from === level) {
    return fail(
      "Nothing changed — that level is already set.",
      "ไม่มีการเปลี่ยนแปลง ระดับนี้ตั้งไว้แล้ว",
    );
  }

  // the people this cell reaches: the whole role, except that a functional
  // competency only reaches those whose position's functional set includes it
  const reached = inRole.filter(
    (e) => competency.group !== "FUNCTIONAL" || functionalSetOf(rules, e.positionId).has(competencyId),
  );
  const employeesAffected = reached.length;

  // how many of them carry a score for this competency today — the ones whose
  // gap report changes shape the moment this is saved
  const cycle = await currentCycleRow();
  const scoresOrphaned = cycle && reached.length
    ? await db.assessmentScore.count({
        where: {
          competencyId,
          assessment: { cycleId: cycle.id, subjectId: { in: reached.map((e) => e.id) } },
        },
      })
    : 0;

  await db.expectedLevel.upsert({
    where: { jobRoleId_competencyId: { jobRoleId, competencyId } },
    create: { jobRoleId, competencyId, level },
    update: { level },
  });

  await recordActivity({
    viewer,
    action:
      level === null ? "Removed competency from career role" : "Set expected level",
    targetType: "expectedLevel",
    targetId: `${jobRoleId}:${competencyId}`,
    targetLabel: `${jobRole.name} — ${competency.nameEn}`,
    detail: `${from ?? "not assessed"} → ${level ?? "not assessed"}, ${employeesAffected} employee(s)`,
  });
  // what the position expects moved: their assigned courses follow
  if (reached.length) {
    await syncCourseAssignments(reached.map((e) => e.id)).catch((err) => console.error("course assignment failed", err));
  }
  revalidateContent("/assessment", "/dashboard", "/team-profile", "/reports", "/idp");

  const outcome: ExpectedLevelOutcome = {
    jobRoleName: jobRole.name,
    competencyNameEn: competency.nameEn,
    competencyNameTh: competency.nameTh,
    from,
    to: level,
    employeesAffected,
    scoresOrphaned,
  };

  if (level === null) {
    return {
      ok: true,
      message: msg(
        `${jobRole.name} is no longer assessed on "${competency.nameEn}". It disappears from ${employeesAffected} people's gap report${scoresOrphaned ? `, and ${scoresOrphaned} existing score(s) stop being counted` : ""}.`,
        `บทบาท ${jobRole.name} จะไม่ถูกประเมินสมรรถนะ "${competency.nameTh ?? competency.nameEn}" อีกต่อไป จะหายไปจากรายงานช่องว่างของพนักงาน ${employeesAffected} คน${scoresOrphaned ? ` และคะแนนเดิม ${scoresOrphaned} รายการจะไม่ถูกนำมาคิด` : ""}`,
      ),
      outcome,
    };
  }

  return {
    ok: true,
    message: msg(
      from === null
        ? `${jobRole.name} is now assessed on "${competency.nameEn}" at level ${level}. ${employeesAffected} people gain a competency they had not been measured on.`
        : `${jobRole.name} now expects level ${level} on "${competency.nameEn}" (was ${from}). ${employeesAffected} people's gaps are recalculated.`,
      from === null
        ? `บทบาท ${jobRole.name} จะถูกประเมินสมรรถนะ "${competency.nameTh ?? competency.nameEn}" ที่ระดับ ${level} พนักงาน ${employeesAffected} คนจะมีสมรรถนะเพิ่มขึ้นหนึ่งรายการ`
        : `บทบาท ${jobRole.name} คาดหวังระดับ ${level} ในสมรรถนะ "${competency.nameTh ?? competency.nameEn}" (เดิม ${from}) ระบบจะคำนวณช่องว่างของพนักงาน ${employeesAffected} คนใหม่`,
    ),
    outcome,
  };
}
