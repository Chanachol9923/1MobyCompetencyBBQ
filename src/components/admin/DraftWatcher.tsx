"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, Sparkles, TriangleAlert, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { draftPercent, dropQuestionDraft, useQuestionDrafts } from "./question-drafts";

/**
 * Follows an administrator who left a course while the AI was drafting its
 * test: how far it is, then where to check the questions.
 */
export function DraftWatcher() {
  const { tt } = useT();
  const pathname = usePathname();
  // on the course's own page the list itself shows it
  const drafts = useQuestionDrafts().filter((d) => pathname !== `/admin/lms/${d.courseId}`);
  if (!drafts.length) return null;
  return (
    <div className="fixed bottom-24 right-4 z-30 flex w-[min(340px,calc(100vw-32px))] flex-col gap-2 lg:bottom-6 lg:right-6">
      {drafts.map((d) => {
        const percent = draftPercent(d);
        const href = `/admin/lms/${d.courseId}?section=test`;
        return (
          <div
            key={d.courseId}
            role="status"
            className="animate-chat-in relative overflow-hidden rounded-xl border border-line bg-white shadow-lg"
          >
            <div className="flex items-start gap-3 p-3.5">
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full",
                  d.status === "done" ? "bg-success text-white" : d.status === "failed" ? "bg-accent/10 text-accent" : "bg-brand-tint text-brand",
                )}
              >
                {d.status === "done" ? <Check size={16} /> : d.status === "failed" ? <TriangleAlert size={15} /> : <Sparkles size={15} />}
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium text-ink">
                  {d.status === "done"
                    ? tt(`The AI has drafted ${d.questions.length} questions`, `AI ร่างข้อสอบเสร็จแล้ว ${d.questions.length} ข้อ`)
                    : d.status === "failed"
                      ? tt("The questions could not be drafted", "ร่างข้อสอบไม่สำเร็จ")
                      : tt(`The AI is drafting questions · ${percent}%`, `AI กำลังร่างข้อสอบ · ${percent}%`)}
                </p>
                <p className="truncate text-xs text-muted">{d.title}</p>
                {d.status === "running" ? null : (
                  <Link href={href} className="mt-1.5 inline-flex min-h-8 items-center font-medium text-brand hover:underline">
                    {d.status === "done" ? tt("Check the questions", "ไปตรวจข้อสอบ") : tt("Try again", "ลองอีกครั้ง")}
                  </Link>
                )}
              </div>
              {d.status === "failed" ? (
                <button
                  type="button"
                  aria-label={tt("Close", "ปิด")}
                  onClick={() => dropQuestionDraft(d.courseId)}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink"
                >
                  <X size={15} />
                </button>
              ) : null}
            </div>
            {d.status === "running" ? (
              <span
                aria-hidden
                className="ai-bar absolute inset-x-0 bottom-0 h-1 origin-left bg-brand transition-transform duration-700"
                style={{ transform: `scaleX(${Math.max(4, percent) / 100})` }}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
