"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Flag,
  Lock,
  Play,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { categoryDictKey, coverClass, coverPicture, pick } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { JourneyStop, PathStepView, PathView } from "@/server/journeys";
import { ChestArt } from "./ChestArt";

/** A colour per section, taken in turn: face, edge, and the pale one for stops still ahead. */
const TONES: Tone[] = [
  { face: "#006bff", edge: "#004fc0", pale: "#dceaff", paleEdge: "#b9d4ff" },
  { face: "#008a11", edge: "#00660c", pale: "#d8f5db", paleEdge: "#b0e5b6" },
  { face: "#d4410e", edge: "#a52f06", pale: "#ffe4d9", paleEdge: "#ffc9b3" },
];
const GREY = { face: "#e6e9ed", edge: "#cdd3da", pale: "#e6e9ed", paleEdge: "#cdd3da" };
export type Tone = { face: string; edge: string; pale: string; paleEdge: string };

/** How far each stop stands from the middle, so the way winds. */
const WAVE = [0, 46, 70, 46, 0, -46, -70, -46];

export const STOP_ICON: Record<JourneyStop["kind"], LucideIcon> = {
  PRE: ClipboardList,
  VIDEO: Play,
  PDF: FileText,
  POST: ClipboardCheck,
};

export type TrailFinal = Pick<PathView, "project" | "finalPoints" | "finalState">;

/** The address of a stop: the very chapter, or the test. */
export const stopHref = (step: PathStepView, stop: JourneyStop) =>
  stop.kind === "PRE" ? `/lms/${step.slug}?test=pre` : stop.kind === "POST" ? `/lms/${step.slug}?test=1` : `/lms/${step.slug}?chapter=${stop.id}`;

/**
 * The winding way of a journey, climbed from the bottom of the page to the top
 * (owner, 2026-12-17). Each course is a section over a banner that stays in
 * sight, its chapters and tests are coins, and chests stand between. In the
 * markup it runs from start to end, so a keyboard walks it the right way.
 *
 * `preview` is the administrator's: everything in colour and nothing to press.
 */
export function JourneyTrail({
  steps,
  final,
  fresh,
  preview = false,
  onChest,
  onFinish,
}: {
  steps: PathStepView[];
  /** what stands at the top: its project or certificate */
  final: TrailFinal;
  /** stops finished since the person last looked, in order: they light up one by one */
  fresh?: string[];
  preview?: boolean;
  onChest?: (step: PathStepView) => void;
  onFinish?: () => void;
}) {
  const { t, tt, lang } = useT();
  const [open, setOpen] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as Element).closest("[data-stop]")) setOpen(null);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", away);
    };
  }, [open]);

  let at = 0;
  const place = () => WAVE[at++ % WAVE.length]!;
  const began = steps.some((s) => s.state !== "available" && s.state !== "locked");

  return (
    <div ref={root} className="relative isolate mx-auto w-full max-w-[560px]">
      <div className="flex flex-col-reverse">
        {steps.map((step, i) => {
          const locked = !preview && step.state === "locked";
          const tone = locked ? GREY : TONES[i % TONES.length]!;
          const title = pick(lang, step.titleEn, step.titleTh);
          const waiting = step.missing[0];
          // the picture stands on the side the first stops bend away from
          const chestStop = () => (
            <ChestStop
              key="chest"
              x={place()}
              step={step}
              still={preview}
              open={open === `chest:${step.courseId}`}
              onPress={() =>
                step.chest!.state === "ready"
                  ? onChest?.(step)
                  : setOpen((o) => (o === `chest:${step.courseId}` ? null : `chest:${step.courseId}`))
              }
            />
          );
          const chestBefore = (stop: JourneyStop) =>
            stop.kind === "POST" && step.chest?.beforeTest ? chestStop() : null;
          const bend = WAVE[(at + 1) % WAVE.length]! + WAVE[(at + 2) % WAVE.length]!;
          return (
            <section key={step.courseId} aria-label={title} className="relative flex flex-col-reverse pt-6">
              <div
                className={cn("z-20 rounded-2xl transition-colors", preview ? "relative" : "sticky bottom-6 max-lg:bottom-[92px]", locked ? "text-muted" : "text-white")}
                style={{ background: tone.face, boxShadow: `0 5px 0 ${tone.edge}` }}
              >
                {/* a course that is finished flies its flag */}
              {step.state === "complete" && !preview ? (
                <svg viewBox="-6 -70 60 76" aria-hidden className="pointer-events-none absolute -top-[46px] right-3 h-[52px] w-[42px]">
                  <path d="M0 2 V-62" stroke="#6b4d2a" strokeWidth="4.500" strokeLinecap="round" />
                  <circle cx="0" cy="-64" r="4" fill="#ffd75e" />
                  <path d="M2 -60 C16 -67 28 -53 50 -60 L43 -44 L50 -27 C28 -20 16 -34 2 -27 Z" fill="#ffc21a" />
                  <path d="M2 -60 C6 -62 9 -62.500 12 -62 V-29 C9 -29.500 6 -29 2 -27 Z" fill="#e09a00" />
                  <path d="M19 -44 l6 6 l11 -12" stroke="#5a3a00" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
              ) : null}
              <div className="flex items-stretch">
                  <div className="min-w-0 flex-1 px-4 py-3 sm:px-5">
                    <p className={cn("flex items-center gap-1.5 text-xs font-medium", locked ? "text-muted" : "text-white/85")}>
                      {step.state === "complete" && !preview ? <Check size={13} strokeWidth={3} /> : locked ? <Lock size={12} /> : null}
                      {tt(`Course ${i + 1} of ${steps.length}`, `คอร์สที่ ${i + 1} จาก ${steps.length}`)} · {t(categoryDictKey(step.category))}
                    </p>
                    <h2 className="line-clamp-2 text-base font-bold leading-snug sm:text-lg">{title}</h2>
                  </div>
                  {preview ? null : (
                    <Link
                      href={`/lms/${step.slug}`}
                      aria-label={tt(`Open the course ${title}`, `เปิดคอร์ส ${title}`)}
                      title={tt("Open the course", "เปิดหน้าคอร์ส")}
                      className={cn(
                        "grid w-14 shrink-0 place-items-center rounded-r-2xl border-l-2 transition-colors",
                        locked ? "border-white hover:bg-white/50" : "border-black/10 hover:bg-white/15",
                      )}
                    >
                      <BookOpen size={20} />
                    </Link>
                  )}
                </div>
              </div>
              {waiting && !preview && step.state === "locked" ? (
                <p className="mb-5 rounded-xl bg-surface px-4 py-2.5 text-center text-sm text-muted">
                  {tt("First finish", "ต้องเรียนให้จบก่อน:")}{" "}
                  <Link href={`/lms/${waiting.slug}`} data-travel="sky" className="font-medium text-brand hover:underline">
                    {pick(lang, waiting.titleEn, waiting.titleTh)}
                  </Link>
                </p>
              ) : null}

              <ol className="relative flex flex-col-reverse items-center gap-5 pb-9 pt-14">
                {step.stops.flatMap((stop) => {
                  const chest = chestBefore(stop);
                  const x = place();
                  const name =
                    stop.kind === "PRE"
                      ? tt("Pre-test", "แบบทดสอบก่อนเรียน")
                      : stop.kind === "POST"
                        ? tt("Post-test", "แบบทดสอบหลังเรียน")
                        : pick(lang, stop.titleEn ?? "", stop.titleTh);
                  const what =
                    stop.kind === "PRE"
                      ? tt("See what you know already", "ดูว่ารู้อะไรอยู่แล้วบ้าง")
                      : stop.kind === "POST"
                        ? tt("Pass it for the certificate", "ผ่านแล้วได้ใบรับรอง")
                        : [
                            stop.kind === "VIDEO" ? tt("Video", "วิดีโอ") : tt("Document", "เอกสาร"),
                            stop.minutes ? tt(`${stop.minutes} min`, `${stop.minutes} นาที`) : null,
                          ]
                            .filter(Boolean)
                            .join(" · ");
                  const lit = fresh?.indexOf(stop.id) ?? -1;
                  return [
                    chest,
                    <Stop
                      key={stop.id}
                      id={stop.id}
                      x={x}
                      tone={tone}
                      state={stop.state}
                      icon={STOP_ICON[stop.kind]}
                      name={name}
                      open={open === stop.id}
                      still={preview}
                      litAfter={lit < 0 ? undefined : lit}
                      bubble={
                        stop.state !== "current" || preview ? null : began || stop.kind !== "PRE" ? tt("Continue", "เรียนต่อ") : tt("Start", "เริ่ม")
                      }
                      onPress={() => setOpen((o) => (o === stop.id ? null : stop.id))}
                    >
                      <p className="text-base font-bold leading-snug">{name}</p>
                      <p className="mt-0.5 text-sm opacity-90">
                        {stop.state === "locked"
                          ? whyLocked(step, stop, i > 0, tt)
                          : stop.state === "done"
                            ? tt("Done. You can go over it again.", "เรียนแล้ว กลับไปทบทวนได้")
                            : what}
                      </p>
                      {stop.state === "locked" ? null : (
                        <Link
                          href={stopHref(step, stop)}
                          data-travel="sky"
                          className="mt-3 flex min-h-11 items-center justify-center rounded-xl bg-white px-4 text-sm font-bold transition-transform active:translate-y-0.5"
                          style={{ color: tone.edge, boxShadow: "0 3px 0 rgb(0 0 0 / .18)" }}
                        >
                          {stop.state === "done"
                            ? tt("Go over it", "ทบทวน")
                            : `${stop.kind === "PRE" || stop.kind === "POST" ? tt("Take the test", "ทำแบบทดสอบ") : tt("Start", "เริ่มเรียน")}${stop.points ? `  +${stop.points}` : ""}`}
                        </Link>
                      )}
                    </Stop>,
                  ];
                })}

                {step.chest && !step.chest.beforeTest ? chestStop() : null}

                {/* the course's own picture, on the side the way bends away from */}
                <li
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute bottom-[140px] hidden w-[132px] min-[430px]:block",
                    bend > 0 ? "left-0" : "right-0",
                  )}
                >
                  <span
                    className={cn(
                      "animate-drift block aspect-video w-full rounded-xl border-4 border-white bg-gradient-to-br shadow-[0_6px_18px_rgb(16_24_40/.16)]",
                      coverClass(step.cover),
                      locked && "opacity-50 grayscale",
                    )}
                    style={coverPicture(step.cover)}
                  />
                </li>
              </ol>
            </section>
          );
        })}

        <FinalStop final={final} preview={preview} onPress={onFinish} />
      </div>
      {preview ? null : <ToCurrent root={root} />}
    </div>
  );
}

export function whyLocked(step: PathStepView, stop: JourneyStop, hasBefore: boolean, tt: (en: string, th: string) => string) {
  if (step.state === "locked") {
    return step.missing.length || !hasBefore
      ? tt("Another course has to be finished first.", "ต้องเรียนคอร์สอื่นให้จบก่อน")
      : tt("Opens when you finish the course before it.", "จะเปิดเมื่อเรียนคอร์สก่อนหน้าจบ");
  }
  return stop.kind === "POST"
    ? tt("Opens when you finish every chapter.", "จะเปิดเมื่อเรียนครบทุกบท")
    : tt("Take the pre-test first.", "ทำแบบทดสอบก่อนเรียนก่อน");
}

/* ------------------------------------------------------------------- parts */

function Stop({
  id,
  x,
  tone,
  state,
  icon: Icon,
  name,
  open,
  still,
  litAfter,
  bubble,
  onPress,
  children,
}: {
  id: string;
  x: number;
  tone: Tone;
  state: JourneyStop["state"];
  icon: LucideIcon;
  name: string;
  open: boolean;
  still: boolean;
  litAfter?: number;
  bubble: string | null;
  onPress: () => void;
  children: ReactNode;
}) {
  const { tt } = useT();
  const locked = state === "locked";
  const solid = state === "done" || state === "current";
  const face = locked ? GREY.face : solid ? tone.face : tone.pale;
  const edge = locked ? GREY.edge : solid ? tone.edge : tone.paleEdge;
  const says = { done: tt("done", "เรียนแล้ว"), current: tt("next up", "ต่อไป"), open: tt("open", "เปิดแล้ว"), locked: tt("locked", "ยังล็อก") };
  const Face = state === "done" ? Check : Icon;
  return (
    <li
      data-stop
      data-current={state === "current" ? "" : undefined}
      // the next stop stands above it, so its bubble needs room and the front
      className={cn("relative", bubble && "z-10 mt-8", open && "z-30")}
      style={{ transform: `translateX(${x}px)` }}
    >
      {state === "current" && !still ? (
        <>
          <span aria-hidden className="animate-beacon absolute -inset-3 top-[-10px] rounded-full" style={{ background: tone.face }} />
          <span
            aria-hidden
            className="absolute -inset-x-[9px] -bottom-[15px] -top-[9px] rounded-full border-[6px] bg-white"
            style={{ borderColor: tone.paleEdge }}
          />
        </>
      ) : null}
      <button
        type="button"
        tabIndex={still ? -1 : undefined}
        aria-label={`${name}, ${says[state]}`}
        aria-expanded={still ? undefined : open}
        onClick={still ? undefined : onPress}
        className={cn(
          "relative grid h-[62px] w-[70px] place-items-center rounded-[50%] outline-offset-4 focus-visible:outline-3 focus-visible:outline-brand",
          still ? "cursor-default" : "coin-press",
          litAfter !== undefined && "animate-coin-lit",
        )}
        style={{ "--edge": edge, background: face, animationDelay: litAfter === undefined ? undefined : `${0.5 + litAfter * 0.22}s` } as CSSProperties}
      >
        <span aria-hidden className="absolute inset-x-2 top-1.5 h-[24px] rounded-[50%] bg-white/20" />
        <Face
          size={state === "done" ? 30 : 26}
          strokeWidth={state === "done" ? 3.6 : 2.4}
          className={cn("relative", Face === Play && "translate-x-0.5")}
          color={locked ? "#a3acb7" : solid ? "#fff" : tone.face}
          fill={Face === Play ? (locked ? "#a3acb7" : solid ? "#fff" : tone.face) : "none"}
        />
      </button>
      {bubble && !open ? (
        <span
          aria-hidden
          className="animate-hop pointer-events-none absolute -top-[46px] left-1/2 z-10 whitespace-nowrap rounded-xl border-2 border-line bg-white px-3.5 py-1.5 text-sm font-bold"
          style={{ color: tone.face }}
        >
          {bubble}
          <i className="absolute -bottom-[7px] left-1/2 size-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-line bg-white" />
        </span>
      ) : null}
      {open ? (
        <Popover x={x} width={70} top={84} color={locked ? "#5c6773" : tone.face}>
          {children}
        </Popover>
      ) : null}
    </li>
  );
}

const POPOVER = 290;

/** Under its stop, always in the middle of the way, with the arrow at the stop. */
function Popover({ x, width, top, color, children }: { x: number; width: number; top: number; color: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return (
    <div
      ref={box}
      className="animate-celebrate absolute z-30 scroll-mb-32 scroll-mt-24 max-lg:scroll-mb-48 rounded-2xl p-4 text-white shadow-[0_12px_30px_rgb(16_24_40/.22)]"
      style={{
        top,
        width: POPOVER,
        left: (width - POPOVER) / 2 - x,
        background: color,
        transformOrigin: `${POPOVER / 2 + x}px top`,
      }}
    >
      <i aria-hidden className="absolute -top-1.5 size-4 rotate-45 rounded-sm" style={{ left: POPOVER / 2 - 8 + x, background: color }} />
      <div className="relative">{children}</div>
    </div>
  );
}

function ChestStop({
  x,
  step,
  still,
  open,
  onPress,
}: {
  x: number;
  step: PathStepView;
  still: boolean;
  open: boolean;
  onPress: () => void;
}) {
  const { tt } = useT();
  const chest = step.chest!;
  const ready = chest.state === "ready" && !still;
  return (
    <li data-stop data-current={ready ? "" : undefined} className={cn("relative py-1", ready && "z-10 mt-9", open && "z-30")} style={{ transform: `translateX(${x}px)` }}>
      {ready ? <span aria-hidden className="journey-rays absolute left-1/2 top-1/2 size-[170px]" /> : null}
      <button
        type="button"
        tabIndex={still ? -1 : undefined}
        aria-label={
          ready
            ? tt(`Open the chest, ${chest.points} points`, `เปิดหีบ รับ ${chest.points} คะแนน`)
            : tt(`Chest, ${chest.points} points`, `หีบ ${chest.points} คะแนน`)
        }
        onClick={still ? undefined : onPress}
        className={cn(
          "relative block w-[92px] rounded-2xl outline-offset-4 transition-transform focus-visible:outline-3 focus-visible:outline-brand",
          still ? "cursor-default" : "hover:-translate-y-0.5 active:scale-95",
          ready && "animate-chest-call",
        )}
      >
        <ChestArt open={chest.state === "opened"} dull={chest.state === "locked" && !still} className="w-full" />
      </button>
      {ready ? (
        <span
          aria-hidden
          className="animate-hop pointer-events-none absolute -top-[40px] left-1/2 z-10 whitespace-nowrap rounded-xl border-2 border-[#ffd45c] bg-white px-3.5 py-1.5 text-sm font-bold text-[#a35b00]"
        >
          {tt("Open", "เปิดเลย")}
          <i className="absolute -bottom-[7px] left-1/2 size-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-[#ffd45c] bg-white" />
        </span>
      ) : (
        <span
          className={cn(
            "mx-auto mt-1 block w-fit rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums",
            chest.state === "opened" ? "bg-success/10 text-[#00800f]" : still ? "bg-[#fff3cf] text-[#8a5200]" : "bg-surface text-muted",
          )}
        >
          {chest.state === "opened" ? <Check size={12} strokeWidth={3} className="mr-1 inline" /> : null}+{chest.points}
        </span>
      )}
      {open ? (
        <Popover x={x} width={92} top={124} color={chest.state === "opened" ? "#008a11" : "#5c6773"}>
          <p className="text-base font-bold">
            {chest.state === "opened" ? tt("Opened", "เปิดแล้ว") : tt(`${chest.points} points inside`, `มี ${chest.points} คะแนนรออยู่`)}
          </p>
          <p className="mt-0.5 text-sm opacity-90">
            {chest.state === "opened"
              ? tt(`You got ${chest.points} points here.`, `ได้รับ ${chest.points} คะแนนจากหีบนี้แล้ว`)
              : step.state === "complete" && !chest.beforeTest
                ? tt("Pass the post-test of this course to open it.", "ผ่านแบบทดสอบหลังเรียนของคอร์สนี้ก่อน แล้วเปิดได้เลย")
                : chest.beforeTest
                  ? tt("Finish every chapter of this course to open it.", "เรียนครบทุกบทของคอร์สนี้ แล้วเปิดได้เลย")
                  : tt("Finish everything up to here to open it.", "เรียนให้ครบทุกจุดก่อนถึงหีบนี้ แล้วเปิดได้เลย")}
          </p>
        </Popover>
      ) : null}
    </li>
  );
}

function FinalStop({ final, preview, onPress }: { final: TrailFinal; preview: boolean; onPress?: () => void }) {
  const { tt, lang } = useT();
  const { project, finalState, finalPoints } = final;
  const lit = preview || finalState !== "locked";
  const ready = finalState === "available" && !preview;
  const Icon = finalState === "complete" ? Trophy : project ? Flag : Trophy;
  return (
    <div
      data-current={ready ? "" : undefined}
      className={cn(
        "relative mb-8 overflow-hidden rounded-3xl border-2 px-6 pb-7 pt-9 text-center",
        lit ? "border-[#ffdf8a] bg-[#fffaf0]" : "border-line bg-surface",
      )}
    >
      {lit ? <span aria-hidden className="journey-rays absolute left-1/2 top-[78px] size-[260px]" /> : null}
      <button
        type="button"
        tabIndex={preview ? -1 : undefined}
        onClick={preview ? undefined : onPress}
        aria-label={tt("The end of the journey", "ปลายทาง")}
        className={cn(
          "relative mx-auto grid h-[84px] w-[94px] place-items-center rounded-[50%] focus-visible:outline-3 focus-visible:outline-brand",
          preview ? "cursor-default" : "coin-press",
        )}
        style={{ "--edge": lit ? "#c98500" : GREY.edge, background: lit ? "#ffb81f" : GREY.face } as CSSProperties}
      >
        <span aria-hidden className="absolute inset-x-3 top-2 h-[32px] rounded-[50%] bg-white/25" />
        <Icon size={38} strokeWidth={2.4} color={lit ? "#fff" : "#a3acb7"} className="relative" />
      </button>
      <h2 className="relative mt-5 text-lg font-bold leading-snug text-ink">
        {project ? pick(lang, project.titleEn, project.titleTh) : tt("The end of the journey", "ปลายทาง")}
      </h2>
      <p className="relative mx-auto mt-1 max-w-[42ch] text-sm leading-relaxed text-muted">
        {finalState === "complete"
          ? tt("You finished this journey.", "คุณเรียนจบเส้นทางนี้แล้ว")
          : project
            ? tt("One project, then your certificate for the whole journey.", "ส่งโปรเจกต์ 1 ชิ้น แล้วรับใบรับรองของทั้งเส้นทาง")
            : tt("Finish every course to receive the certificate for the whole journey.", "เรียนครบทุกคอร์สแล้วรับใบรับรองของทั้งเส้นทาง")}
        {finalPoints && finalState !== "complete" ? ` +${finalPoints} ${tt("points", "คะแนน")}` : ""}
      </p>
      {preview ? null : (
        <button
          type="button"
          onClick={onPress}
          disabled={finalState === "locked" && !project}
          className={cn(
            "relative mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold transition-transform active:translate-y-0.5 disabled:cursor-not-allowed",
            lit ? "bg-[#ffb81f] text-[#4a2c00] shadow-[0_4px_0_#c98500]" : "border border-line bg-white text-muted",
          )}
        >
          {finalState === "complete" ? (
            tt("View certificate", "ดูใบรับรอง")
          ) : project ? (
            finalState === "locked" ? (
              tt("See what the project is", "ดูว่าโปรเจกต์คืออะไร")
            ) : (
              tt("Submit the project", "ส่งโปรเจกต์")
            )
          ) : (
            <>
              {finalState === "locked" ? <Lock size={14} /> : null}
              {tt("Receive the certificate", "รับใบรับรอง")}
            </>
          )}
        </button>
      )}
    </div>
  );
}

/** A way back to where the person is, once they have scrolled away from it. */
function ToCurrent({ root }: { root: React.RefObject<HTMLDivElement | null> }) {
  const { tt } = useT();
  const [away, setAway] = useState<"up" | "down" | null>(null);
  const target = () => root.current?.querySelector<HTMLElement>("[data-current]") ?? null;

  // straight to where they are, unless it is in sight already; after the
  // router has put a new page at its top
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const r = target()?.getBoundingClientRect();
      if (r && (r.bottom > window.innerHeight - 130 || r.top < 120)) target()!.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const r = target()?.getBoundingClientRect();
      setAway(!r ? null : r.bottom < 130 ? "up" : r.top > window.innerHeight ? "down" : null);
    };
    const later = () => {
      frame ||= requestAnimationFrame(look);
    };
    later();
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
    };
  }, []);

  return (
    <div className="pointer-events-none sticky bottom-6 z-30 h-0 max-lg:bottom-[92px]">
      <button
        type="button"
        tabIndex={away ? undefined : -1}
        aria-hidden={!away}
        aria-label={tt("Back to where I am", "กลับไปจุดที่เรียนอยู่")}
        title={tt("Back to where I am", "กลับไปจุดที่เรียนอยู่")}
        onClick={() => target()?.scrollIntoView({ block: "center", behavior: "smooth" })}
        className={cn(
          "absolute bottom-24 right-0 grid size-12 place-items-center rounded-2xl border-2 border-line bg-white text-brand shadow-[0_4px_0_var(--color-line)] transition duration-200",
          away ? "pointer-events-auto" : "translate-y-3 opacity-0",
        )}
      >
        {away === "up" ? <ArrowUp size={22} strokeWidth={2.6} /> : <ArrowDown size={22} strokeWidth={2.6} />}
      </button>
    </div>
  );
}
