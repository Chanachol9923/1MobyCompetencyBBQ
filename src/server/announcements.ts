"use server";

import { cache } from "react";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { PinnedBadge } from "@/components/profile/BadgeMedal";
import { effectiveChannel } from "@/lib/delivery";
import { PERMISSIONS } from "@/lib/permissions";
import {
  assertPermission,
  assertViewer,
  recordActivity,
  type Viewer,
} from "@/server/session";
import type {
  ActionResult,
  AdminAnnouncementRow,
  AudienceOptions,
  Audience,
  NotificationFeed,
  NotificationRow,
  NotificationRuleRow,
} from "@/components/announcements/types";

/**
 * Announcements and the notification bell, against the database.
 *
 * Every export in this file is a server action, so every one of them starts
 * with a guard and resolves *who is asking* from the session. Nothing here
 * takes an employee id from the caller: an announcement id is checked against
 * the same audience filter the list uses, so a client that guesses an id of an
 * announcement addressed to someone else gets nothing back.
 */

/* ------------------------------------------------------------------ scope */

type Scope = {
  employeeId: string | null;
  departmentId: string | null;
  divisionId: string | null;
  jobRoleId: string | null;
};

const EMPTY_SCOPE: Scope = {
  employeeId: null,
  departmentId: null,
  divisionId: null,
  jobRoleId: null,
};

/**
 * The four things an announcement can be addressed to. Request-cached, so a
 * page that lists and then reads costs one lookup, not two.
 */
const scopeFor = cache(async (viewer: Viewer): Promise<Scope> => {
  if (!viewer.employeeId) return EMPTY_SCOPE;
  const employee = await db.employee.findUnique({
    where: { id: viewer.employeeId },
    select: { id: true, departmentId: true, divisionId: true, jobRoleId: true },
  });
  if (!employee) return EMPTY_SCOPE;
  return {
    employeeId: employee.id,
    departmentId: employee.departmentId,
    divisionId: employee.divisionId,
    jobRoleId: employee.jobRoleId,
  };
});

/**
 * "Published, and addressed to me." Expressed as SQL rather than filtered in
 * the browser, because the rows a person may not see must never leave the
 * server in the first place.
 */
function visibleWhere(scope: Scope): Prisma.AnnouncementWhereInput {
  const addressedToMe: Prisma.AnnouncementWhereInput[] = [{ audience: "ALL" }];
  if (scope.employeeId) {
    addressedToMe.push({ audience: "PERSON", audienceRef: scope.employeeId });
  }
  if (scope.departmentId) {
    addressedToMe.push({ audience: "DEPARTMENT", audienceRef: scope.departmentId });
  }
  if (scope.divisionId) {
    addressedToMe.push({ audience: "DIVISION", audienceRef: scope.divisionId });
  }
  if (scope.jobRoleId) {
    addressedToMe.push({ audience: "JOB_ROLE", audienceRef: scope.jobRoleId });
  }
  return {
    status: "PUBLISHED",
    publishedAt: { not: null, lte: new Date() },
    OR: addressedToMe,
  };
}

/* ------------------------------------------------------- audience labels */

type Labelled = { audience: Audience; audienceRef: string | null };

/**
 * Resolves "DEPARTMENT / cuid" into a name for a whole page of rows: at most
 * four extra queries whatever the row count, never one per row.
 */
async function audienceLabels(rows: Labelled[]): Promise<Map<string, string>> {
  const byKind: Record<Audience, Set<string>> = {
    ALL: new Set(),
    DEPARTMENT: new Set(),
    DIVISION: new Set(),
    JOB_ROLE: new Set(),
    PERSON: new Set(),
  };
  for (const row of rows) {
    if (row.audience !== "ALL" && row.audienceRef) {
      byKind[row.audience].add(row.audienceRef);
    }
  }

  const out = new Map<string, string>();
  const [departments, divisions, jobRoles, employees] = await Promise.all([
    byKind.DEPARTMENT.size
      ? db.department.findMany({
          where: { id: { in: [...byKind.DEPARTMENT] } },
          select: { id: true, name: true },
        })
      : [],
    byKind.DIVISION.size
      ? db.division.findMany({
          where: { id: { in: [...byKind.DIVISION] } },
          select: { id: true, name: true },
        })
      : [],
    byKind.JOB_ROLE.size
      ? db.jobRole.findMany({
          where: { id: { in: [...byKind.JOB_ROLE] } },
          select: { id: true, name: true },
        })
      : [],
    byKind.PERSON.size
      ? db.employee.findMany({
          where: { id: { in: [...byKind.PERSON] } },
          select: { id: true, name: true },
        })
      : [],
  ]);

  for (const d of departments) out.set(`DEPARTMENT:${d.id}`, d.name);
  for (const d of divisions) out.set(`DIVISION:${d.id}`, d.name);
  for (const r of jobRoles) out.set(`JOB_ROLE:${r.id}`, r.name);
  for (const e of employees) out.set(`PERSON:${e.id}`, e.name);
  return out;
}

const labelOf = (labels: Map<string, string>, row: Labelled) =>
  row.audience === "ALL" || !row.audienceRef
    ? null
    : (labels.get(`${row.audience}:${row.audienceRef}`) ?? null);

/* ------------------------------------------------------ notifications (1) */

/**
 * A viewer's inbox: what was sent to their staff record and what was sent to
 * their account. Administrators without a staff record still get the latter.
 */
function myInbox(viewer: { userId: string; employeeId: string | null }) {
  return viewer.employeeId
    ? { OR: [{ employeeId: viewer.employeeId }, { userId: viewer.userId }] }
    : { userId: viewer.userId };
}

/** Both were titled this way before their address said what they are. */
const BADGE_TITLE = "You earned a badge — ";
const CERTIFICATE_TITLES = ["Certificate issued — ", "Learning path complete — "];

const badgeKeyIn = (href: string | null) =>
  href?.startsWith("/badges?") ? new URL(href, "http://x").searchParams.get("badge") : null;

/** The badge each notification is about, by the notification's id. */
async function badgesIn(rows: { id: string; kind: string; titleEn: string; href: string | null }[]) {
  const asked = rows.flatMap((n) => {
    if (n.kind !== "REWARD" || !n.titleEn.startsWith(BADGE_TITLE)) return [];
    return [{ id: n.id, key: badgeKeyIn(n.href), name: n.titleEn.slice(BADGE_TITLE.length) }];
  });
  const found = new Map<string, PinnedBadge>();
  if (!asked.length) return found;
  const badges = await db.badge.findMany({
    where: {
      OR: [
        { key: { in: asked.flatMap((a) => a.key ?? []) } },
        { nameEn: { in: asked.map((a) => a.name) } },
      ],
    },
    select: { key: true, nameEn: true, nameTh: true, tone: true, icon: true, design: true },
  });
  for (const a of asked) {
    const badge = badges.find((b) => b.key === a.key) ?? badges.find((b) => b.nameEn === a.name);
    if (badge) found.set(a.id, badge);
  }
  return found;
}

/** An announcement's own id in the inbox, told apart from a notification's. */
const ANNOUNCEMENT_ID = "announcement:";
const announcementHref = (id: string) => `/announcements/${id}`;

/**
 * Announcements are read from their own table, not from the copy sent out when
 * they were published: someone who joined later still gets them, an edit shows
 * at once, and one taken back is gone. So the sent copies are left out here and
 * only say when it arrived and whether it was opened.
 */
const notAnAnnouncement: Prisma.NotificationWhereInput = {
  NOT: { kind: "ANNOUNCEMENT", href: { startsWith: announcementHref("") } },
};

async function myAnnouncements(viewer: Viewer): Promise<NotificationRow[]> {
  const scope = await scopeFor(viewer);
  const rows = await db.announcement.findMany({
    where: visibleWhere(scope),
    orderBy: { publishedAt: "desc" },
    take: 100,
    select: {
      id: true,
      titleEn: true,
      titleTh: true,
      bodyEn: true,
      bodyTh: true,
      audience: true,
      audienceRef: true,
      channel: true,
      pinned: true,
      publishedAt: true,
      reads: {
        where: { employeeId: scope.employeeId ?? "" },
        select: { announcementId: true },
      },
    },
  });
  if (!rows.length) return [];
  const [labels, sent] = await Promise.all([
    audienceLabels(rows),
    db.notification.findMany({
      where: {
        ...myInbox(viewer),
        kind: "ANNOUNCEMENT",
        href: { in: rows.map((a) => announcementHref(a.id)) },
      },
      orderBy: { createdAt: "asc" },
      select: { href: true, readAt: true, createdAt: true },
    }),
  ]);
  return rows.map((a) => {
    const copies = sent.filter((n) => n.href === announcementHref(a.id));
    const arrived = copies.at(-1)?.createdAt ?? a.publishedAt!;
    return {
      id: ANNOUNCEMENT_ID + a.id,
      kind: "ANNOUNCEMENT",
      channel: a.channel,
      titleEn: a.titleEn,
      titleTh: a.titleTh,
      bodyEn: a.bodyEn,
      bodyTh: a.bodyTh,
      href: null,
      badge: null,
      certificate: false,
      announcement: { audience: a.audience, audienceLabel: labelOf(labels, a), pinned: a.pinned },
      // an account with no staff record has nowhere to keep a read receipt
      read: !scope.employeeId || a.reads.length > 0 || copies.some((n) => n.readAt !== null),
      createdAt: arrived.toISOString(),
    };
  });
}

/**
 * The bell. The look taken every minute brings the latest 30; opening the list
 * asks for `all`, so its categories can be filtered in the browser at once.
 */
export async function listMyNotifications({ all = false } = {}): Promise<NotificationFeed> {
  const viewer = await assertViewer();
  await releaseDueAnnouncements();
  const mine: Prisma.NotificationWhereInput = { AND: [myInbox(viewer), notAnAnnouncement] };
  const take = all ? 300 : 30;

  const [rows, unreadRows, announcements] = await Promise.all([
    db.notification.findMany({
      where: mine,
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        kind: true,
        channel: true,
        titleEn: true,
        titleTh: true,
        bodyEn: true,
        bodyTh: true,
        href: true,
        readAt: true,
        createdAt: true,
      },
    }),
    db.notification.groupBy({
      by: ["kind"],
      where: { AND: [mine, { readAt: null }] },
      _count: { _all: true },
    }),
    myAnnouncements(viewer),
  ]);
  const badges = await badgesIn(rows);

  const unread: NotificationFeed["unread"] = {};
  for (const g of unreadRows) unread[g.kind] = g._count._all;
  const unreadNews = announcements.filter((a) => !a.read).length;
  if (unreadNews) unread.ANNOUNCEMENT = (unread.ANNOUNCEMENT ?? 0) + unreadNews;

  const items: NotificationRow[] = rows.map((n) => ({
    id: n.id,
    kind: n.kind,
    channel: n.channel,
    titleEn: n.titleEn,
    titleTh: n.titleTh,
    bodyEn: n.bodyEn,
    bodyTh: n.bodyTh,
    href: n.href,
    badge: badges.get(n.id) ?? null,
    certificate: CERTIFICATE_TITLES.some((t) => n.titleEn.startsWith(t)),
    announcement: null,
    read: n.readAt !== null,
    createdAt: n.createdAt.toISOString(),
  }));
  const merged = [...items, ...announcements].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { items: all ? merged : merged.slice(0, take), unread };
}

const UNKNOWN: ActionResult = {
  ok: false,
  errorEn: "Unknown notification.",
  errorTh: "ไม่พบการแจ้งเตือนนี้",
};

export async function markNotificationRead(id: string): Promise<ActionResult> {
  const viewer = await assertViewer();
  if (typeof id !== "string" || !id) return UNKNOWN;
  if (id.startsWith(ANNOUNCEMENT_ID)) {
    const announcementId = id.slice(ANNOUNCEMENT_ID.length);
    const scope = await scopeFor(viewer);
    // the id comes from the browser, so it is checked against the audience
    const visible = await db.announcement.findFirst({
      where: { AND: [{ id: announcementId }, visibleWhere(scope)] },
      select: { id: true },
    });
    if (!visible) return UNKNOWN;
    await receipt(viewer, scope.employeeId, [announcementId]);
    return { ok: true, data: null };
  }
  // scoped to the viewer's inbox, so an id belonging to someone else updates nothing
  const res = await db.notification.updateMany({
    where: { id, ...myInbox(viewer), readAt: null },
    data: { readAt: new Date() },
  });
  if (res.count > 0) revalidatePath("/", "layout");
  return { ok: true, data: null };
}

/** Records that this viewer has read these announcements. Idempotent. */
async function receipt(viewer: Viewer, employeeId: string | null, ids: string[]) {
  if (!employeeId || !ids.length) return;
  await db.announcementRead.createMany({
    data: ids.map((announcementId) => ({ announcementId, employeeId })),
    skipDuplicates: true,
  });
  await db.notification.updateMany({
    where: { ...myInbox(viewer), readAt: null, href: { in: ids.map(announcementHref) } },
    data: { readAt: new Date() },
  });
  revalidatePath("/admin/announcement");
}

export async function markAllNotificationsRead(): Promise<ActionResult> {
  const viewer = await assertViewer();
  const unreadNews = (await myAnnouncements(viewer)).filter((a) => !a.read);
  const scope = await scopeFor(viewer);
  await receipt(viewer, scope.employeeId, unreadNews.map((a) => a.id.slice(ANNOUNCEMENT_ID.length)));
  // one statement for the whole inbox
  await db.notification.updateMany({
    where: { ...myInbox(viewer), readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}

/* -------------------------------------------------------------- admin (2) */

const AUDIENCES = ["ALL", "DEPARTMENT", "DIVISION", "JOB_ROLE", "PERSON"] as const;
const CHANNELS = ["IN_APP", "EMAIL", "BOTH"] as const;

const draftFields = z.object({
  titleEn: z.string().trim().min(1).max(200),
  titleTh: z.string().trim().max(200).nullable().default(null),
  bodyEn: z.string().trim().min(1).max(8000),
  bodyTh: z.string().trim().max(8000).nullable().default(null),
  audience: z.enum(AUDIENCES),
  audienceRef: z.string().trim().nullable().default(null),
  // without a mailer an email channel would promise what never happens
  channel: z.enum(CHANNELS).transform(effectiveChannel),
  pinned: z.boolean().default(false),
  /** value of a datetime-local input; ignored when publishNow is true */
  publishAt: z.string().trim().nullable().default(null),
  publishNow: z.boolean().default(false),
});

/** A narrowed audience without a target would silently broadcast. */
const targetted = (d: { audience: Audience; audienceRef: string | null }) =>
  d.audience === "ALL" || Boolean(d.audienceRef);

const draftSchema = draftFields.refine(targetted, { message: "audienceRef" });
const updateSchema = draftFields
  .extend({ id: z.string().trim().min(1) })
  .refine(targetted, { message: "audienceRef" });

type Draft = z.infer<typeof draftFields>;

const invalid = (errorEn: string, errorTh: string): ActionResult<never> => ({
  ok: false,
  errorEn,
  errorTh,
});

const BAD_INPUT = invalid(
  "Title and message are required, and a narrowed audience needs a target.",
  "ต้องกรอกหัวข้อและข้อความ และหากเลือกกลุ่มผู้รับแบบเจาะจงต้องระบุเป้าหมายด้วย",
);

/** Confirms the audience target actually exists before it is stored. */
async function audienceExists(audience: Audience, ref: string | null): Promise<boolean> {
  if (audience === "ALL") return true;
  if (!ref) return false;
  const count =
    audience === "DEPARTMENT"
      ? await db.department.count({ where: { id: ref } })
      : audience === "DIVISION"
        ? await db.division.count({ where: { id: ref } })
        : audience === "JOB_ROLE"
          ? await db.jobRole.count({ where: { id: ref } })
          : await db.employee.count({ where: { id: ref } });
  return count > 0;
}

/** Everyone an announcement is addressed to, as ids, in one query. */
async function audienceEmployeeIds(
  audience: Audience,
  ref: string | null,
): Promise<string[]> {
  if (audience !== "ALL" && !ref) return [];
  const where: Prisma.EmployeeWhereInput = { active: true };
  if (audience === "DEPARTMENT") where.departmentId = ref!;
  else if (audience === "DIVISION") where.divisionId = ref!;
  else if (audience === "JOB_ROLE") where.jobRoleId = ref!;
  else if (audience === "PERSON") where.id = ref!;
  const rows = await db.employee.findMany({ where, select: { id: true } });
  return rows.map((r) => r.id);
}

type Publishable = {
  id: string;
  titleEn: string;
  titleTh: string | null;
  bodyEn: string;
  bodyTh: string | null;
  audience: Audience;
  audienceRef: string | null;
  channel: "IN_APP" | "EMAIL" | "BOTH";
};

/**
 * The fan-out. One `createMany` for the whole audience — a loop of inserts is
 * what makes an announcement to 22 people 22 round trips.
 */
async function fanOut(a: Publishable): Promise<number> {
  const ids = await audienceEmployeeIds(a.audience, a.audienceRef);
  if (ids.length === 0) return 0;
  const excerpt = (s: string | null) =>
    s === null ? null : s.length > 240 ? `${s.slice(0, 237)}…` : s;
  await db.notification.createMany({
    data: ids.map((employeeId) => ({
      employeeId,
      kind: "ANNOUNCEMENT" as const,
      channel: a.channel,
      titleEn: a.titleEn,
      titleTh: a.titleTh,
      bodyEn: excerpt(a.bodyEn),
      bodyTh: excerpt(a.bodyTh),
      // which announcement this is the copy of; the inbox joins them by it
      href: announcementHref(a.id),
    })),
  });
  return ids.length;
}

/**
 * Scheduled announcements go out on their own. There is no background job:
 * whenever someone's bell looks for news or the manage screen opens, anything
 * whose publish time has passed is published and its notifications sent. The
 * status flip is conditional, so two requests arriving together cannot both
 * win and notify everyone twice.
 */
async function releaseDueAnnouncements(): Promise<void> {
  const due = await db.announcement.findMany({
    where: { status: "DRAFT", publishAt: { not: null, lte: new Date() } },
    select: {
      id: true,
      publishAt: true,
      titleEn: true,
      titleTh: true,
      bodyEn: true,
      bodyTh: true,
      audience: true,
      audienceRef: true,
      channel: true,
    },
  });
  for (const row of due) {
    const claimed = await db.announcement.updateMany({
      where: { id: row.id, status: "DRAFT", publishAt: row.publishAt },
      data: { status: "PUBLISHED", publishedAt: row.publishAt, publishAt: null },
    });
    if (claimed.count !== 1) continue;
    const notified = await fanOut(row);
    await recordActivity({
      viewer: null,
      action: "Published announcement",
      targetType: "announcement",
      targetId: row.id,
      targetLabel: row.titleEn,
      detail: `scheduled · ${row.audience} · ${row.channel} · notified ${notified}`,
    });
  }
}

function revalidateAnnouncements() {
  revalidatePath("/admin/announcement");
  // the bell lives in the shell
  revalidatePath("/", "layout");
}

/** Scheduled means "in the future": everything else publishes immediately. */
function scheduleOf(draft: Draft): { publishAt: Date | null; publish: boolean } {
  if (draft.publishNow) return { publishAt: null, publish: true };
  if (!draft.publishAt?.trim()) return { publishAt: null, publish: false };
  const when = new Date(draft.publishAt);
  if (Number.isNaN(when.getTime())) return { publishAt: null, publish: false };
  return { publishAt: when, publish: when.getTime() <= Date.now() };
}

export async function listAnnouncementsForAdmin(): Promise<AdminAnnouncementRow[]> {
  await assertPermission(PERMISSIONS.SEND_ANNOUNCEMENTS);
  await releaseDueAnnouncements();
  const rows = await db.announcement.findMany({
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      titleEn: true,
      titleTh: true,
      bodyEn: true,
      bodyTh: true,
      audience: true,
      audienceRef: true,
      channel: true,
      status: true,
      pinned: true,
      publishAt: true,
      publishedAt: true,
      createdAt: true,
      _count: { select: { reads: true } },
    },
  });
  const labels = await audienceLabels(rows);
  return rows.map((row) => ({
    id: row.id,
    titleEn: row.titleEn,
    titleTh: row.titleTh,
    bodyEn: row.bodyEn,
    bodyTh: row.bodyTh,
    audience: row.audience,
    audienceRef: row.audienceRef,
    audienceLabel: labelOf(labels, row),
    channel: row.channel,
    status: row.status,
    pinned: row.pinned,
    publishAt: row.publishAt?.toISOString() ?? null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    readCount: row._count.reads,
  }));
}

/** The real org structure, for the audience picker. */
export async function getAudienceOptions(): Promise<AudienceOptions> {
  await assertPermission(PERMISSIONS.SEND_ANNOUNCEMENTS);
  const [departments, divisions, jobRoles, employees] = await Promise.all([
    db.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.division.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, department: { select: { name: true } } },
    }),
    db.jobRole.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, level: true },
    }),
    db.employee.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
  ]);
  return {
    departments,
    divisions: divisions.map((d) => ({
      id: d.id,
      name: d.name,
      departmentName: d.department.name,
    })),
    jobRoles,
    employees,
  };
}

/** Read-only for now: the rules are seeded, editing them is a later screen. */
export async function listNotificationRules(): Promise<NotificationRuleRow[]> {
  await assertPermission(PERMISSIONS.SEND_ANNOUNCEMENTS);
  return db.notificationRule.findMany({
    orderBy: { key: "asc" },
    select: { id: true, key: true, nameEn: true, nameTh: true, channel: true, enabled: true },
  });
}

export async function createAnnouncement(
  input: unknown,
): Promise<ActionResult<{ id: string; published: boolean; notified: number }>> {
  const viewer = await assertPermission(PERMISSIONS.SEND_ANNOUNCEMENTS);
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) return BAD_INPUT;
  const draft = parsed.data;
  const ref = draft.audience === "ALL" ? null : draft.audienceRef;
  if (!(await audienceExists(draft.audience, ref))) {
    return invalid("That audience no longer exists.", "ไม่พบกลุ่มผู้รับที่เลือก");
  }

  const { publishAt, publish } = scheduleOf(draft);
  const created = await db.announcement.create({
    data: {
      titleEn: draft.titleEn,
      titleTh: draft.titleTh || null,
      bodyEn: draft.bodyEn,
      bodyTh: draft.bodyTh || null,
      audience: draft.audience,
      audienceRef: ref,
      channel: draft.channel,
      pinned: draft.pinned,
      // a future publishAt keeps the row a draft and notifies nobody
      status: publish ? "PUBLISHED" : "DRAFT",
      publishAt,
      publishedAt: publish ? new Date() : null,
      createdById: viewer.employeeId,
    },
    select: { id: true },
  });

  const notified = publish
    ? await fanOut({
        id: created.id,
        titleEn: draft.titleEn,
        titleTh: draft.titleTh || null,
        bodyEn: draft.bodyEn,
        bodyTh: draft.bodyTh || null,
        audience: draft.audience,
        audienceRef: ref,
        channel: draft.channel,
      })
    : 0;

  await recordActivity({
    viewer,
    action: publish ? "Published announcement" : "Created announcement draft",
    targetType: "announcement",
    targetId: created.id,
    targetLabel: draft.titleEn,
    detail: publish
      ? `${draft.audience} · ${draft.channel} · notified ${notified}`
      : `${draft.audience} · ${draft.channel} · ${publishAt ? `scheduled ${publishAt.toISOString()}` : "draft"}`,
  });
  revalidateAnnouncements();
  return { ok: true, data: { id: created.id, published: publish, notified } };
}

export async function updateAnnouncement(
  input: unknown,
): Promise<ActionResult<{ id: string; published: boolean; notified: number }>> {
  const viewer = await assertPermission(PERMISSIONS.SEND_ANNOUNCEMENTS);
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return BAD_INPUT;
  const draft = parsed.data;

  const existing = await db.announcement.findUnique({
    where: { id: draft.id },
    select: { id: true, status: true, publishedAt: true },
  });
  if (!existing) {
    return invalid("That announcement no longer exists.", "ไม่พบประกาศนี้แล้ว");
  }
  const ref = draft.audience === "ALL" ? null : draft.audienceRef;
  if (!(await audienceExists(draft.audience, ref))) {
    return invalid("That audience no longer exists.", "ไม่พบกลุ่มผู้รับที่เลือก");
  }

  const wasPublished = existing.status === "PUBLISHED";
  const { publishAt, publish } = scheduleOf(draft);
  // editing a published announcement never re-notifies; only the transition does
  const nowPublished = wasPublished || publish;

  await db.announcement.update({
    where: { id: draft.id },
    data: {
      titleEn: draft.titleEn,
      titleTh: draft.titleTh || null,
      bodyEn: draft.bodyEn,
      bodyTh: draft.bodyTh || null,
      audience: draft.audience,
      audienceRef: ref,
      channel: draft.channel,
      pinned: draft.pinned,
      status: nowPublished ? "PUBLISHED" : "DRAFT",
      publishAt,
      publishedAt: nowPublished ? (existing.publishedAt ?? new Date()) : null,
    },
  });

  const notified =
    !wasPublished && publish
      ? await fanOut({
          id: draft.id,
          titleEn: draft.titleEn,
          titleTh: draft.titleTh || null,
          bodyEn: draft.bodyEn,
          bodyTh: draft.bodyTh || null,
          audience: draft.audience,
          audienceRef: ref,
          channel: draft.channel,
        })
      : 0;

  await recordActivity({
    viewer,
    action:
      !wasPublished && publish ? "Published announcement" : "Updated announcement",
    targetType: "announcement",
    targetId: draft.id,
    targetLabel: draft.titleEn,
    detail: `${draft.audience} · ${draft.channel}${notified ? ` · notified ${notified}` : ""}`,
  });
  revalidateAnnouncements();
  return { ok: true, data: { id: draft.id, published: nowPublished, notified } };
}

/** Publishes a draft right now, which is what fans the notifications out. */
export async function publishAnnouncementNow(
  id: string,
): Promise<ActionResult<{ notified: number }>> {
  const viewer = await assertPermission(PERMISSIONS.SEND_ANNOUNCEMENTS);
  if (typeof id !== "string" || !id) {
    return invalid("Unknown announcement.", "ไม่พบประกาศนี้");
  }
  const row = await db.announcement.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      titleEn: true,
      titleTh: true,
      bodyEn: true,
      bodyTh: true,
      audience: true,
      audienceRef: true,
      channel: true,
    },
  });
  if (!row) return invalid("Unknown announcement.", "ไม่พบประกาศนี้");
  if (row.status === "PUBLISHED") {
    return invalid("That announcement is already published.", "ประกาศนี้เผยแพร่ไปแล้ว");
  }

  await db.announcement.update({
    where: { id },
    data: { status: "PUBLISHED", publishedAt: new Date(), publishAt: null },
  });
  const notified = await fanOut(row);

  await recordActivity({
    viewer,
    action: "Published announcement",
    targetType: "announcement",
    targetId: id,
    targetLabel: row.titleEn,
    detail: `${row.audience} · ${row.channel} · notified ${notified}`,
  });
  revalidateAnnouncements();
  return { ok: true, data: { notified } };
}

/** Takes it back: it is gone from everyone's notifications. */
export async function unpublishAnnouncement(id: string): Promise<ActionResult> {
  const viewer = await assertPermission(PERMISSIONS.SEND_ANNOUNCEMENTS);
  if (typeof id !== "string" || !id) {
    return invalid("Unknown announcement.", "ไม่พบประกาศนี้");
  }
  const row = await db.announcement.findUnique({
    where: { id },
    select: { id: true, titleEn: true, status: true },
  });
  if (!row) return invalid("Unknown announcement.", "ไม่พบประกาศนี้");
  if (row.status !== "PUBLISHED") {
    return invalid("That announcement is not published.", "ประกาศนี้ยังไม่ได้เผยแพร่");
  }

  await db.announcement.update({
    where: { id },
    data: { status: "DRAFT", publishedAt: null },
  });
  await recordActivity({
    viewer,
    action: "Unpublished announcement",
    targetType: "announcement",
    targetId: id,
    targetLabel: row.titleEn,
  });
  revalidateAnnouncements();
  return { ok: true, data: null };
}

export async function setAnnouncementPinned(
  id: string,
  pinned: boolean,
): Promise<ActionResult> {
  const viewer = await assertPermission(PERMISSIONS.SEND_ANNOUNCEMENTS);
  if (typeof id !== "string" || !id || typeof pinned !== "boolean") {
    return invalid("Unknown announcement.", "ไม่พบประกาศนี้");
  }
  const row = await db.announcement.findUnique({
    where: { id },
    select: { id: true, titleEn: true },
  });
  if (!row) return invalid("Unknown announcement.", "ไม่พบประกาศนี้");

  await db.announcement.update({ where: { id }, data: { pinned } });
  await recordActivity({
    viewer,
    action: pinned ? "Pinned announcement" : "Unpinned announcement",
    targetType: "announcement",
    targetId: id,
    targetLabel: row.titleEn,
  });
  revalidateAnnouncements();
  return { ok: true, data: null };
}

export async function deleteAnnouncement(id: string): Promise<ActionResult> {
  const viewer = await assertPermission(PERMISSIONS.SEND_ANNOUNCEMENTS);
  if (typeof id !== "string" || !id) {
    return invalid("Unknown announcement.", "ไม่พบประกาศนี้");
  }
  const row = await db.announcement.findUnique({
    where: { id },
    select: { id: true, titleEn: true },
  });
  if (!row) return invalid("Unknown announcement.", "ไม่พบประกาศนี้");

  // reads cascade with the announcement; the sent copies stay as a record, but
  // the inbox shows an announcement only while it exists
  await db.announcement.delete({ where: { id } });
  await recordActivity({
    viewer,
    action: "Deleted announcement",
    targetType: "announcement",
    targetId: id,
    targetLabel: row.titleEn,
  });
  revalidateAnnouncements();
  return { ok: true, data: null };
}
