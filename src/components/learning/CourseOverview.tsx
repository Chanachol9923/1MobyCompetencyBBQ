"use client";

import { ClipboardCheck, FileText, PlayCircle } from "lucide-react";
import { useT } from "@/lib/i18n";
import { pick } from "./model";
import type { PlayerChapter } from "@/server/learning";
import type { Biome } from "@/components/idp/biomes";

/**
 * What a course holds, seen before the pre-test (owner, 2026-12-19: on coming
 * into a course the person should see all of it first; then: not too much, with
 * room to breathe). The course, one line of facts, the one button, and its
 * chapters with the names of what is in each.
 */
export function CourseOverview({
  title,
  description,
  chapters,
  biome,
  goal,
  onStart,
}: {
  title: string;
  description: string | null;
  chapters: PlayerChapter[];
  biome: Biome;
  /** the plan goal this course is for, if it is: "People, level 3 to 4" */
  goal: string | null;
  onStart: () => void;
}) {
  const { tt, lang } = useT();
  const minutes = chapters.reduce((a, c) => a + c.minutes, 0);
  const facts = [
    tt(`${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"}`, `${chapters.length} บท`),
    minutes ? (minutes >= 60 ? tt(`${Math.floor(minutes / 60)} h ${minutes % 60} min`, `${Math.floor(minutes / 60)} ชม. ${minutes % 60} นาที`) : tt(`${minutes} min`, `${minutes} นาที`)) : null,
    tt("Certificate", "มีใบรับรอง"),
  ].filter(Boolean);

  return (
    <div className="rounded-2xl border border-line bg-card px-6 py-8 shadow-[0_1px_2px_rgb(16_24_40/.05)] lg:px-10 lg:py-10">
      {goal ? (
        <p className="text-xs font-semibold" style={{ color: biome.main }}>
          {tt("In your development plan", "อยู่ในแผนพัฒนาของคุณ")} · {goal}
        </p>
      ) : null}
      <h1 className="mt-2 text-balance text-2xl font-bold leading-snug tracking-tight text-ink lg:text-[28px]">{title}</h1>
      {description ? <p className="mt-3 line-clamp-3 max-w-[60ch] text-[15px] leading-relaxed text-muted">{description}</p> : null}
      <p className="mt-3 text-sm text-muted">{facts.join(" · ")}</p>

      <div className="mt-8">
        <button
          type="button"
          onClick={onStart}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-base font-bold text-white transition-transform active:translate-y-0.5"
          style={{ background: biome.main, boxShadow: `0 4px 0 ${biome.edge}` }}
        >
          <ClipboardCheck size={18} /> {tt("Start the pre-test", "เริ่มทำแบบทดสอบก่อนเรียน")}
        </button>
        <p className="mt-3 text-sm text-muted">{tt("Taken once, no pass mark.", "ทำครั้งเดียว ไม่มีเกณฑ์ผ่าน")}</p>
      </div>

      <section aria-labelledby="inside" className="mt-10 border-t border-line pt-8">
        <h2 id="inside" className="text-sm font-bold text-ink">
          {tt("In this course", "ในคอร์สนี้")}
        </h2>
        <ol className="mt-5 space-y-6">
          {chapters.map((c, i) => (
            <li key={c.id} className="flex gap-4">
              <span className="grid h-7 shrink-0 place-items-center rounded-full px-2.5 text-xs font-bold text-white" style={{ background: biome.main }}>
                Ch.{i + 1}
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-[15px] font-semibold leading-snug text-ink">{pick(lang, c.titleEn, c.titleTh)}</p>
                {c.items.length > 1 ? (
                  <ul className="mt-2 space-y-1.5">
                    {c.items.map((it) => {
                      const Icon = it.kind === "VIDEO" ? PlayCircle : FileText;
                      return (
                        <li key={it.id} className="flex items-start gap-2 text-sm text-muted">
                          <Icon size={15} className="mt-0.5 shrink-0" aria-label={it.kind === "VIDEO" ? tt("Video", "วิดีโอ") : tt("Document", "เอกสาร")} />
                          <span className="min-w-0">{pick(lang, it.titleEn, it.titleTh)}</span>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
