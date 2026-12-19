import "server-only";
import { db } from "@/lib/db";
import { fileType } from "@/components/learning/model";

/**
 * What the study assistant can read of a course, and how it finds the part a
 * question is about.
 *
 * A passage is what gets ranked: most of a minute of speech, one page of a
 * document, or a chapter's own text. It is made of units, the things that get
 * cited: one subtitle line, one line of a page, one sentence. A citation
 * therefore names the exact moment or line, and carries its words so the
 * reader can be shown them highlighted.
 *
 * Typhoon offers no embedding model, so the ranking is lexical: Thai is split
 * into words with the ICU segmenter built into Node (`Intl.Segmenter`), and
 * passages are scored with BM25. Search terms in Thai and English, written by
 * the model from the question, cover most of what embeddings would add.
 */

export type Unit = {
  text: string;
  /** seconds into the chapter's video */
  sec: number | null;
  /** when it stops being said */
  end?: number;
  /** the page of a PDF */
  page: number | null;
  /** the piece of the chapter that says it, when it is not the passage's own */
  itemId?: string | null;
};

export type Passage = {
  /** the chapter, or "" for a document of the course's library */
  chapterId: string;
  /** which piece of the chapter's content it is in; null for the chapter's own summary */
  itemId?: string | null;
  chapterNo: number;
  documentId: string | null;
  /** a PDF that comes with the chapter, its slides for one; the pages are then those of the file */
  file?: { url: string; name: string };
  /** the chapter's or the document's name, or that of the piece it is in when the chapter has several */
  title: string;
  /** another course, studied before this one, when the passage is from there */
  courseSlug?: string;
  courseTitle?: string;
  units: Unit[];
  /** words that help find it but are not shown, such as the other language's version */
  search: string;
};

type Lang = "th" | "en";

/* ------------------------------------------------------------------ words */

const thai = new Intl.Segmenter("th", { granularity: "word" });
const STOP = new Set(
  (
    "the a an is are of to and or in on for with what how why do does this that it be was " +
    "ที่ และ ของ ใน ให้ ได้ ว่า เป็น มี การ ความ จะ ไม่ ก็ แล้ว กับ คือ นี้ นั้น อะไร อย่างไร ยังไง ไหม บ้าง ครับ ค่ะ คะ นะ หรือ ซึ่ง โดย จาก"
  ).split(" "),
);

export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const s of thai.segment(text.toLowerCase())) {
    if (!s.isWordLike) continue;
    const w = s.segment.trim();
    if (w.length < 2 && !/[0-9]/.test(w)) continue;
    if (STOP.has(w)) continue;
    out.push(w);
  }
  return out;
}

/** BM25 of each text against the query: the matching ones, best first. */
export function rankTexts(texts: string[], query: string): { i: number; score: number }[] {
  const docs = texts.map(tokenize);
  const N = docs.length;
  const avg = docs.reduce((a, d) => a + d.length, 0) / Math.max(1, N);
  const df = new Map<string, number>();
  for (const d of docs) for (const w of new Set(d)) df.set(w, (df.get(w) ?? 0) + 1);
  const q = [...new Set(tokenize(query))];
  return docs
    .map((d, i) => {
      const tf = new Map<string, number>();
      for (const w of d) tf.set(w, (tf.get(w) ?? 0) + 1);
      let score = 0;
      for (const w of q) {
        const f = tf.get(w);
        if (!f) continue;
        const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));
        score += (idf * f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.length / Math.max(1, avg))));
      }
      return { i, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
}

const textOf = (p: Passage) => `${p.title}\n${p.units.map((u) => u.text).join("\n")}\n${p.search}`;

/** The passages closest to the query; the best `k`, in course order. */
export function rankPassages(passages: Passage[], query: string, k: number): Passage[] {
  return rankTexts(passages.map(textOf), query)
    .slice(0, k)
    .sort((a, b) => a.i - b.i)
    .map((s) => passages[s.i]!);
}

/** How much of `text`'s wording is found in `inText`, 0 to 1. */
function overlap(text: string, inText: string) {
  const words = new Set(tokenize(text));
  if (!words.size) return 0;
  const there = new Set(tokenize(inText));
  let hit = 0;
  for (const w of words) if (there.has(w)) hit++;
  return hit / words.size;
}

/* -------------------------------------------------------------- splitting */

/** Break a long line at sentence ends, or at spaces where Thai has none. Each piece is the text as written. */
function sentences(text: string, most = 220): string[] {
  const out: string[] = [];
  for (const part of text.split(/(?<=[.!?。])\s+|\n+/)) {
    let rest = part.trim();
    while (rest.length > most) {
      const cut = rest.lastIndexOf(" ", most);
      const at = cut > most * 0.4 ? cut : rest.indexOf(" ", most);
      if (at < 0) break;
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'" };

/** A page as OCR wrote it (Markdown, HTML tables) → its lines as printed on the page. */
export function pageLines(markdown: string): string[] {
  return markdown
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/t[dh]>\s*<t[dh][^>]*>/gi, " | ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#?\w+);/g, (m, e: string) => ENTITY[e] ?? m)
    .split("\n")
    .map((l) =>
      l
        .replace(/^\s*(#{1,6}|[*+-]|>)\s+/, "")
        .replace(/\*\*|__|`/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((l) => /[\p{L}\p{N}]/u.test(l))
    .flatMap((l) => (l.length > 220 ? sentences(l) : l));
}

/* --------------------------------------------------------------- a course */

/** About how long a stretch of speech is ranked as one. */
const SPEECH_MS = 45_000;

/** Every passage of a course: the chapters' own text, their videos' speech, the PDFs that come with them, and the documents. */
export async function coursePassages(courseId: string, lang: Lang): Promise<Passage[]> {
  const [chapters, documents] = await Promise.all([
    db.chapter.findMany({
      where: { courseId },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        titleEn: true,
        titleTh: true,
        summaryEn: true,
        summaryTh: true,
        bulletsEn: true,
        bulletsTh: true,
        items: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, kind: true, titleEn: true, titleTh: true, bodyEn: true, bodyTh: true, mediaUrl: true },
        },
        files: { where: { inLesson: false }, orderBy: { sortOrder: "asc" }, select: { name: true, url: true } },
      },
    }),
    db.learningDocument.findMany({
      where: { courseId, status: "PUBLISHED" },
      orderBy: { createdAt: "asc" },
      select: { id: true, titleEn: true, titleTh: true, fileUrl: true },
    }),
  ]);
  const urls = chapters.flatMap((c) => c.items.map((i) => i.mediaUrl)).filter((u): u is string => !!u);
  const pdfsOf = (c: (typeof chapters)[number]) =>
    c.files.filter((f) => c.items.every((i) => i.mediaUrl !== f.url) && fileType(f.name)?.mime === "application/pdf");
  const [pdfText, transcripts] = await Promise.all([
    db.documentText.findMany({
      where: { fileUrl: { in: [...urls, ...chapters.flatMap(pdfsOf).map((f) => f.url), ...documents.map((d) => d.fileUrl)] }, status: "READY" },
      select: { fileUrl: true, pages: { orderBy: { page: "asc" }, select: { page: true, text: true } } },
    }),
    db.mediaTranscript.findMany({
      where: { mediaUrl: { in: urls }, status: "READY" },
      select: { mediaUrl: true, cues: { orderBy: { startMs: "asc" }, select: { startMs: true, endMs: true, text: true } } },
    }),
  ]);
  const pagesOf = new Map(pdfText.map((d) => [d.fileUrl, d.pages]));
  const cuesOf = new Map(transcripts.map((t) => [t.mediaUrl, t.cues]));

  const passages: Passage[] = [];
  const addPages = (base: Omit<Passage, "units" | "search">, fileUrl: string, search: string) => {
    for (const p of pagesOf.get(fileUrl) ?? []) {
      const units = pageLines(p.text.slice(0, 6000)).map((text) => ({ text, sec: null, page: p.page }));
      if (units.length) passages.push({ ...base, units, search });
    }
  };

  chapters.forEach((c, i) => {
    const thFirst = lang === "th";
    const base = {
      chapterId: c.id,
      chapterNo: i + 1,
      documentId: null,
      title: thFirst ? (c.titleTh ?? c.titleEn) : c.titleEn,
    };
    const names = `${c.titleEn} ${c.titleTh ?? ""}`;
    const said = c.items.flatMap((item) => (item.mediaUrl ? (cuesOf.get(item.mediaUrl) ?? []) : []).map((cue) => ({ cue, itemId: item.id })));

    // the chapter's own words, in the language its page shows; the other one only helps the search
    const bullets = thFirst && c.bulletsTh.length ? c.bulletsTh : c.bulletsEn;
    const summary = (thFirst ? c.summaryTh : null) ?? c.summaryEn ?? "";
    const own = [
      ...(summary ? sentences(summary) : []).map((text) => ({ text, also: thFirst ? c.summaryEn : c.summaryTh })),
      ...bullets.map((text, n) => ({ text, also: (thFirst ? c.bulletsEn : c.bulletsTh)[n] })),
    ].map(({ text, also }): Unit => {
      // the video usually says it too, in one language or the other: point at
      // that moment rather than at the list
      const best = said
        .map((s) => ({ ...s, share: Math.max(overlap(text, s.cue.text), overlap(also ?? "", s.cue.text)) }))
        .sort((a, b) => b.share - a.share)[0];
      return best && best.share >= 0.6
        ? { text, sec: Math.floor(best.cue.startMs / 1000), page: null, itemId: best.itemId }
        : { text, sec: null, page: null };
    });
    if (own.length) {
      passages.push({
        ...base,
        units: own,
        search: [names, c.summaryEn, c.summaryTh, ...c.bulletsEn, ...c.bulletsTh].filter(Boolean).join("\n"),
      });
    }

    for (const item of c.items) {
      const name = (thFirst ? item.titleTh : null) ?? item.titleEn;
      const within = { ...base, itemId: item.id, title: c.items.length > 1 ? name : base.title };
      const words = c.items.length > 1 ? `${names} ${item.titleEn} ${item.titleTh ?? ""}` : names;

      const body = (thFirst ? item.bodyTh : null) ?? item.bodyEn ?? "";
      const other = (thFirst ? item.bodyEn : item.bodyTh)?.split(/\n{2,}/) ?? [];
      body
        .split(/\n{2,}/)
        .filter((para) => para.trim())
        .forEach((para, n) => {
          passages.push({
            ...within,
            units: sentences(para).map((text) => ({ text, sec: null, page: null })),
            search: `${words}\n${other[n] ?? ""}`,
          });
        });

      const cues = item.mediaUrl ? (cuesOf.get(item.mediaUrl) ?? []) : [];
      let group: typeof cues = [];
      const flush = () => {
        if (!group.length) return;
        passages.push({
          ...within,
          units: group.map((g) => ({
            text: g.text,
            sec: Math.floor(g.startMs / 1000),
            end: Math.ceil(g.endMs / 1000),
            page: null,
          })),
          search: words,
        });
        group = [];
      };
      for (const cue of cues) {
        if (group.length && cue.startMs - group[0]!.startMs >= SPEECH_MS) flush();
        group.push(cue);
      }
      flush();

      if (item.kind !== "VIDEO" && item.mediaUrl) addPages(within, item.mediaUrl, words);
    }
    for (const f of pdfsOf(c)) addPages({ ...base, file: f }, f.url, `${names}\n${f.name}`);
  });

  for (const d of documents) {
    addPages(
      {
        chapterId: "",
        chapterNo: 0,
        documentId: d.id,
        title: lang === "th" ? (d.titleTh ?? d.titleEn) : d.titleEn,
      },
      d.fileUrl,
      `${d.titleEn} ${d.titleTh ?? ""}`,
    );
  }
  return passages;
}

/* ------------------------------------------------ where the learner is now */

/** What is open in front of the learner as they ask. */
export type Here = { chapterId?: string; itemId?: string; documentId?: string; sec?: number; page?: number };

const isOpen = (p: Passage, here: Here) =>
  here.documentId ? p.documentId === here.documentId : Boolean(here.chapterId) && p.chapterId === here.chapterId;

/** The passage being watched or read right now: the last one that starts at or before this moment or page. */
export function passageAt(passages: Passage[], here: Here): Passage | null {
  // the page or the moment is the lesson's own, not one of the files beside it
  const open = passages.filter((p) => !p.file && isOpen(p, here) && (!here.itemId || p.itemId === here.itemId));
  if (here.page !== undefined) return open.find((p) => p.units[0]?.page === here.page) ?? null;
  if (here.sec !== undefined) {
    return open.filter((p) => p.units[0]?.sec !== null && p.units[0]!.sec! <= here.sec! + 2 && p.units.length > 0).at(-1) ?? null;
  }
  return null;
}

/** The whole of what is open, thinned out evenly when it is long: for "summarise this chapter". */
export function wholeOf(passages: Passage[], here: Here, most: number): Passage[] {
  const open = passages.filter((p) => isOpen(p, here));
  if (open.length <= most) return open;
  return Array.from({ length: most }, (_, i) => open[Math.round((i * (open.length - 1)) / (most - 1))]!);
}

/* ------------------------------------------------ what a learner has reached */

export type LearnerReach = {
  /** chapters of this course they finished, the one that is open and those before it */
  chapters: Set<string>;
  /** courses they have studied before, with the chapters they finished there */
  earlier: { courseId: string; slug: string; titleEn: string; titleTh: string | null; chapters: Set<string> }[];
};

/**
 * The assistant may speak of what someone has already studied and of the chapter
 * in front of them, never of what is still to come. The chapter that is open
 * comes from the browser, so it counts only if it belongs to this course.
 */
export async function learnerReach(employeeId: string, courseId: string, openChapterId?: string): Promise<LearnerReach> {
  const [chapters, enrolments] = await Promise.all([
    db.chapter.findMany({ where: { courseId }, orderBy: { sortOrder: "asc" }, select: { id: true } }),
    db.enrollment.findMany({
      where: { employeeId, chapters: { some: {} } },
      select: {
        courseId: true,
        course: { select: { slug: true, titleEn: true, titleTh: true, status: true } },
        chapters: { select: { chapterId: true } },
      },
    }),
  ]);
  const open = Math.max(0, chapters.findIndex((c) => c.id === openChapterId));
  const reached = new Set(chapters.slice(0, open + 1).map((c) => c.id));
  for (const e of enrolments) {
    if (e.courseId === courseId) for (const c of e.chapters) reached.add(c.chapterId);
  }
  return {
    chapters: reached,
    earlier: enrolments
      .filter((e) => e.courseId !== courseId && e.course.status === "PUBLISHED")
      .map((e) => ({
        courseId: e.courseId,
        slug: e.course.slug,
        titleEn: e.course.titleEn,
        titleTh: e.course.titleTh,
        chapters: new Set(e.chapters.map((c) => c.chapterId)),
      })),
  };
}

/**
 * Passages from courses this person studied before that may help with the
 * question. The courses are chosen on their titles and chapter summaries, which
 * is cheap, and only the best two are read in full.
 */
export async function earlierPassages(earlier: LearnerReach["earlier"], query: string, lang: Lang): Promise<Passage[]> {
  if (!earlier.length) return [];
  const chapters = await db.chapter.findMany({
    where: { id: { in: earlier.flatMap((c) => [...c.chapters]) } },
    select: { courseId: true, titleEn: true, titleTh: true, summaryEn: true, summaryTh: true, bulletsEn: true, bulletsTh: true },
  });
  const overview = earlier.map((c) =>
    [
      c.titleEn,
      c.titleTh ?? "",
      ...chapters
        .filter((ch) => ch.courseId === c.courseId)
        .flatMap((ch) => [ch.titleEn, ch.titleTh ?? "", ch.summaryEn ?? "", ch.summaryTh ?? "", ...ch.bulletsEn, ...ch.bulletsTh]),
    ].join("\n"),
  );
  const best = rankTexts(overview, query)
    .slice(0, 2)
    .map((r) => earlier[r.i]!);
  const read = await Promise.all(
    best.map(async (c) =>
      (await coursePassages(c.courseId, lang))
        .filter((p) => c.chapters.has(p.chapterId))
        .map((p) => ({ ...p, courseSlug: c.slug, courseTitle: lang === "th" ? (c.titleTh ?? c.titleEn) : c.titleEn })),
    ),
  );
  return read.flat();
}

/* ----------------------------------------------------------- what to review */

/** Where in a course something is taught. */
export type ReviewSpot = {
  /** "" when it is in a document */
  chapterId: string;
  /** the piece of the chapter it is in, when it is in one */
  itemId: string | null;
  chapterNo: number;
  documentId: string | null;
  /** the chapter's or the document's name, by language */
  title: { en: string; th: string | null };
  /** from when to when in the chapter's video, in seconds, when it is said there */
  sec: number | null;
  endSec: number | null;
  /** the page, when it is in a PDF */
  page: number | null;
};

/** A stretch of video worth going back to is at least about this long. */
const MIN_REVIEW_SEC = 25;

/**
 * Finds the part of the course each text is about, for the questions someone
 * got wrong. The texts may hold the answer, so they stay on the server; only
 * the place goes back, without its words.
 */
export async function findReviewSpots(courseId: string, texts: string[]): Promise<(ReviewSpot | null)[]> {
  if (!texts.length) return [];
  const [passages, chapters, documents] = await Promise.all([
    coursePassages(courseId, "th"),
    db.chapter.findMany({ where: { courseId }, select: { id: true, titleEn: true, titleTh: true } }),
    db.learningDocument.findMany({ where: { courseId }, select: { id: true, titleEn: true, titleTh: true } }),
  ]);
  const names = new Map([...chapters, ...documents].map((x) => [x.id, { en: x.titleEn, th: x.titleTh }]));
  // a document that belongs to no course is not part of what this test covers, and
  // the lesson itself is what to go back to, not the slides that sum it up
  const inCourse = passages.filter((p) => !p.file && names.has(p.documentId ?? p.chapterId));
  return texts.map((text) => {
    const best = rankPassages(inCourse, text, 1)[0];
    if (!best) return null;
    // the lines in it that say it, and on to the end of what is being explained
    const exactly = (p: Passage) => {
      const i = rankTexts(p.units.map((u) => u.text), text)[0]?.i ?? 0;
      const from = p.units[i]!;
      let end = from.end ?? null;
      for (const u of p.units.slice(i + 1)) {
        if (from.sec === null || end === null || end - from.sec >= MIN_REVIEW_SEC) break;
        end = u.end ?? end;
      }
      return { sec: from.sec, endSec: from.sec === null ? null : end, page: from.page };
    };
    // the chapter's summary often matches best: look for the minute or page in it
    const speech = (p: Passage) => p.units[0]!.end !== undefined || p.units[0]!.page !== null;
    const placed = speech(best)
      ? best
      : rankPassages(
          inCourse.filter((p) => p.documentId === best.documentId && p.chapterId === best.chapterId && speech(p)),
          text,
          1,
        )[0];
    return {
      chapterId: best.chapterId,
      itemId: placed?.itemId ?? null,
      chapterNo: best.chapterNo,
      documentId: best.documentId,
      title: names.get(best.documentId ?? best.chapterId)!,
      ...(placed ? exactly(placed) : { sec: null, endSec: null, page: null }),
    };
  });
}
