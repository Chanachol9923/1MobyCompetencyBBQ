import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import type { PinnedBadge } from "@/components/profile/BadgeMedal";
import { db } from "@/lib/db";
import { can, type PermissionKey } from "@/lib/permissions";
import { getGod } from "@/server/god";

/**
 * Authorisation lives here, next to the data, because that is the only place it
 * cannot be bypassed. Middleware answers "signed in?"; everything below answers
 * "allowed to see or change *this*?".
 */

export type Viewer = {
  userId: string;
  email: string;
  name: string;
  image: string | null;
  status: "PENDING" | "ACTIVE" | "SUSPENDED";
  roleKey: string | null;
  roleName: string | null;
  roleNameTh: string | null;
  permissions: string[];
  /** null for an account with no staff record, such as the HROD administrator */
  employeeId: string | null;
  employeeName: string | null;
  jobRoleName: string | null;
  /** career level of the job role, e.g. "Level 3: Supervise" */
  level: string | null;
  /** the three places beside their name; null where nothing is pinned */
  pins: (PinnedBadge | null)[];
  /** ids this viewer directly manages */
  reportIds: string[];
  /** the dev account is behind this, and whether it stands in for this person (see `server/god.ts`) */
  god: { as: boolean } | null;
  /** set while an administrator's request to set a new password is open */
  resetPendingUntil: string | null;
};

/** What has to be read of `Employee.badgePins` to draw them. */
export const PIN_SELECT = {
  select: {
    slot: true,
    badge: { select: { key: true, nameEn: true, nameTh: true, tone: true, icon: true, design: true, active: true } },
  },
} as const;

/**
 * The three places, filled where something is pinned. A badge an administrator
 * has since switched off is not shown anywhere.
 */
export function pinsOf(
  rows: { slot: number; badge: PinnedBadge & { active: boolean } }[] | undefined,
): (PinnedBadge | null)[] {
  return [1, 2, 3].map((slot) => {
    const badge = rows?.find((r) => r.slot === slot)?.badge;
    if (!badge?.active) return null;
    return { key: badge.key, nameEn: badge.nameEn, nameTh: badge.nameTh, tone: badge.tone, icon: badge.icon };
  });
}

/** Cached per request, so ten components asking costs one query. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;

  // the dev account may stand in for anybody; nobody else has a `god`
  const god = await getGod();
  const user = await db.user.findUnique({
    where: { id: god?.as ?? session.user.id },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      status: true,
      passwordSetAt: true,
      accessTokens: {
        where: { purpose: "RESET", usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { expiresAt: true },
      },
      role: {
        select: {
          key: true,
          nameEn: true,
          nameTh: true,
          permissions: { select: { permission: { select: { key: true } } } },
        },
      },
      employee: {
        select: {
          id: true,
          name: true,
          jobRole: { select: { name: true, level: true } },
          badgePins: PIN_SELECT,
          reports: { select: { id: true } },
        },
      },
    },
  });
  if (!user) return null;

  // A password set after this session opened — the person reset it, or an
  // administrator's reset link was used — retires every older session.
  if (
    !god &&
    user.passwordSetAt &&
    session.user.authAt &&
    user.passwordSetAt.getTime() > session.user.authAt + 1000
  ) {
    return null;
  }

  return {
    userId: user.id,
    email: user.email,
    name: user.employee?.name ?? user.name ?? user.email,
    image: user.image,
    status: user.status,
    roleKey: user.role?.key ?? null,
    roleName: user.role?.nameEn ?? null,
    roleNameTh: user.role?.nameTh ?? null,
    permissions: user.role?.permissions.map((p) => p.permission.key) ?? [],
    employeeId: user.employee?.id ?? null,
    employeeName: user.employee?.name ?? null,
    jobRoleName: user.employee?.jobRole.name ?? null,
    level: user.employee?.jobRole.level ?? null,
    pins: pinsOf(user.employee?.badgePins),
    reportIds: user.employee?.reports.map((r) => r.id) ?? [],
    god: god ? { as: user.id !== session.user.id } : null,
    resetPendingUntil: user.accessTokens[0]?.expiresAt.toISOString() ?? null,
  };
});

/** For pages. Sends anyone without a session to the login screen. */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.status === "SUSPENDED") redirect("/login?error=suspended");
  return viewer;
}

/** A viewer who has been linked to a staff record and can use the product. */
export async function requireEmployee(): Promise<Viewer & { employeeId: string }> {
  const viewer = await requireViewer();
  if (!viewer.employeeId || viewer.status !== "ACTIVE") redirect("/pending");
  return viewer as Viewer & { employeeId: string };
}

export async function requirePermission(
  key: PermissionKey,
): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!can(viewer.permissions, key)) redirect("/forbidden");
  return viewer;
}

/* --------------------------------------------------------- action guards */

export class NotAuthorised extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
    this.name = "NotAuthorised";
  }
}

/**
 * For server actions, which must throw rather than redirect so the caller can
 * show the error in place.
 */
export async function assertViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new NotAuthorised("You are not signed in.");
  if (viewer.status === "SUSPENDED") throw new NotAuthorised("Your account is suspended.");
  return viewer;
}

export async function assertPermission(key: PermissionKey): Promise<Viewer> {
  const viewer = await assertViewer();
  if (!can(viewer.permissions, key)) throw new NotAuthorised();
  return viewer;
}

export async function assertEmployee(): Promise<Viewer & { employeeId: string }> {
  const viewer = await assertViewer();
  if (!viewer.employeeId) {
    throw new NotAuthorised("Your account is not linked to an employee record yet.");
  }
  return viewer as Viewer & { employeeId: string };
}

/**
 * Whether this viewer may look at a particular person's result.
 * Own record, a direct report, or a company-wide permission.
 */
export function canSeeEmployee(viewer: Viewer, employeeId: string): boolean {
  if (viewer.employeeId === employeeId) return true;
  if (can(viewer.permissions, "see_company_report")) return true;
  if (can(viewer.permissions, "see_team_result") && viewer.reportIds.includes(employeeId)) {
    return true;
  }
  return false;
}

export async function assertCanSeeEmployee(employeeId: string): Promise<Viewer> {
  const viewer = await assertViewer();
  if (!canSeeEmployee(viewer, employeeId)) throw new NotAuthorised();
  return viewer;
}

/** Only the person's own manager may review or set goals for them. */
export async function assertManagerOf(employeeId: string): Promise<Viewer> {
  const viewer = await assertViewer();
  if (!viewer.reportIds.includes(employeeId)) {
    throw new NotAuthorised("Only this person's manager can do that.");
  }
  return viewer;
}

/**
 * The viewer stands above this person somewhere in the org chart: their
 * manager, their manager's manager, and so on (owner, 2026-12-19: a manager
 * keeps notes on their reports' people too).
 */
export async function assertAboveOf(employeeId: string): Promise<Viewer> {
  const viewer = await assertViewer();
  if (viewer.reportIds.includes(employeeId)) return viewer;
  let at: string | null = employeeId;
  for (let i = 0; at && i < 12; i++) {
    const row: { managerId: string | null } | null = await db.employee.findUnique({ where: { id: at }, select: { managerId: true } });
    at = row?.managerId ?? null;
    if (at && at === viewer.employeeId) return viewer;
  }
  throw new NotAuthorised("Only someone above this person can do that.");
}

/* ------------------------------------------------------------ audit trail */

export async function recordActivity(input: {
  viewer: Viewer | null;
  action: string;
  targetType?: string;
  targetId?: string;
  targetLabel?: string;
  detail?: string;
}) {
  await db.activityLog.create({
    data: {
      actorId: input.viewer?.userId ?? null,
      actorLabel: input.viewer?.name ?? "system",
      action: input.action,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      targetLabel: input.targetLabel ?? null,
      detail: input.detail ?? null,
    },
  });
}
