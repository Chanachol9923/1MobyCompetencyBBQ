"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowRight, LayoutGrid, X } from "lucide-react";
import { categoryDictKey, pick, type CourseCategory } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { reducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import { BIOMES, Emblem } from "./biomes";
import { keepHref, stateText } from "./WorldMap";

const isLate = (k: Keep) => k.dueDate !== null && k.dueDate < new Date().toISOString().slice(0, 10);
const won = (k: Keep) => k.state === "cleared" || k.state === "held";

/** Three plain states for a course, told by a coloured dot (owner, 2026-12-18). */
type Progress = "todo" | "doing" | "done";
const DOT: Record<Progress, string> = { todo: "#e5484d", doing: "#f5a524", done: "#12a150" };
const courseState = (c: Keep["courses"][number]): Progress => (c.total > 0 && c.done >= c.total ? "done" : c.done > 0 ? "doing" : "todo");

/**
 * The whole plan at a glance, top right of the IDP (owner, 2026-12-18): a tab
 * per side with how many of its competencies are done, and Overview. The sheet
 * opens by itself the first time the IDP is opened in a session; closed, it
 * shrinks into the Overview button, to show where it is kept.
 */
export function PlanOverview({ keeps, groups, autoOpen }: { keeps: Keep[]; groups: CourseCategory[]; autoOpen: boolean }) {
  const { t, tt } = useT();
  const [open, setOpen] = useState<CourseCategory | true | null>(null);
  const [landed, setLanded] = useState(0);
  const button = useRef<HTMLButtonElement>(null);

  // the first thing on the IDP, every time it is opened (owner, 2026-12-18);
  // coming back to one island (`?land`) goes straight there instead
  useEffect(() => {
    if (!autoOpen) return;
    const id = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(id);
  }, [autoOpen]);

  const closed = useCallback((animated: boolean) => {
    setOpen(null);
    if (animated) setLanded((n) => n + 1);
  }, []);

  return (
    <>
      <nav aria-label={tt("Plan overview", "ภาพรวมแผน")} className="flex min-w-0 max-w-full shrink-0 items-stretch gap-0.5 rounded-2xl bg-white/12 p-1 ring-1 ring-white/20 backdrop-blur-sm">
        {groups.map((g) => {
          const mine = keeps.filter((k) => k.group === g);
          const done = mine.filter(won).length;
          return (
            <button
              key={g}
              type="button"
              onClick={() => setOpen(g)}
              className="flex min-h-11 shrink-0 flex-col justify-center gap-1 rounded-xl px-2.5 text-left text-white transition-colors hover:bg-white/15 active:scale-[.97] max-md:hidden"
            >
              <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-bold">
                <span className="grid size-5 place-items-center rounded-full bg-white" style={{ color: BIOMES[g].main }}>
                  <Emblem id={BIOMES[g].id} size={12} />
                </span>
                {t(categoryDictKey(g))}
                <span className="tabular-nums text-white/80">
                  {done}/{mine.length}
                </span>
              </span>
              <span className="block h-1 w-full overflow-hidden rounded-full bg-white/25">
                <span className="block h-full rounded-full bg-white" style={{ width: `${mine.length ? (done / mine.length) * 100 : 0}%` }} />
              </span>
            </button>
          );
        })}
        <button
          ref={button}
          key={landed}
          type="button"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className={cn(
            "flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-3 text-xs font-bold text-ink transition-transform hover:scale-[1.03] active:scale-[.97] md:ml-0.5",
            landed > 0 && "overview-landed",
          )}
        >
          <LayoutGrid size={15} />
          {tt("Overview", "ภาพรวม")}
        </button>
      </nav>
      {open !== null ? <OverviewSheet at={open === true ? null : open} keeps={keeps} groups={groups} anchor={button} onClosed={closed} /> : null}
    </>
  );
}

/** The sheet: every side, its competencies and their courses, each a way in. */
function OverviewSheet({
  at,
  keeps,
  groups,
  anchor,
  onClosed,
}: {
  at: CourseCategory | null;
  keeps: Keep[];
  groups: CourseCategory[];
  anchor: React.RefObject<HTMLButtonElement | null>;
  onClosed: (animated: boolean) => void;
}) {
  const { t, tt, lang } = useT();
  const panel = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);

  /** the panel drawn as small as the button and over it: where it comes from and goes back to */
  const toButton = () => {
    const p = panel.current?.getBoundingClientRect();
    const b = anchor.current?.getBoundingClientRect();
    if (!p || !b || !b.width) return null;
    const dx = b.left + b.width / 2 - (p.left + p.width / 2);
    const dy = b.top + b.height / 2 - (p.top + p.height / 2);
    return `translate(${dx}px, ${dy}px) scale(${b.width / p.width}, ${b.height / p.height})`;
  };

  useEffect(() => {
    panel.current?.focus();
    if (at) document.getElementById(`overview-${at}`)?.scrollIntoView({ block: "nearest" });
    if (reducedMotion()) return;
    const from = toButton();
    if (from)
      panel.current?.animate(
        [
          { transform: from, opacity: 0, borderRadius: "16px" },
          { transform: "none", opacity: 1, borderRadius: "28px" },
        ],
        { duration: 520, easing: "cubic-bezier(.22, 1, .36, 1)" },
      );
    dim.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease-out" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    const to = reducedMotion() ? null : toButton();
    if (!to || !panel.current) {
      onClosed(false);
      anchor.current?.focus();
      return;
    }
    dim.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: "ease-out", fill: "forwards" });
    const run = panel.current.animate(
      [
        { transform: "none", opacity: 1, borderRadius: "28px" },
        { transform: to, opacity: 0.15, borderRadius: "16px" },
      ],
      { duration: 460, easing: "cubic-bezier(.55, 0, .25, 1)", fill: "forwards" },
    );
    run.finished.then(
      () => {
        onClosed(true);
        anchor.current?.focus({ preventScroll: true });
      },
      () => onClosed(false),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClosed]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close]);

  // going somewhere from the sheet: it simply goes, the gate takes over
  const go = () => {
    leaving.current = true;
    onClosed(false);
  };

  // where "Start learning" goes: a competency already being studied, else the
  // first one with a course that can be begun, in the order of the sides
  const ahead = groups.flatMap((g) => keeps.filter((k) => k.group === g && !won(k)));
  const canGo = (k: Keep) => k.courses.some((c) => !c.locked && courseState(c) !== "done");
  const doing = ahead.find((k) => canGo(k) && k.courses.some((c) => courseState(c) === "doing"));
  const first = doing ?? ahead.find(canGo);
  const next = first ? { keep: first, going: Boolean(doing) } : null;

  return createPortal(
    <div className="fixed inset-0 z-[90] grid place-items-center p-3 sm:p-6" role="presentation">
      <div ref={dim} aria-hidden className="absolute inset-0 bg-[#04142a]/55 backdrop-blur-[2px]" onClick={close} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="overview-title"
        tabIndex={-1}
        className="relative flex max-h-[88dvh] w-[min(1080px,100%)] flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_30px_80px_rgb(2_12_30/.45)] outline-none"
      >
        <header className="flex flex-wrap items-start gap-x-6 gap-y-3 px-6 pb-4 pt-5 sm:px-8">
          <div className="min-w-0 flex-1">
            <h2 id="overview-title" className="text-xl font-bold tracking-tight text-ink">
              {tt("Plan overview", "ภาพรวมแผนพัฒนา")}
            </h2>
            <p className="mt-0.5 text-sm text-muted">{tt("Your competencies and their courses. Press one to open it.", "สมรรถนะและคอร์สของคุณ กดรายการเพื่อเปิดดู")}</p>
          </div>
          <ul className="flex items-center gap-4 self-center text-xs text-muted max-sm:order-last max-sm:w-full">
            {(
              [
                ["todo", tt("Not started", "ยังไม่เริ่ม")],
                ["doing", tt("In progress", "กำลังเรียน")],
                ["done", tt("Complete", "เรียนจบ")],
              ] as const
            ).map(([s, label]) => (
              <li key={s} className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-full" style={{ background: DOT[s] }} />
                {label}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={close}
            aria-label={tt("Close", "ปิด")}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-ink transition-transform hover:scale-105 active:scale-95"
          >
            <X size={18} />
          </button>
        </header>
        <div className={cn("grid min-h-0 flex-1 gap-5 overflow-y-auto px-6 pb-6 sm:px-8", groups.length >= 3 ? "lg:grid-cols-3" : groups.length === 2 ? "md:grid-cols-2" : "")}>
          {groups.map((g) => {
            const b = BIOMES[g];
            const mine = keeps.filter((k) => k.group === g);
            const done = mine.filter(won).length;
            return (
              <section key={g} id={`overview-${g}`} aria-labelledby={`overview-${g}-name`} className="min-w-0 scroll-mt-2">
                <div className="mb-2 flex items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full text-white" style={{ background: b.main }}>
                    <Emblem id={b.id} size={16} />
                  </span>
                  <h3 id={`overview-${g}-name`} className="min-w-0 flex-1 font-bold text-ink">
                    {t(categoryDictKey(g))}
                  </h3>
                  <span className="shrink-0 text-xs text-muted tabular-nums">
                    {tt(`${done} of ${mine.length} done`, `ผ่าน ${done} จาก ${mine.length}`)}
                  </span>
                </div>
                <span className="mb-3 block h-1 overflow-hidden rounded-full bg-surface">
                  <span className="block h-full rounded-full" style={{ width: `${mine.length ? (done / mine.length) * 100 : 0}%`, background: b.main }} />
                </span>
                <ul className="space-y-2">
                  {mine.map((k) => {
                    const late = isLate(k);
                    return (
                      <li key={k.key}>
                        <Link
                          href={keepHref(k.key)}
                          data-travel={b.id}
                          onClick={go}
                          className="block rounded-2xl bg-surface/60 px-3.5 py-3 transition-colors hover:bg-surface"
                        >
                          <span className="flex items-start justify-between gap-3">
                            <span className="min-w-0 text-sm font-semibold leading-snug text-ink">{pick(lang, k.nameEn, k.nameTh)}</span>
                            <span
                              className={cn(
                                "shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold",
                                won(k) ? "bg-[#e3f6ea] text-[#0b7a3a]" : late ? "bg-[#fde8e6] text-[#ae1d16]" : k.state === "battle" ? "bg-[#fff2d9] text-[#8a5a00]" : "bg-white text-muted",
                              )}
                            >
                              {stateText(k, late, tt)}
                            </span>
                          </span>
                          {k.courses.length ? (
                            <ul className="mt-2 space-y-1">
                              {k.courses.map((c) => (
                                <li key={c.id} className="flex items-center gap-2 text-xs text-muted">
                                  <i className="size-2 shrink-0 rounded-full" style={{ background: DOT[courseState(c)] }} />
                                  <span className="min-w-0 truncate">{pick(lang, c.titleEn, c.titleTh)}</span>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
        {next ? (
          <footer className="flex justify-center border-t border-line/70 px-6 py-4 sm:px-8">
            <Link
              href={keepHref(next.keep.key)}
              data-travel={BIOMES[next.keep.group].id}
              onClick={go}
              className="inline-flex min-h-12 min-w-[min(320px,100%)] items-center justify-center gap-2 rounded-2xl bg-brand px-8 text-base font-bold text-white shadow-[0_10px_24px_rgb(0_107_255/.3)] transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              {next.going ? tt("Continue learning", "เรียนต่อ") : tt("Start learning", "เริ่มเรียน")}
              <ArrowRight size={18} />
            </Link>
          </footer>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
