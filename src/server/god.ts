import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { DEV_LOGIN, godAllowed } from "@/server/god-gate";

/**
 * God mode: the `dev` account, for trying the whole system out (owner,
 * 2026-12-17). It can step into anybody's shoes at once, move their courses
 * forward and back, and take back whatever happened.
 *
 * It works ONLY on a development server whose database is on this machine
 * (`godAllowed`). On the live site, or on a local server pointed at the live
 * database, the account cannot sign in and every action here refuses.
 */

export const AS_COOKIE = "1moby-god-as";

/** The dev account behind this request, and whose shoes it stands in; null for anyone else. */
export const getGod = cache(async (): Promise<{ as: string | null } | null> => {
  if (!godAllowed()) return null;
  const session = await auth();
  if (session?.user?.email !== DEV_LOGIN) return null;
  return { as: (await cookies()).get(AS_COOKIE)?.value || null };
});

/* ------------------------------------------------ everything about a person */

/** Tables that hold what a person did, by the column that says whose it is. */
const ROOTS: [table: string, column: string][] = [
  ["CourseAssignment", "employeeId"],
  ["IdpGoal", "employeeId"],
  ["Enrollment", "employeeId"],
  ["TestResult", "employeeId"],
  ["PathCompletion", "employeeId"],
  ["Certificate", "employeeId"],
  ["EmployeeBadge", "employeeId"],
  ["BadgePin", "employeeId"],
  ["PointLedger", "employeeId"],
  ["LoginDay", "employeeId"],
  ["Redemption", "employeeId"],
  ["ShortView", "employeeId"],
  ["DocumentRead", "employeeId"],
  ["VideoWatch", "employeeId"],
  ["Assessment", "subjectId"],
  ["Notification", "employeeId"],
  ["AnnouncementRead", "employeeId"],
];
/** What hangs off those; deleting the parent deletes them. */
const KIDS: [table: string, column: string, parent: string][] = [
  ["ChapterProgress", "enrollmentId", "Enrollment"],
  ["ItemProgress", "enrollmentId", "Enrollment"],
  ["GoalEvidence", "goalId", "IdpGoal"],
  ["AssessmentScore", "assessmentId", "Assessment"],
];
/** Reading a notification, or a few more seconds of a video, is not a step worth going back to. */
const QUIET = new Set(["Notification", "AnnouncementRead", "VideoWatch"]);

type Rows = Record<string, unknown[]>;
export type Change = { table: string; delta: number };
type Moment = { at: number; rows: Rows; mark: string; change: Change[]; note: string | null };
type Book = { moments: Moment[]; cursor: number };

/** Kept in the server's memory: it is for looking around, not for keeping. */
const shelf = ((globalThis as unknown as { godShelf?: Map<string, Book> }).godShelf ??= new Map());
const KEEP = 60;

async function readPerson(employeeId: string): Promise<Rows> {
  const part = (table: string, where: string) =>
    `'${table}', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb) FROM "${table}" t WHERE ${where})`;
  const roots = new Map(ROOTS);
  const sql = [
    ...ROOTS.map(([t, c]) => part(t, `t."${c}" = $1`)),
    ...KIDS.map(([t, c, p]) => part(t, `t."${c}" IN (SELECT id FROM "${p}" WHERE "${roots.get(p)}" = $1)`)),
  ].join(", ");
  const [row] = await db.$queryRawUnsafe<{ all: string }[]>(`SELECT jsonb_build_object(${sql})::text AS "all"`, employeeId);
  return JSON.parse(row!.all) as Rows;
}

const markOf = (rows: Rows) => JSON.stringify(Object.entries(rows).filter(([t]) => !QUIET.has(t)).sort(([a], [b]) => a.localeCompare(b)));

/** Looks at where the person is now and writes it down when something changed. */
export async function lookAt(employeeId: string, note: string | null = null): Promise<Book> {
  const book = shelf.get(employeeId) ?? { moments: [], cursor: -1 };
  shelf.set(employeeId, book);
  const rows = await readPerson(employeeId);
  const mark = markOf(rows);
  const now = book.moments[book.cursor];
  if (now?.mark === mark) return book;
  const change = now
    ? Object.keys(rows).flatMap((table) => {
        if (QUIET.has(table)) return [];
        const delta = rows[table]!.length - (now.rows[table]?.length ?? 0);
        return delta ? [{ table, delta }] : [];
      })
    : [];
  // a new step after going back starts from there, like undo in an editor
  book.moments.splice(book.cursor + 1);
  book.moments.push({ at: Date.now(), rows, mark, change, note });
  if (book.moments.length > KEEP) book.moments.shift();
  book.cursor = book.moments.length - 1;
  return book;
}

/** Puts everything about the person back to how it was at one moment. */
export async function goTo(employeeId: string, index: number): Promise<boolean> {
  const book = await lookAt(employeeId);
  const moment = book.moments[index];
  if (!moment) return false;
  await db.$transaction(
    async (tx) => {
      for (const [table, column] of ROOTS) {
        await tx.$executeRawUnsafe(`DELETE FROM "${table}" WHERE "${column}" = $1`, employeeId);
      }
      for (const [table] of [...ROOTS, ...KIDS]) {
        const rows = moment.rows[table];
        if (!rows?.length) continue;
        await tx.$executeRawUnsafe(
          `INSERT INTO "${table}" SELECT * FROM jsonb_populate_recordset(NULL::"${table}", $1::text::jsonb)`,
          JSON.stringify(rows),
        );
      }
    },
    { timeout: 20_000 },
  );
  book.cursor = index;
  return true;
}
