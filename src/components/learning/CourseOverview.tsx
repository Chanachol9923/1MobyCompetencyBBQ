"use client";

import { Award, Check, ClipboardCheck, FileText, Lock, MessageCircle, PlayCircle } from "lucide-react";
import { useT } from "@/lib/i18n";
import { numberedChapter } from "@/lib/chapter-name";
import { cn } from "@/lib/utils";
import { pick } from "./model";
import { TrailScene } from "./TrailScene";
import type { PlayerChapter } from "@/server/learning";
import type { Biome } from "@/components/idp/biomes";

/**
 * The course before the pre-test (owner, 2026-12-19, with a picture to follow):
 * a banner with the side, the course and its progress over the land's picture;
 * under it the course content, chapter by chapter with every video and document
 * numbered 01, 02 on a line; beside it one card with the next step and its
 * button.
 */
export function CourseOverview({
  side,
  title,
  description,
  chapters,
  biome,
  passMark,
  goal,
  ai,
  onStart,
  started,
}: {
  /** Core, Functional or Managerial */
  side: string;
  title: string;
  description: string | null;
  chapters: PlayerChapter[];
  biome: Biome;
  passMark: number;
  /** the plan goal this course is for, if it is: "People, level 3 to 4" */
  goal: string | null;
  /** Moby can be asked in this course */
  ai: boolean;
  onStart: () => void;
  /** after the pre-test, when its stop is pressed to look back (owner, 2026-12-19):
   *  the same overview, with where the person stands and the way on */
  started?: {
    preScore: number | null;
    cleared: number;
    isDone: (chapterId: string) => boolean;
    isLocked: (chapterId: string) => boolean;
    onContinue: () => void;
    onOpen: (chapterId: string, itemId: string) => void;
  };
}) {
  const { tt, lang } = useT();
  const steps = chapters.length + 2;
  const minutes = chapters.reduce((a, c) => a + c.minutes, 0);
  const files = chapters.some((c) => c.files.length);
  const cleared = started?.cleared ?? 0;
  const percent = Math.round((cleared / steps) * 100);
  let n = 0;

  return (
    <div>
      {/* the course */}
      <header className="relative isolate overflow-hidden rounded-3xl">
        <TrailScene land={biome.id} className="absolute inset-0 -z-10 size-full" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-white/95 via-white/75 to-white/0 max-md:via-white/85" />
        <div className="max-w-[620px] px-6 py-9 sm:px-10 sm:py-12">
          <p className="text-sm font-bold uppercase tracking-[0.14em]" style={{ color: biome.main }}>
            {side}
          </p>
          <h1 className="mt-2 text-balance text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[34px]">{title}</h1>
          {description ? <p className="mt-3 max-w-[56ch] text-[15px] leading-relaxed text-ink/75">{description}</p> : null}
          <div className="mt-6 max-w-[440px] rounded-2xl bg-white/85 px-4 py-3 shadow-[0_1px_3px_rgb(16_24_40/.08)]">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-ink/80">{tt(`Course progress: ${cleared} / ${steps} steps`, `ความคืบหน้า: ${cleared} / ${steps} ขั้น`)}</span>
              <span className="whitespace-nowrap font-semibold text-ink">{started ? tt(`${percent}% complete`, `${percent}%`) : tt("Not started", "ยังไม่เริ่ม")}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/10">
              <div className="h-full rounded-full" style={{ width: `${percent}%`, background: biome.main }} />
            </div>
          </div>
        </div>
      </header>

      {/* once begun, the trail stands beside this on the page, so it is one
          column: the pre-test's result on a line, then the content */}
      <div className={cn("mt-8 grid gap-8", !started && "xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start")}>
        {/* what is in it */}
        <section aria-labelledby="content" className={started ? "order-2" : "max-xl:order-2"}>
          <h2 id="content" className="text-xl font-bold text-ink">
            {tt("Course content", "เนื้อหาในคอร์ส")}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {[
              tt(`${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"}`, `${chapters.length} บท`),
              minutes ? (minutes >= 60 ? tt(`${Math.floor(minutes / 60)} h ${minutes % 60} min`, `${Math.floor(minutes / 60)} ชม. ${minutes % 60} นาที`) : tt(`${minutes} min`, `${minutes} นาที`)) : null,
              started ? null : tt("opens after the pre-test", "เปิดหลังทำแบบทดสอบก่อนเรียน"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>

          <div className="mt-6 space-y-7">
            {chapters.map((c, i) => (
              <div key={c.id}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="min-w-0 text-[13px] font-bold uppercase tracking-wide text-ink">
                    {numberedChapter(tt(`Chapter ${i + 1}`, `บทที่ ${i + 1}`), pick(lang, c.titleEn, c.titleTh))}
                  </h3>
                  <span className="shrink-0 whitespace-nowrap rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">
                    {tt(`${c.items.length} ${c.items.length === 1 ? "item" : "items"}`, `${c.items.length} ชิ้น`)} · {started
                      ? started.isDone(c.id)
                        ? tt("Completed", "เรียนจบแล้ว")
                        : started.isLocked(c.id)
                          ? tt("Locked", "ยังล็อก")
                          : tt("Open", "เรียนได้เลย")
                      : i === 0
                        ? tt("First", "บทแรก")
                        : tt("Locked", "ยังล็อก")}
                  </span>
                </div>
                <ol className="mt-3 space-y-2.5">
                  {c.items.map((it) => {
                    n += 1;
                    const video = it.kind === "VIDEO";
                    const open = started && !started.isLocked(c.id);
                    const length = it.minutes ? tt(`${it.minutes} min`, `${it.minutes} นาที`) : it.pages ? tt(`${it.pages} pages`, `${it.pages} หน้า`) : null;
                    return (
                      <li key={it.id} className="relative flex items-stretch gap-3">
                        {/* the line it is on */}
                        <span aria-hidden className="relative w-5 shrink-0">
                          <span className="absolute -bottom-2.5 -top-2.5 left-1/2 w-px -translate-x-1/2 border-l border-dashed border-ink/20" />
                          <span className="absolute left-1/2 top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-card" style={{ borderColor: it.done ? biome.main : "#c3ccd6" }} />
                        </span>
                        <button
                          type="button"
                          disabled={!open}
                          onClick={() => open && started.onOpen(c.id, it.id)}
                          className="flex min-w-0 flex-1 items-center gap-4 rounded-2xl border border-line bg-card px-4 py-3.5 text-left shadow-[0_1px_2px_rgb(16_24_40/.04)] transition-[box-shadow,transform] duration-150 enabled:hover:shadow-[0_4px_14px_rgb(16_24_40/.1)] enabled:active:scale-[.99] disabled:cursor-default"
                        >
                          <span className="w-9 shrink-0 text-2xl font-bold tabular-nums leading-none" style={{ color: biome.main }}>
                            {String(n).padStart(2, "0")}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{pick(lang, it.titleEn, it.titleTh)}</p>
                            <p className="mt-0.5 text-xs text-muted">
                              {video ? tt("Video", "วิดีโอ") : tt("Document", "เอกสาร")}
                              {length ? ` · ${length}` : ""}
                            </p>
                          </div>
                          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-muted">
                            {it.done ? <Check size={16} strokeWidth={3} style={{ color: biome.main }} /> : open ? <PlayCircle size={17} style={{ color: biome.main }} /> : <Lock size={15} />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        </section>

        {/* the next step */}
        {started ? (
          <div className="order-1 flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl border border-line bg-card px-5 py-4 shadow-[0_1px_3px_rgb(16_24_40/.06)]">
            <span className="grid size-11 shrink-0 place-items-center rounded-full text-white" style={{ background: biome.main }}>
              <ClipboardCheck size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted">{tt("Your pre-test", "แบบทดสอบก่อนเรียนของคุณ")}</p>
              <p className="text-2xl font-bold tabular-nums leading-tight text-ink">{started.preScore ?? 0}%</p>
            </div>
            <button
              type="button"
              onClick={started.onContinue}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-[15px] font-bold text-white transition-transform active:translate-y-0.5"
              style={{ background: biome.main, boxShadow: `0 4px 0 ${biome.edge}` }}
            >
              {tt("Continue learning", "เรียนต่อ")} <PlayCircle size={18} />
            </button>
          </div>
        ) : (
        <aside className="max-xl:order-1 xl:sticky xl:top-[88px]">
          <div className="rounded-3xl border border-line bg-card p-5 shadow-[0_8px_28px_rgb(16_24_40/.08)]">
            <p className="text-[15px] font-bold text-ink">{tt("Start here · Step 1", "เริ่มที่นี่ · ขั้นที่ 1")}</p>
            <div className="mt-4 grid aspect-[16/9] place-items-center overflow-hidden rounded-2xl max-xl:hidden" style={{ background: `linear-gradient(135deg, ${biome.bright}, ${biome.main})` }}>
              <span className="grid size-16 place-items-center rounded-full bg-white/90 shadow-lg" style={{ color: biome.main }}>
                <ClipboardCheck size={30} />
              </span>
            </div>
            <p className="mt-4 text-base font-semibold text-ink">{tt("Pre-test", "แบบทดสอบก่อนเรียน")}</p>
            <p className="mt-0.5 text-sm text-muted">{tt("You take it once and cannot fail it. It opens chapter 1.", "ทำครั้งเดียว ไม่มีสอบตก ทำเสร็จแล้วบทที่ 1 จะเปิด")}</p>
            <button
              type="button"
              onClick={onStart}
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-white transition-transform active:translate-y-0.5"
              style={{ background: biome.main, boxShadow: `0 4px 0 ${biome.edge}` }}
            >
              {tt("Start the pre-test", "เริ่มทำแบบทดสอบก่อนเรียน")} <PlayCircle size={18} />
            </button>
            <ul className="mt-5 space-y-2.5 border-t border-line pt-4 text-sm text-ink/80">
              <Meta icon={<Award size={16} />} text={tt(`Certificate at ${passMark}% in the post-test`, `สอบหลังเรียนได้ ${passMark}% รับใบรับรอง`)} />
              {files ? <Meta icon={<FileText size={16} />} text={tt("Slides and files to take away", "มีสไลด์และไฟล์ให้ดาวน์โหลด")} /> : null}
              {ai ? <Meta icon={<MessageCircle size={16} />} text={tt("Ask Moby while you learn", "ถามโมบี้ได้ระหว่างเรียน")} /> : null}
              {goal ? <Meta icon={<Check size={16} />} text={`${tt("In your plan", "อยู่ในแผนของคุณ")}: ${goal}`} /> : null}
            </ul>
          </div>
        </aside>
        )}
      </div>
    </div>
  );
}

function Meta({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <li className={cn("flex items-start gap-2.5")}>
      <span className="mt-0.5 shrink-0 text-muted">{icon}</span>
      <span className="min-w-0">{text}</span>
    </li>
  );
}
