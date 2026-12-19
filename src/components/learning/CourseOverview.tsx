"use client";

import { Award, Clock, ClipboardCheck, FileText, Flag, PlayCircle } from "lucide-react";
import { useT } from "@/lib/i18n";
import { pick } from "./model";
import { cn } from "@/lib/utils";
import { Moby } from "@/components/learning/Moby";
import type { PlayerChapter } from "@/server/learning";
import type { Biome } from "@/components/idp/biomes";

/**
 * What a course holds, seen before the pre-test (owner, 2026-12-19: on coming
 * into a course the person should see all of it first). The course, a few plain
 * facts, the one button, then its chapters with each video and document inside.
 */
export function CourseOverview({
  title,
  description,
  chapters,
  biome,
  passMark,
  goal,
  onStart,
}: {
  title: string;
  description: string | null;
  chapters: PlayerChapter[];
  biome: Biome;
  passMark: number;
  /** the plan goal this course is for, if it is: "People, level 3 to 4" */
  goal: string | null;
  onStart: () => void;
}) {
  const { tt, lang } = useT();
  const items = chapters.flatMap((c) => c.items);
  const videos = items.filter((i) => i.kind === "VIDEO").length;
  const docs = items.length - videos;
  const minutes = chapters.reduce((a, c) => a + c.minutes, 0);
  const time = minutes >= 60 ? tt(`${Math.floor(minutes / 60)} h ${minutes % 60} min`, `${Math.floor(minutes / 60)} ชม. ${minutes % 60} นาที`) : tt(`${minutes} min`, `${minutes} นาที`);

  const facts = [
    { icon: FileText, text: tt(`${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"}`, `${chapters.length} บท`) },
    videos ? { icon: PlayCircle, text: tt(`${videos} ${videos === 1 ? "video" : "videos"}`, `วิดีโอ ${videos}`) } : null,
    docs ? { icon: FileText, text: tt(`${docs} ${docs === 1 ? "document" : "documents"}`, `เอกสาร ${docs}`) } : null,
    minutes ? { icon: Clock, text: time } : null,
    { icon: Award, text: tt("Certificate", "ใบรับรอง") },
  ].filter(Boolean) as { icon: typeof FileText; text: string }[];

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgb(16_24_40/.05)]">
      {/* the course */}
      <div className="border-b border-line px-6 pb-6 pt-6 lg:px-8 lg:pt-7" style={{ background: `linear-gradient(180deg, ${biome.main}14, transparent)` }}>
        {goal ? (
          <p className="text-xs font-semibold" style={{ color: biome.main }}>
            {tt("In your development plan", "อยู่ในแผนพัฒนาของคุณ")} · {goal}
          </p>
        ) : null}
        <h1 className="mt-1 text-balance text-2xl font-bold leading-snug tracking-tight text-ink lg:text-[28px]">{title}</h1>
        {description ? <p className="mt-2 max-w-[65ch] text-[15px] leading-relaxed text-muted">{description}</p> : null}
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink">
          {facts.map((f) => (
            <li key={f.text} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <f.icon size={15} className="shrink-0 text-muted" />
              {f.text}
            </li>
          ))}
        </ul>

        {/* the one thing to do now */}
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <button
            type="button"
            onClick={onStart}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-base font-bold text-white transition-transform active:translate-y-0.5"
            style={{ background: biome.main, boxShadow: `0 4px 0 ${biome.edge}` }}
          >
            <ClipboardCheck size={18} /> {tt("Start the pre-test", "เริ่มทำแบบทดสอบก่อนเรียน")}
          </button>
          <p className="max-w-[44ch] text-sm leading-snug text-muted">
            {tt("Taken once, no pass mark. It opens chapter 1.", "ทำครั้งเดียว ไม่มีเกณฑ์ผ่าน ทำเสร็จแล้วบทที่ 1 จะเปิด")}
          </p>
        </div>
      </div>

      {/* how it goes */}
      <div className="flex items-end gap-3 px-6 pt-6 lg:px-8">
        <Moby land={biome.id} mood="talk" className="w-[64px] shrink-0" />
        <p className="relative mb-2 max-w-[52ch] rounded-2xl px-4 py-2.5 text-sm font-medium text-white" style={{ background: biome.main }}>
          <i aria-hidden className="absolute -left-1.5 bottom-4 size-3.5 rotate-45" style={{ background: biome.main }} />
          {tt(
            `Here is the way: a short pre-test, the chapters in order, then the post-test. ${passMark}% earns the certificate.`,
            `เส้นทางคือ แบบทดสอบก่อนเรียนสั้น ๆ เรียนทีละบทตามลำดับ แล้วทำแบบทดสอบหลังเรียน ได้ ${passMark}% รับใบรับรอง`,
          )}
        </p>
      </div>

      {/* what is inside */}
      <section aria-labelledby="inside" className="px-6 pb-7 pt-6 lg:px-8">
        <h2 id="inside" className="text-base font-bold text-ink">
          {tt("What's in this course", "เนื้อหาในคอร์สนี้")}
        </h2>
        <ol className="mt-3 space-y-0">
          <Step mark={<ClipboardCheck size={15} />} title={tt("Pre-test", "แบบทดสอบก่อนเรียน")} note={tt("Where you start from", "วัดจุดเริ่มต้น")} color={biome.main} />
          {chapters.map((c, i) => {
            const summary = pick(lang, c.summaryEn ?? "", c.summaryTh);
            return (
              <li key={c.id} className="relative pb-4 pl-11">
                <Rail />
                <span className="absolute left-0 top-0 grid size-8 place-items-center rounded-full text-sm font-bold text-white" style={{ background: biome.main }}>
                  {i + 1}
                </span>
                <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: biome.main }}>
                  {tt(`Chapter ${i + 1}`, `บทที่ ${i + 1}`)}
                  {c.minutes ? <span className="font-semibold normal-case tracking-normal text-muted"> · {tt(`${c.minutes} min`, `${c.minutes} นาที`)}</span> : null}
                </p>
                <p className="text-[15px] font-semibold leading-snug text-ink">{pick(lang, c.titleEn, c.titleTh)}</p>
                {summary ? <p className="mt-0.5 line-clamp-2 max-w-[65ch] text-sm text-muted">{summary}</p> : null}
                {c.items.length ? (
                  <ul className="mt-2 space-y-1.5">
                    {c.items.map((it, k) => {
                      const Icon = it.kind === "VIDEO" ? PlayCircle : FileText;
                      return (
                        <li key={it.id} className="flex items-start gap-2 text-sm text-ink">
                          {c.items.length > 1 ? <span className="w-6 shrink-0 pt-px tabular-nums text-xs font-semibold text-muted">{`${i + 1}.${k + 1}`}</span> : null}
                          <Icon size={15} className="mt-0.5 shrink-0" style={{ color: biome.main }} />
                          <span className="min-w-0 flex-1">
                            <span className="block leading-snug">{pick(lang, it.titleEn, it.titleTh)}</span>
                            <span className="block text-xs text-muted">
                              {it.kind === "VIDEO" ? tt("Video", "วิดีโอ") : tt("Document", "เอกสาร")}
                              {it.minutes ? ` · ${tt(`${it.minutes} min`, `${it.minutes} นาที`)}` : it.pages ? ` · ${tt(`${it.pages} pages`, `${it.pages} หน้า`)}` : ""}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
          <Step mark={<Flag size={15} />} title={tt("Post-test", "แบบทดสอบหลังเรียน")} note={tt(`${passMark}% earns the certificate`, `ได้ ${passMark}% รับใบรับรอง`)} color={biome.main} last />
        </ol>
      </section>
    </div>
  );
}

/** the line that joins one step to the next */
function Rail({ last }: { last?: boolean }) {
  return last ? null : <span aria-hidden className="absolute bottom-0 left-[15px] top-8 w-0.5 rounded bg-line" />;
}

function Step({ mark, title, note, color, last }: { mark: React.ReactNode; title: string; note: string; color: string; last?: boolean }) {
  return (
    <li className={cn("relative pl-11", !last && "pb-4")}>
      <Rail last={last} />
      <span className="absolute left-0 top-0 grid size-8 place-items-center rounded-full border-2 bg-card" style={{ borderColor: color, color }}>
        {mark}
      </span>
      <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color }}>
        {useT().tt("Test", "แบบทดสอบ")}
      </p>
      <p className="text-[15px] font-semibold leading-snug text-ink">{title}</p>
      <p className="text-sm text-muted">{note}</p>
    </li>
  );
}
