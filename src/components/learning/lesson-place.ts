/**
 * A place in a course: a moment of a chapter's video, a page or a line of a
 * document. Asked for by a citation in an assistant answer, a quiz, or a mark
 * after a failed test, and shown by the course page.
 */
export type LessonPlace = {
  chapterId?: string | null;
  /** which piece of the chapter; the first one when left out */
  itemId?: string | null;
  documentId?: string | null;
  /** a PDF that comes with the chapter: it opens in the note, and the lesson stays where it is */
  file?: string | null;
  /** seconds into the video */
  sec?: number | null;
  page?: number | null;
  /** the words to show highlighted */
  quote?: string | null;
};

/** A place that was asked for; `n` grows, so asking for the same one again works. */
export type PlaceRequest = LessonPlace & {
  n: number;
  /** start its video, from wherever it was left */
  play?: boolean;
};

/** Where the learner is now, kept up to date by whatever is open. */
export type Whereabouts = { sec?: number; page?: number };

/** 72 → "1:12" */
export const clock = (sec: number) =>
  `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
