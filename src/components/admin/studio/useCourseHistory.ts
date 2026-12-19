"use client";

import { useEffect, useReducer, useRef } from "react";
import { chapterPayload, type ChapterDraft } from "@/components/admin/studio/chapter-draft";
import type { QuestionRow } from "@/components/admin/CourseTestEditor";
import type { CourseDraft } from "@/components/admin/studio/course-draft";
import type { CourseSection } from "@/components/admin/studio/sections";

const STEPS = 100;
/** keys pressed closer together than this are one step */
const TYPING_MS = 800;

type Snap = { draft: CourseDraft; rows: QuestionRow[] | null };
/** `section` is where the change was made, so going back over it shows it. */
type Step = Snap & { section: CourseSection };

/** What a person can change. Ids, progress and which row is open are not it. */
const contentOf = ({ draft, rows }: Snap) =>
  JSON.stringify([
    { ...draft, chapters: draft.chapters.map((ch, n) => ({
        ...chapterPayload(ch, n + 1),
        id: ch.uid,
        items: ch.items.map((i) => ({
          ...i,
          id: i.uid,
          // a file on its way counts by its name: choosing it is one step, its arrival none
          media: i.upload?.name ?? i.media?.url ?? "",
          upload: null,
          uploadError: null,
        })),
        // by key, not by address: adding a file is one step, its arrival is none
        files: ch.files.map((f) => [f.key, f.name]),
      })) },
    rows,
  ]);
const shapeOf = ({ draft, rows }: Snap) =>
  [...draft.chapters.flatMap((c) => [c.uid, ...c.items.map((i) => i.uid), ...c.files.map((f) => f.key)]), "|", ...(rows ?? []).map((r) => r.key)].join();

/**
 * Undo and redo for everything the course editor holds: details, chapters and
 * test questions are one line of steps, because to the person they are one
 * course. Steps are found by comparing what is on screen with what was there
 * before, so no field has to report to it.
 */
export function useCourseHistory({
  draft,
  rows,
  section,
  restore,
}: Snap & {
  section: CourseSection;
  restore: (snap: Snap, section: CourseSection) => void;
}) {
  const past = useRef<Step[]>([]);
  const future = useRef<Step[]>([]);
  const now = useRef<Snap>({ draft, rows });
  const changedAt = useRef(0);
  const [, render] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const before = now.current;
    const next = { draft, rows };
    now.current = next;
    // the questions arriving from the server are not something that was done
    if (before.rows === null || contentOf(before) === contentOf(next)) return;
    const at = Date.now();
    const typing = at - changedAt.current < TYPING_MS && past.current.length > 0 && shapeOf(before) === shapeOf(next);
    changedAt.current = at;
    if (!typing) past.current = [...past.current.slice(1 - STEPS), { ...before, section }];
    future.current = [];
    render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, rows]);

  const go = (from: typeof past, to: typeof past) => {
    const step = from.current.at(-1);
    if (!step) return;
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, { ...now.current, section: step.section }];
    now.current = { draft: step.draft, rows: step.rows };
    // the next key pressed starts a step of its own
    changedAt.current = 0;
    restore(now.current, step.section);
    render();
  };

  return {
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    undo: () => go(past, future),
    redo: () => go(future, past),
    /** when the last change was made */
    changedAt: () => changedAt.current,
    /**
     * Something the system did to chapters, such as a file that finished
     * uploading or an id given by a save. It is true at every step, so it is
     * written into all of them and is never a step itself.
     */
    everywhere(fn: (chapters: ChapterDraft[]) => ChapterDraft[]) {
      const apply = <T extends Snap>(s: T): T => ({ ...s, draft: { ...s.draft, chapters: fn(s.draft.chapters) } });
      past.current = past.current.map(apply);
      future.current = future.current.map(apply);
      now.current = apply(now.current);
    },
    /** chapters that can still come back, beside the ones on screen */
    chapters: () => [...past.current, ...future.current].flatMap((s) => s.draft.chapters),
    /** nothing before this can be returned to */
    clear() {
      past.current = [];
      future.current = [];
      render();
    },
  };
}
