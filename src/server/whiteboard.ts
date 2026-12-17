"use server";

/**
 * Whiteboards: what a person draws and writes beside a lesson, or on top of one
 * of its PDFs. They are private. Every query here is for the signed-in person's
 * own boards, and nothing else in the system reads them.
 *
 * A board is named by what it is about, `lesson:<chapter id>` or
 * `file:<address>`, so the same button always opens the same board.
 */

import { z } from "zod";
import { db } from "@/lib/db";
import { assertEmployee } from "@/server/session";
import { fileType } from "@/components/learning/model";
import { MAX_BOARD_PAGES, MAX_PAGE_CHARS, PAPERS, type Item, type Paper } from "@/components/learning/board/model";

const keySchema = z.string().max(640).regex(/^(lesson:[\w-]{1,64}|file:https:\/\/\S+)$/);
const num = z.number().min(-20000).max(20000);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const id = z.string().min(1).max(40);
const itemSchema = z.union([
  z.object({ id, k: z.enum(["pen", "brush", "mark"]), c: color, w: num, p: z.array(num).min(2).max(30000) }),
  z.object({ id, k: z.enum(["line", "arrow", "rect", "oval"]), c: color, w: num, p: z.array(num).length(4) }),
  z.object({ id, k: z.literal("sticker"), n: z.string().regex(/^[a-z]{1,20}$/), x: num, y: num, w: num }),
  z.object({ id, k: z.literal("text"), c: color, s: num, x: num, y: num, t: z.string().min(1).max(4000) }),
]);
const pageSchema = z.object({
  key: keySchema,
  page: z.number().int().min(1).max(MAX_BOARD_PAGES),
  items: z.array(itemSchema).max(6000),
  paper: z.enum(PAPERS),
});

type About = {
  titleEn: string;
  titleTh: string | null;
  courseId: string | null;
  /** what it is drawn on top of; null for an empty board */
  file: { url: string; kind: "pdf" | "image" } | null;
};

/** What a board is about, as long as that is still there to be seen. */
async function aboutOf(key: string): Promise<About | null> {
  const open = { course: { status: "PUBLISHED" as const } };
  if (key.startsWith("lesson:")) {
    const ch = await db.chapter.findFirst({
      where: { id: key.slice(7), ...open },
      select: { titleEn: true, titleTh: true, courseId: true },
    });
    return ch && { ...ch, file: null };
  }
  const url = key.slice(5);
  const [file, chapter, doc] = await Promise.all([
    db.chapterFile.findFirst({ where: { url, chapter: open }, select: { name: true, chapter: { select: { courseId: true } } } }),
    db.chapter.findFirst({ where: { mediaUrl: url, kind: "PDF", ...open }, select: { titleEn: true, titleTh: true, courseId: true } }),
    db.learningDocument.findFirst({ where: { fileUrl: url, status: "PUBLISHED" }, select: { titleEn: true, titleTh: true, courseId: true } }),
  ]);
  if (chapter ?? doc) return { ...(chapter ?? doc)!, file: { url, kind: "pdf" } };
  const mime = file && fileType(file.name)?.mime;
  if (!file || !mime) return null;
  const kind = mime === "application/pdf" ? ("pdf" as const) : mime.startsWith("image/") ? ("image" as const) : null;
  if (!kind) return null;
  return { titleEn: file.name, titleTh: null, courseId: file.chapter.courseId, file: { url, kind } };
}

export type OpenedBoard = {
  /** whose it is, so what a browser keeps is never mixed up between people */
  owner: string;
  titleEn: string;
  titleTh: string | null;
  file: About["file"];
  paper: Paper;
  pages: { page: number; items: Item[] }[];
};

/** One board with everything on it; an empty one if it was never drawn on. */
export async function openBoard(input: string): Promise<OpenedBoard | null> {
  const { employeeId } = await assertEmployee();
  const parsed = keySchema.safeParse(input);
  if (!parsed.success) return null;
  const key = parsed.data;
  const [about, board] = await Promise.all([
    aboutOf(key),
    db.whiteboard.findUnique({
      where: { employeeId_key: { employeeId, key } },
      select: { titleEn: true, titleTh: true, paper: true, pages: { orderBy: { page: "asc" }, select: { page: true, items: true } } },
    }),
  ]);
  if (!about && !board) return null;
  return {
    owner: employeeId,
    titleEn: about?.titleEn ?? board!.titleEn,
    titleTh: about ? about.titleTh : board!.titleTh,
    file: about?.file ?? null,
    paper: (PAPERS as readonly string[]).includes(board?.paper ?? "") ? (board!.paper as Paper) : "dots",
    pages: (board?.pages ?? []).map((p) => ({ page: p.page, items: p.items as unknown as Item[] })),
  };
}

/** Keep one page as it is now. A board with nothing on it any more is let go. */
export async function saveBoardPage(input: z.input<typeof pageSchema>): Promise<{ ok: boolean; full?: boolean }> {
  const { employeeId } = await assertEmployee();
  const parsed = pageSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const { key, page, items, paper } = parsed.data;
  if (JSON.stringify(items).length > MAX_PAGE_CHARS) return { ok: false, full: true };

  const mine = { employeeId_key: { employeeId, key } };
  const board = await db.whiteboard.findUnique({ where: mine, select: { id: true } });
  if (!items.length) {
    if (!board) return { ok: true };
    await db.whiteboardPage.deleteMany({ where: { boardId: board.id, page } });
    if (!(await db.whiteboardPage.count({ where: { boardId: board.id } }))) {
      await db.whiteboard.deleteMany({ where: { id: board.id, employeeId } });
    }
    return { ok: true };
  }
  const about = await aboutOf(key);
  if (!about && !board) return { ok: false };
  const named = about ? { titleEn: about.titleEn, titleTh: about.titleTh, courseId: about.courseId } : {};
  const { id: boardId } = await db.whiteboard.upsert({
    where: mine,
    create: { employeeId, key, paper, titleEn: about?.titleEn ?? "", titleTh: about?.titleTh ?? null, courseId: about?.courseId ?? null },
    update: { ...named, paper, updatedAt: new Date() },
    select: { id: true },
  });
  await db.whiteboardPage.upsert({
    where: { boardId_page: { boardId, page } },
    create: { boardId, page, items },
    update: { items },
  });
  return { ok: true };
}

export type BoardRow = {
  key: string;
  titleEn: string;
  titleTh: string | null;
  courseEn: string | null;
  courseTh: string | null;
  pages: number;
  updatedAt: string;
};

/** Every board the person has, latest first. */
export async function listBoards(): Promise<BoardRow[]> {
  const { employeeId } = await assertEmployee();
  const rows = await db.whiteboard.findMany({
    where: { employeeId },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: {
      key: true,
      titleEn: true,
      titleTh: true,
      updatedAt: true,
      course: { select: { titleEn: true, titleTh: true } },
      _count: { select: { pages: true } },
    },
  });
  return rows.map((r) => ({
    key: r.key,
    titleEn: r.titleEn,
    titleTh: r.titleTh,
    courseEn: r.course?.titleEn ?? null,
    courseTh: r.course?.titleTh ?? null,
    pages: r._count.pages,
    updatedAt: r.updatedAt.toISOString(),
  }));
}
