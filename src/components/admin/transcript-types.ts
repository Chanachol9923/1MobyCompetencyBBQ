/** Shapes for the subtitle controls in the learning admin (kept out of the "use server" module). */

export type TranscriptState = {
  status: "PENDING" | "PROCESSING" | "READY" | "FAILED";
  /** how far the listening has got, 0-100 */
  percent: number;
  /** what the AI is doing now: hearing the words, fixing misheard ones, writing the summary */
  stage: "queue" | "listen" | "fix" | "summary" | "done" | "failed";
  /** subtitle lines so far */
  cues: number;
  error: string | null;
  hasSummary: boolean;
  summaryError: string | null;
  /** lines the AI check changed */
  corrected: number;
  /** false until TYPHOON_API_KEY is set */
  enabled: boolean;
};

/** How far the AI has read a PDF. */
export type ReadingState = {
  status: "PENDING" | "PROCESSING" | "READY" | "FAILED";
  pagesRead: number;
  pages: number | null;
};

export type TranscriptAdminCue = {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  edited: boolean;
  /** what speech recognition heard, when the AI check changed the line */
  rawText: string | null;
};
