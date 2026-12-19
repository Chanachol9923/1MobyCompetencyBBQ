"use server";

/**
 * Whiteboards: what a person draws and writes beside a lesson, or on top of one
 * of its PDFs. They are private. Every query here is for the signed-in person's
 * own boards, and nothing else in the system reads them.
 *
 * A board is named by what it is about, `lesson:<chapter id>`,
 * `file:<address>` or `notes:<course id>` (the plain notebook of a course), so
 * the same button always opens the same board. `doc:<address>` is a Word file
 * the person writes in: its one page holds text in place of ink.
 */

import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertEmployee } from "@/server/session";
import { fileType } from "@/components/learning/model";
import { MAX_BOARD_PAGES, MAX_PAGE_CHARS, PAPERS, type Item, type Paper } from "@/components/learning/board/model";

const keySchema = z.string().max(640).regex(/^((?:lesson|notes):[\w-]{1,64}|file:(https:\/\/|http:\/\/localhost:)\S+)$/);
const docSchema = z.string().max(640).regex(/^doc:(https:\/\/|http:\/\/localhost:)\S+$/);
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
  /** the chapter it belongs to */
  chapterId: string | null;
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
    return ch && { ...ch, chapterId: key.slice(7), file: null };
  }
  if (key.startsWith("notes:")) {
    const course = await db.course.findFirst({ where: { id: key.slice(6), status: "PUBLISHED" }, select: { id: true } });
    return course && { titleEn: "Notebook", titleTh: "สมุดจด", courseId: course.id, chapterId: null, file: null };
  }
  if (key.startsWith("doc:")) {
    const file = await db.chapterFile.findFirst({
      where: { url: key.slice(4), chapter: open },
      select: { name: true, chapterId: true, chapter: { select: { courseId: true } } },
    });
    return file && isWord(file.name) ? { titleEn: file.name, titleTh: null, courseId: file.chapter.courseId, chapterId: file.chapterId, file: null } : null;
  }
  const url = key.slice(5);
  const [file, item, doc] = await Promise.all([
    db.chapterFile.findFirst({ where: { url, chapter: open }, select: { name: true, chapterId: true, chapter: { select: { courseId: true } } } }),
    db.chapterItem.findFirst({ where: { mediaUrl: url, kind: { not: "VIDEO" }, chapter: open }, select: { titleEn: true, titleTh: true, chapter: { select: { id: true, courseId: true } } } }),
    db.learningDocument.findFirst({ where: { fileUrl: url, status: "PUBLISHED" }, select: { titleEn: true, titleTh: true, courseId: true } }),
  ]);
  if (item) return { titleEn: item.titleEn, titleTh: item.titleTh, courseId: item.chapter.courseId, chapterId: item.chapter.id, file: { url, kind: "pdf" } };
  if (doc) return { ...doc, chapterId: null, file: { url, kind: "pdf" } };
  const mime = file && fileType(file.name)?.mime;
  if (!file || !mime) return null;
  const kind = mime === "application/pdf" ? ("pdf" as const) : mime.startsWith("image/") ? ("image" as const) : null;
  if (!kind) return null;
  return { titleEn: file.name, titleTh: null, courseId: file.chapter.courseId, chapterId: file.chapterId, file: { url, kind } };
}

/**
 * A run of pages kept as one board: the slides of a chapter, or plain paper.
 * Each file has its own, so when a chapter is moved or a file is added nobody's
 * notes end up on the wrong page.
 */
export type Section = {
  key: string;
  file: About["file"];
  /** the chapters that show it, and which one in the course that is */
  chapterIds: string[];
  chapter: number | null;
  titleEn: string;
  titleTh: string | null;
  /** plain pages that follow a chapter's slides, there only once they are added */
  extra: boolean;
  /** the last page the person has drawn on */
  used: number;
  /** not reached yet: it stands where the slides stop, and has nothing in it */
  locked?: boolean;
};

export type Ahead = { chapter: number; titleEn: string; titleTh: string | null };

/** The old .doc cannot be read here. */
const isWord = (name: string) => /\.docx$/i.test(name);
const isPdf = (name: string) => fileType(name)?.mime === "application/pdf";

const bookSelect = {
  id: true,
  titleEn: true,
  titleTh: true,
  items: { where: { kind: { not: "VIDEO" as const }, mediaUrl: { not: null } }, orderBy: { sortOrder: "asc" as const }, select: { mediaUrl: true } },
  files: { where: { inLesson: false }, orderBy: { sortOrder: "asc" as const }, select: { name: true, url: true } },
};
type BookChapter = {
  id: string;
  titleEn: string;
  titleTh: string | null;
  /** its PDFs; the videos are left out */
  items: { mediaUrl: string | null }[];
  files: { name: string; url: string }[];
};

/**
 * The slides of a whole course one after another, chapter by chapter. A chapter
 * without any has a plain page in its place. Null when the course has none.
 */
function bookOf(chapters: BookChapter[]): Omit<Section, "used">[] | null {
  const book: Omit<Section, "used">[] = [];
  chapters.forEach((ch, n) => {
    const urls = [...ch.items.flatMap((i) => i.mediaUrl ?? []), ...ch.files.filter((f) => isPdf(f.name)).map((f) => f.url)];
    const about = { chapter: n + 1, titleEn: ch.titleEn, titleTh: ch.titleTh };
    for (const url of urls) {
      const key = `file:${url}`;
      const before = book.find((s) => s.key === key);
      if (before) before.chapterIds.push(ch.id);
      else book.push({ key, file: { url, kind: "pdf" }, chapterIds: [ch.id], extra: false, ...about });
    }
    book.push({ key: `lesson:${ch.id}`, file: null, chapterIds: [ch.id], extra: urls.length > 0, ...about });
  });
  return book.some((s) => s.file) ? book : null;
}

/**
 * The last chapter whose slides a person may see: the first one they have not
 * finished, the one that follows any they have, or the one that is open now.
 * What they have written on before stays open to them whatever happens.
 */
async function reachOf(employeeId: string, courseId: string, chapters: BookChapter[], now: string | undefined, written: string[]) {
  const done = new Set(
    (await db.chapterProgress.findMany({ where: { enrollment: { employeeId, courseId } }, select: { chapterId: true } })).map((p) => p.chapterId),
  );
  const first = chapters.findIndex((c) => !done.has(c.id));
  if (first < 0) return chapters.length - 1;
  return Math.min(
    chapters.length - 1,
    Math.max(first, ...chapters.map((c, n) => (done.has(c.id) ? n + 1 : c.id === now || written.includes(c.id) ? n : 0))),
  );
}

export type OpenedBoard = {
  /** whose it is, so what a browser keeps is never mixed up between people */
  owner: string;
  titleEn: string;
  titleTh: string | null;
  /** the slides of a course, rather than one board */
  book: boolean;
  /** what it can turn to: the slides or the board, the notebook of a course with slides, the Word file of the lesson */
  pair: { slides: string; notes: string | null; doc: string | null } | null;
  /** chapters still to come; their slides are not sent */
  ahead: Ahead[];
  sections: Section[];
  /** the section to open at */
  start: number;
};

/**
 * What a board is made of; the pages themselves come with `readBoard`. The
 * slides go as far as the person has come, `lesson` being the chapter in front
 * of them.
 */
export async function openBoard(input: string, lesson?: string | null): Promise<OpenedBoard | null> {
  const { employeeId } = await assertEmployee();
  const parsed = z.union([keySchema, docSchema]).safeParse(input);
  if (!parsed.success) return null;
  const key = parsed.data;
  const about = await aboutOf(key);
  const course =
    about?.courseId && (about.chapterId || key.startsWith("notes:")) && about.file?.kind !== "image"
      ? await db.course.findUnique({
          where: { id: about.courseId },
          select: { titleEn: true, titleTh: true, chapters: { orderBy: { sortOrder: "asc" }, select: bookSelect } },
        })
      : null;
  const book = course && bookOf(course.chapters);
  const keys = book?.map((s) => s.key) ?? [key];
  const boards = await db.whiteboard.findMany({
    where: { employeeId, key: { in: keys } },
    select: { key: true, titleEn: true, titleTh: true, pages: { orderBy: { page: "desc" }, take: 1, select: { page: true } } },
  });
  const used = new Map(boards.map((b) => [b.key, b.pages[0]?.page ?? 0]));
  const now = course?.chapters.find((c) => c.id === lesson)?.id ?? about?.chapterId ?? undefined;
  const word = key.startsWith("doc:") ? key.slice(4) : course?.chapters.find((c) => c.id === now)?.files.find((f) => isWord(f.name))?.url;
  const first = course?.chapters[0]?.id;
  const pair =
    first && (book || word)
      ? { slides: `lesson:${book ? first : (now ?? first)}`, notes: book ? `notes:${about!.courseId}` : null, doc: word ? `doc:${word}` : null }
      : null;
  if (book && course && about!.chapterId && !key.startsWith("doc:")) {
    const written = book.filter((s) => used.get(s.key)).map((s) => s.chapterIds[0]!);
    const reach = await reachOf(employeeId, about!.courseId!, course.chapters, now, written);
    const sections: Section[] = book.filter((s) => s.chapter! - 1 <= reach).map((s) => ({ ...s, used: used.get(s.key) ?? 0 }));
    const ahead = course.chapters.slice(reach + 1).map((c, n) => ({ chapter: reach + 2 + n, titleEn: c.titleEn, titleTh: c.titleTh }));
    if (ahead[0]) sections.push({ ...ahead[0], key: "", file: null, chapterIds: [], extra: false, used: 0, locked: true });
    // turning back to the slides goes to the chapter in front of the person
    const to = key === pair?.slides ? now! : about!.chapterId;
    const exact = key.startsWith("file:") ? sections.findIndex((s) => s.key === key) : -1;
    return {
      owner: employeeId,
      titleEn: course.titleEn,
      titleTh: course.titleTh,
      book: true,
      pair,
      ahead,
      sections,
      start: Math.max(0, exact >= 0 ? exact : sections.findIndex((s) => s.chapterIds.includes(to))),
    };
  }
  const board = boards[0];
  if (!about && !board) return null;
  const title = { titleEn: about?.titleEn ?? board!.titleEn, titleTh: about ? about.titleTh : board!.titleTh };
  return {
    owner: employeeId,
    ...title,
    book: false,
    pair,
    ahead: [],
    sections: [{ key, file: about?.file ?? null, chapterIds: about?.chapterId ? [about.chapterId] : [], chapter: null, ...title, extra: false, used: used.get(key) ?? 0 }],
    start: 0,
  };
}

/** Everything drawn on one board; nothing if it was never drawn on. */
export async function readBoard(input: string): Promise<{ paper: Paper; pages: { page: number; items: Item[] }[] }> {
  const { employeeId } = await assertEmployee();
  const key = keySchema.parse(input);
  const board = await db.whiteboard.findUnique({
    where: { employeeId_key: { employeeId, key } },
    select: { paper: true, pages: { orderBy: { page: "asc" }, select: { page: true, items: true } } },
  });
  return {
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
  return { ok: await keepPage(employeeId, key, page, items, paper) };
}

/** What is written into a Word file here; nothing as long as it is untouched. */
export async function readDoc(input: string): Promise<object | null> {
  const { employeeId } = await assertEmployee();
  const key = docSchema.parse(input);
  const page = await db.whiteboardPage.findFirst({ where: { page: 1, board: { employeeId, key } }, select: { items: true } });
  return page?.items && typeof page.items === "object" && !Array.isArray(page.items) ? page.items : null;
}

export async function saveDoc(input: { key: string; doc: object }): Promise<{ ok: boolean; full?: boolean }> {
  const { employeeId } = await assertEmployee();
  const parsed = z.object({ key: docSchema, doc: z.object({ type: z.literal("doc"), content: z.array(z.json()).max(20000) }) }).safeParse(input);
  if (!parsed.success) return { ok: false };
  const { key, doc } = parsed.data;
  if (JSON.stringify(doc).length > MAX_PAGE_CHARS) return { ok: false, full: true };
  return { ok: await keepPage(employeeId, key, 1, doc as Prisma.InputJsonObject, "plain") };
}

/** Writes one page of the person's own board, which is made if it is not there yet. */
async function keepPage(employeeId: string, key: string, page: number, items: Prisma.InputJsonValue, paper: Paper): Promise<boolean> {
  const mine = { employeeId_key: { employeeId, key } };
  const board = await db.whiteboard.findUnique({ where: mine, select: { id: true } });
  const about = await aboutOf(key);
  if (!about && !board) return false;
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
  return true;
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

/** Every board the person has, latest first; the slides of a course are one. */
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
      courseId: true,
      course: { select: { titleEn: true, titleTh: true } },
      _count: { select: { pages: true } },
    },
  });
  const courses = await db.course.findMany({
    where: { id: { in: [...new Set(rows.flatMap((r) => r.courseId ?? []))] } },
    select: { id: true, chapters: { orderBy: { sortOrder: "asc" }, select: bookSelect } },
  });
  const inBook = new Map(courses.flatMap((c) => (bookOf(c.chapters) ?? []).map((s) => [s.key, c.id] as const)));
  const out: BoardRow[] = [];
  const books = new Map<string, BoardRow>();
  for (const r of rows) {
    const bookId = inBook.get(r.key);
    const before = bookId && books.get(bookId);
    if (before) {
      before.pages += r._count.pages;
      continue;
    }
    const named = bookId ? r.course : null;
    const row: BoardRow = {
      key: r.key,
      titleEn: named?.titleEn ?? r.titleEn,
      titleTh: named ? named.titleTh : r.titleTh,
      courseEn: named ? null : (r.course?.titleEn ?? null),
      courseTh: named ? null : (r.course?.titleTh ?? null),
      pages: r._count.pages,
      updatedAt: r.updatedAt.toISOString(),
    };
    if (bookId) books.set(bookId, row);
    out.push(row);
  }
  return out;
}
