"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ActionResult, Bilingual } from "@/components/admin/admin-types";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-state";

/**
 * Taking back what an administrator just did.
 *
 * Two kinds of action, two ways:
 * - One with an opposite (hide and show, an edit and the values before it)
 *   happens at once, and undoing it runs the opposite. See `undoable`.
 * - One without (a delete, a refund) waits a few seconds before it is sent, so
 *   undoing it simply means it never happened. See `hold`.
 *
 * The button on the toast and Ctrl+Z both take back the latest one; pressing
 * again takes back the one before. The list belongs to the page: leaving it
 * sends what was waiting and starts over, so Ctrl+Z never changes something
 * that is no longer in sight.
 */

export const HOLD_MS = 8000;
const KEEP = 20;

type Entry = { undo: () => void; at: number };
type Held = { timer: number; send: () => void };

type UndoState = {
  /** say how an action went, with a way back when the result carries one */
  report: (result: ActionResult) => void;
  /** say it is done now, do it in a moment; `id` is the thing it is done to */
  hold: (job: { id: string; saying: Bilingual; commit: () => Promise<ActionResult> }) => void;
  /** when the latest action that can be taken back was done; 0 when there is none */
  latestAt: () => number;
  /** things a held action is about to change, for lists to show as changed */
  held: ReadonlySet<string>;
};

const UndoContext = createContext<UndoState | null>(null);

/** Runs an action, and remembers how to take it back if it worked. */
export const undoable =
  (run: () => Promise<ActionResult>, back: (id: string) => Promise<ActionResult>) =>
  async (): Promise<ActionResult> => {
    const res = await run();
    return res.ok ? { ...res, undo: () => back(res.id ?? "") } : res;
  };

/** Typing has its own undo, and a dialog covers what would change behind it. */
export function undoKeyIsFree(e: KeyboardEvent) {
  const el = e.target instanceof HTMLElement ? e.target : null;
  return !(
    el?.closest("input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=true]") ||
    document.querySelector("[role=dialog], [role=alertdialog]")
  );
}

/** By the key's place, because on a Thai layout it does not type a "z". */
export const isUndoKey = (e: KeyboardEvent) =>
  (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === "KeyZ";

export function UndoProvider({ children }: { children: ReactNode }) {
  const { notify, dropUndoToast } = useUi();
  const { tt } = useT();
  const router = useRouter();
  const pathname = usePathname();

  const entries = useRef<Entry[]>([]);
  const waiting = useRef(new Map<string, Held>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [held, setHeld] = useState<ReadonlySet<string>>(() => new Set());

  const say = useRef({ notify, tt });
  say.current = { notify, tt };

  const lost = useCallback(() => {
    const { notify, tt } = say.current;
    notify(
      tt("No answer from the server. Check the connection and try again.", "ติดต่อระบบไม่ได้ กรุณาตรวจการเชื่อมต่อแล้วลองใหม่"),
      "error",
    );
  }, []);

  const push = useCallback((entry: Entry) => {
    entries.current = [...entries.current.slice(1 - KEEP), entry];
  }, []);
  /** false when it was already taken back or is out of reach */
  const take = useCallback((entry: Entry) => {
    const had = entries.current.includes(entry);
    entries.current = entries.current.filter((e) => e !== entry);
    return had;
  }, []);
  const release = useCallback((id: string) => {
    setHeld((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  }, []);

  const report = useCallback(
    (result: ActionResult) => {
      const { notify, tt } = say.current;
      if (!result.ok) return notify(tt(result.error.en, result.error.th), "error");
      const back = result.undo;
      if (!back) return notify(tt(result.message.en, result.message.th));
      const entry: Entry = {
        at: Date.now(),
        undo: () => {
          if (!take(entry)) return;
          // one at a time, so two quick presses take back two things in order
          queue.current = queue.current.then(async () => {
            try {
              const res = await back();
              const { notify, tt } = say.current;
              if (res.ok) notify(tt(`Undone. ${res.message.en}`.trim(), `เลิกทำแล้ว ${res.message.th}`.trim()));
              else notify(tt(`Could not undo. ${res.error.en}`, `เลิกทำไม่ได้ ${res.error.th}`), "error");
              router.refresh();
            } catch {
              lost();
            }
          });
        },
      };
      push(entry);
      notify(tt(result.message.en, result.message.th), "success", { undo: entry.undo });
    },
    [lost, push, router, take],
  );

  const hold = useCallback<UndoState["hold"]>(
    ({ id, saying, commit }) => {
      if (waiting.current.has(id)) return;
      const { notify, tt } = say.current;
      const entry: Entry = {
        at: Date.now(),
        undo: () => {
          const job = waiting.current.get(id);
          if (!take(entry) || !job) return;
          window.clearTimeout(job.timer);
          waiting.current.delete(id);
          release(id);
          const { notify, tt } = say.current;
          notify(tt("Undone. Nothing was changed.", "เลิกทำแล้ว ไม่มีอะไรเปลี่ยน"));
        },
      };
      const send = () => {
        const job = waiting.current.get(id);
        if (!job) return;
        window.clearTimeout(job.timer);
        waiting.current.delete(id);
        take(entry);
        void commit()
          .then((res) => {
            if (res.ok) {
              // the list without it has to arrive first, or it would flash back
              window.setTimeout(() => release(id), 4000);
              router.refresh();
            } else {
              release(id);
              const { notify, tt } = say.current;
              notify(tt(res.error.en, res.error.th), "error");
            }
          })
          .catch(() => {
            release(id);
            lost();
          });
      };
      waiting.current.set(id, { timer: window.setTimeout(send, HOLD_MS), send });
      setHeld((s) => new Set(s).add(id));
      push(entry);
      notify(tt(saying.en, saying.th), "success", { undo: entry.undo, holdMs: HOLD_MS });
    },
    [lost, push, release, router, take],
  );

  // leaving the page: send what was waiting, forget the rest
  useEffect(() => {
    const jobs = waiting.current;
    return () => {
      for (const job of [...jobs.values()]) job.send();
      entries.current = [];
      dropUndoToast();
    };
  }, [pathname, dropUndoToast]);

  // closing the tab would cut the request off, so the browser asks first
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (!waiting.current.size) return;
      for (const job of [...waiting.current.values()]) job.send();
      e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!isUndoKey(e) || e.defaultPrevented || !undoKeyIsFree(e)) return;
      const last = entries.current.at(-1);
      if (!last) return;
      e.preventDefault();
      last.undo();
    };
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const latestAt = useCallback(() => entries.current.at(-1)?.at ?? 0, []);
  const value = useMemo(() => ({ report, hold, held, latestAt }), [report, hold, held, latestAt]);
  return <UndoContext.Provider value={value}>{children}</UndoContext.Provider>;
}

export function useUndo() {
  const ctx = useContext(UndoContext);
  if (!ctx) throw new Error("useUndo must be used inside <UndoProvider>");
  return ctx;
}
