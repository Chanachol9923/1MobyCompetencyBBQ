/**
 * A chapter nobody has named is called by its number: "Chapter 3", "บทที่ 3"
 * (owner, 2026-12-20). The course editor keeps such a name empty, so it follows
 * the chapter when the order changes, and writes it out on saving.
 */
export const chapterNameAt = (n: number) => ({ en: `Chapter ${n}`, th: `บทที่ ${n}` });

/** A name that only says the number. */
export const isPlainChapterName = (name: string | null | undefined) => /^(Chapter|บทที่)\s*\d+$/i.test((name ?? "").trim());

/** "Chapter 3: Feedback", or just "Chapter 3" when that is all its name says. */
export const numberedChapter = (number: string, name: string, between = ": ") =>
  !name.trim() || isPlainChapterName(name) ? number : `${number}${between}${name}`;
