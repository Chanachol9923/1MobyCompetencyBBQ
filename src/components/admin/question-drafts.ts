"use client";

import { useSyncExternalStore } from "react";
import type { Bilingual } from "@/components/admin/admin-types";
import type { BankQuestion } from "@/server/course-questions-admin";

/**
 * AI drafts of course tests, kept outside any page: the writing goes on while
 * the administrator works elsewhere in the system, and what it wrote waits here
 * (also through a reload) until the course's test page picks it up.
 *
 * It runs from this tab, part by part, so closing the tab does stop it.
 */
export type QuestionDraft = {
  courseId: string;
  title: string;
  status: "running" | "done" | "failed";
  part: number;
  /** how many parts; 0 until the first has answered */
  parts: number;
  questions: BankQuestion[];
  error?: Bilingual;
};

const KEY = "1moby-question-drafts";
const NONE: QuestionDraft[] = [];
let drafts: QuestionDraft[] | null = null;
const listeners = new Set<() => void>();

function all(): QuestionDraft[] {
  if (drafts) return drafts;
  if (typeof window === "undefined") return NONE;
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as QuestionDraft[];
    drafts = kept.filter((d) => d.status === "done");
  } catch {
    drafts = [];
  }
  return drafts;
}

function set(next: QuestionDraft[]) {
  drafts = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next.filter((d) => d.status === "done")));
  } catch {
    // it stays until the page is reloaded
  }
  listeners.forEach((l) => l());
}

const patch = (courseId: string, p: Partial<QuestionDraft>) =>
  set(all().map((d) => (d.courseId === courseId ? { ...d, ...p } : d)));

const warn = (e: BeforeUnloadEvent) => e.preventDefault();

const LOST: Bilingual = {
  en: "The AI did not answer. Please try again.",
  th: "AI ไม่ตอบกลับ กรุณาลองใหม่อีกครั้ง",
};

export async function startQuestionDraft(course: { id: string; title: string }, asked: string[]) {
  if (all().some((d) => d.courseId === course.id && d.status === "running")) return;
  set([
    ...all().filter((d) => d.courseId !== course.id),
    { courseId: course.id, title: course.title, status: "running", part: 0, parts: 0, questions: [] },
  ]);
  window.addEventListener("beforeunload", warn);
  let error: Bilingual | undefined;
  const questions: BankQuestion[] = [];
  for (let part = 0, parts = 1; part < parts; part++) {
    try {
      const res = await fetch("/api/admin/draft-questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courseId: course.id,
          part,
          avoid: [...asked, ...questions.map((q) => q.stemEn)].slice(-60),
        }),
      });
      const data = (await res.json()) as { parts?: number; questions?: BankQuestion[]; error?: Bilingual };
      if (res.ok && data.questions) {
        parts = data.parts ?? parts;
        questions.push(...data.questions);
      } else {
        error = data.error ?? LOST;
        // nobody is let in, or there is nothing to draft from: the other parts would say the same
        if (res.status !== 502) break;
        if (part === 0) parts = 3;
      }
    } catch {
      error = LOST;
      break;
    }
    patch(course.id, { part: part + 1, parts, questions: [...questions] });
  }
  patch(course.id, questions.length ? { status: "done", questions } : { status: "failed", error: error ?? LOST });
  if (!all().some((d) => d.status === "running")) window.removeEventListener("beforeunload", warn);
}

/** The test page has taken the questions in, or the failure has been read. */
export const dropQuestionDraft = (courseId: string) => set(all().filter((d) => d.courseId !== courseId));

export function useQuestionDrafts(): QuestionDraft[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    all,
    () => NONE,
  );
}

/** A part being written counts for a little, so the bar is seen to move from the start. */
export const draftPercent = (d: QuestionDraft) =>
  d.status === "done" ? 100 : d.parts ? Math.round((d.part / d.parts) * 100) : 0;
