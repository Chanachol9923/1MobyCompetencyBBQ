/**
 * How an answer of the study assistant is put together from what the model
 * wrote: the marks it opens with, and the passages it cites as [S1], [S2]…
 * Used by the route (to check an answer) and by the panel (to show it).
 */

/** What the assistant writes first when the course does not cover the question. */
export const OUTSIDE = "[[OUTSIDE]]";
/** ...and when it is about something this learner has not reached. */
export const LATER = "[[LATER]]";

/** A line the answer may cite. */
export type AnswerSource = {
  id: string;
  /** "" when it is in a document */
  chapterId: string;
  /** the piece of the chapter it is in; absent in answers from before chapters had several */
  itemId?: string | null;
  chapterNo: number;
  documentId: string | null;
  /** a PDF that comes with the chapter; the page is then one of its own */
  file?: { url: string; name: string } | null;
  /** the chapter's or the document's name */
  title: string;
  /** seconds into the chapter's video */
  sec: number | null;
  /** the page of a PDF */
  page: number | null;
  /** its words, to show them highlighted */
  quote: string;
  /** a course studied earlier, when it is from there */
  courseSlug: string | null;
  courseTitle: string | null;
};

export type AnswerPart = { text: string } | { cite: string[] };

export type AnswerBody = { outside: boolean; later: boolean; parts: AnswerPart[] };

/** "[S1]", "[S1, S4]", and "[from S6, S10]" as it sometimes writes it */
const CITE = /\[\s*(?:(?:ข้อมูล|อ้างอิง|แหล่งที่มา|ที่มา|จาก|sources?|from|see|ref)[\s:]*){0,3}S\d+(?:\s*(?:[,;–-]|and|และ)\s*S?\d+)*\s*\]/g;

/** "[S1]–[S99]" written as two marks: the same as one range. */
const APART = /\[\s*S(\d+)\s*\]\s*(?:[–-]|to|ถึง)\s*\[\s*S(\d+)\s*\]/g;

/** A sentence saying the material does not mention something has no line to point at. */
const NOT_THERE =
  /ไม่(?:มี|ได้)(?:การ)?\s*(?:กล่าวถึง|พูดถึง|ระบุ|อธิบาย)|ไม่มีแหล่งอ้างอิง|(?:not|never|n't) (?:directly |explicitly )?(?:mention|cover|discuss|address|explain)|no (?:mention|source)/i;

/** "[S1]", "[S1, S4]" and "[S2-S4]" → the ids named. */
function idsOf(mark: string): string[] {
  const out: string[] = [];
  const range = /S?(\d+)\s*[–-]\s*S?(\d+)/g;
  const rest = mark.replace(range, (_, a: string, b: string) => {
    // half the material is not a place
    if (Number(b) - Number(a) > 12) return " ";
    for (let n = Number(a); n <= Math.min(Number(b), Number(a) + 6); n++) out.push(`S${n}`);
    return " ";
  });
  for (const m of rest.matchAll(/\d+/g)) out.push(`S${m[0]}`);
  return out;
}

/** What was written, read as text and citations. Works on a half-finished answer too. */
export function readAnswer(raw: string, streaming: boolean): AnswerBody {
  let text = raw;
  const outside = text.includes(OUTSIDE);
  const later = text.includes(LATER);
  for (const mark of [OUTSIDE, LATER]) {
    const at = text.indexOf(mark);
    if (at < 0) continue;
    // a sentence written before the mark only says in other words what the notice says
    const before = text.slice(0, at);
    text = (before.length < 240 && !CITE.test(before) ? "" : before) + text.slice(at + mark.length);
    CITE.lastIndex = 0;
    text = text.split(mark).join("");
  }
  // a mark or a citation that has only half arrived
  if (streaming) text = text.replace(/\[+[^\]]{0,24}\]?$/, "");
  text = text.trimStart().replace(APART, "[S$1-S$2]");

  const parts: AnswerPart[] = [];
  let last = 0;
  for (const m of text.matchAll(CITE)) {
    const between = text.slice(last, m.index);
    const sentence = text.slice(0, m.index).split(/[.!?\n]\s/).at(-1)!;
    if (NOT_THERE.test(sentence) || !idsOf(m[0]).length) {
      if (between.trim()) parts.push({ text: between.trimEnd() });
      last = m.index + m[0].length;
      continue;
    }
    const prev = parts.at(-1);
    // marks side by side, or with only a comma between them, are one group
    if (prev && "cite" in prev && !between.replace(/[\s,]/g, "")) prev.cite.push(...idsOf(m[0]));
    else {
      if (between) parts.push({ text: between });
      parts.push({ cite: idsOf(m[0]) });
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return { outside, later, parts };
}

/** The passages a group names: the ones that exist, each place once. */
export function placesOf(cite: string[], byId: Map<string, AnswerSource>): AnswerSource[] {
  const seen = new Set<string>();
  const out: AnswerSource[] = [];
  for (const id of cite) {
    const s = byId.get(id);
    if (!s) continue;
    const key = `${s.courseSlug}|${s.documentId}|${s.chapterId}|${s.itemId ?? ""}|${s.file?.url ?? ""}|${s.page}|${s.sec === null ? "" : Math.floor(s.sec / 20)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}
