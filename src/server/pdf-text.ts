import "server-only";
import { db } from "@/lib/db";
import { fileType } from "@/components/learning/model";
import { BLOB_URL } from "@/server/blob";
import { ocrPage, typhoonConfigured } from "@/server/typhoon";

/**
 * Reads PDFs into text, once per file, for the study assistant.
 *
 * Every page is rendered to an image and read by Typhoon OCR, which keeps
 * tables, reads scanned pages and describes charts and pictures in Thai. The
 * PDF's own text layer is the fallback for a page OCR could not read. The
 * cursor is saved after every page, so a long document is finished over as many
 * runs as it needs.
 */

const LOCK_MS = 6 * 60_000;
const MAX_ATTEMPTS = 3;
const PARALLEL = 2;
/** Rendered page width: enough for small print, small enough to send quickly. */
const RENDER_WIDTH = 1400;

export async function enqueueDocumentText(fileUrl: string) {
  await db.documentText.upsert({ where: { fileUrl }, create: { fileUrl }, update: {} });
}

/**
 * The PDFs of a chapter are read: those that are its content and those that come with it, such as its slides. Every run
 * looks for the ones nobody has queued, so it does not matter how they got there.
 */
async function enqueueChapterFiles() {
  const [files, items] = await Promise.all([
    db.chapterFile.findMany({ distinct: ["url"], select: { name: true, url: true } }),
    db.chapterItem.findMany({ where: { kind: { not: "VIDEO" }, mediaUrl: { not: null } }, distinct: ["mediaUrl"], select: { mediaUrl: true } }),
  ]);
  const pdfs = [
    ...new Set([...files.filter((f) => fileType(f.name)?.mime === "application/pdf").map((f) => f.url), ...items.map((i) => i.mediaUrl!)]),
  ].filter((u) => BLOB_URL.test(u));
  if (!pdfs.length) return;
  const known = new Set((await db.documentText.findMany({ where: { fileUrl: { in: pdfs } }, select: { fileUrl: true } })).map((d) => d.fileUrl));
  const fresh = pdfs.filter((u) => !known.has(u));
  if (fresh.length) await db.documentText.createMany({ data: fresh.map((fileUrl) => ({ fileUrl })), skipDuplicates: true });
}

/** Read the file again from scratch. */
export async function resetDocumentText(fileUrl: string) {
  await db.documentText.upsert({
    where: { fileUrl },
    create: { fileUrl },
    update: {
      status: "PENDING",
      cursorPage: 0,
      attempts: 0,
      error: null,
      lockedUntil: null,
      completedAt: null,
      pages: { deleteMany: {} },
    },
  });
}

/** Take the next job no other runner holds. */
async function claim() {
  const now = new Date();
  const candidates = await db.documentText.findMany({
    where: {
      status: { in: ["PENDING", "PROCESSING"] },
      attempts: { lt: MAX_ATTEMPTS },
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
    },
    orderBy: { createdAt: "asc" },
    take: 3,
    select: { id: true },
  });
  for (const c of candidates) {
    const got = await db.documentText.updateMany({
      where: { id: c.id, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
      data: { status: "PROCESSING", lockedUntil: new Date(Date.now() + LOCK_MS) },
    });
    if (got.count) return db.documentText.findUniqueOrThrow({ where: { id: c.id } });
  }
  return null;
}

/** OCR's Markdown, minus what only matters on paper. */
function tidy(markdown: string) {
  return markdown
    .replace(/<page_number>[\s\S]*?<\/page_number>/g, "")
    .replace(/<\/?figure>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Work through PDF jobs until `stopAt`. Returns whether a job was left
 * unfinished, so the caller can hand over to a fresh run.
 */
export async function runDocumentJobs(stopAt: number): Promise<boolean> {
  if (!typhoonConfigured()) return false;
  await enqueueChapterFiles();
  // pdf.js is heavy: loaded only when there is a PDF to read
  const { getDocumentProxy, extractText, renderPageAsImage } = await import("unpdf");

  while (Date.now() < stopAt - 40_000) {
    const job = await claim();
    if (!job) return false;
    try {
      const res = await fetch(job.fileUrl);
      if (!res.ok) throw new Error(`The file could not be downloaded (${res.status}).`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      // pdf.js takes ownership of the buffer it is given: each use gets a copy
      const pdf = await getDocumentProxy(bytes.slice());
      const { totalPages, text: layer } = await extractText(pdf, { mergePages: false });
      if (job.pageCount !== totalPages) {
        await db.documentText.update({ where: { id: job.id }, data: { pageCount: totalPages } });
      }

      let page = job.cursorPage;
      while (page < totalPages && Date.now() < stopAt - 40_000) {
        const batch = Array.from({ length: Math.min(PARALLEL, totalPages - page) }, (_, i) => page + i + 1);
        const read = await Promise.all(
          batch.map(async (n) => {
            // a letter the font does not name comes out as NUL, which Postgres refuses
            const fallback = (layer[n - 1] ?? "").replace(/\u0000/g, "").replace(/[ \t]+/g, " ").trim();
            try {
              const png = await renderPageAsImage(bytes.slice(), n, {
                canvasImport: () => import("@napi-rs/canvas"),
                width: RENDER_WIDTH,
              });
              const text = tidy(await ocrPage(new Uint8Array(png)));
              if (text) return { page: n, text, source: "ocr" };
            } catch (err) {
              console.error(`OCR failed on page ${n} of ${job.fileUrl}`, err);
            }
            return { page: n, text: fallback, source: "text" };
          }),
        );
        const next = batch.at(-1)!;
        await db.$transaction([
          ...read.map((r) =>
            db.documentPageText.upsert({
              where: { documentTextId_page: { documentTextId: job.id, page: r.page } },
              create: { documentTextId: job.id, ...r },
              update: { text: r.text, source: r.source },
            }),
          ),
          db.documentText.update({
            where: { id: job.id },
            data: { cursorPage: next, lockedUntil: new Date(Date.now() + LOCK_MS) },
          }),
        ]);
        page = next;
      }

      if (page >= totalPages) {
        await db.documentText.update({
          where: { id: job.id },
          data: { status: "READY", completedAt: new Date(), lockedUntil: null, error: null },
        });
      } else {
        // out of time mid-document: release it for the next run
        await db.documentText.update({ where: { id: job.id }, data: { lockedUntil: null } });
        return true;
      }
    } catch (err) {
      const attempts = job.attempts + 1;
      await db.documentText.update({
        where: { id: job.id },
        data: {
          attempts,
          status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          error: err instanceof Error ? err.message.slice(0, 500) : "Reading the PDF failed.",
          lockedUntil: null,
        },
      });
    }
  }
  return db.documentText
    .count({ where: { status: { in: ["PENDING", "PROCESSING"] }, attempts: { lt: MAX_ATTEMPTS } } })
    .then((n) => n > 0);
}
