"use client";

import { useState } from "react";
import Link from "next/link";
import { Anchor, ArrowRight, Check, Clock, Hourglass, LayoutGrid, Lock, TreePalm } from "lucide-react";
import { Modal } from "@/components/ui";
import { categoryDictKey, pick, type CourseCategory } from "@/components/learning/model";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Keep } from "@/server/plan-world";
import type { IsleCourse, SideIsles } from "@/server/side-isles";
import { BIOMES, Emblem } from "./biomes";
import { keepHref, stateText } from "./WorldMap";

const isLate = (k: Keep) => k.dueDate !== null && k.dueDate < new Date().toISOString().slice(0, 10);
const won = (k: Keep) => k.state === "cleared" || k.state === "held";

type Section = CourseCategory | "boss" | "own";

/**
 * The whole plan at a glance, top right of the IDP (owner, 2026-12-18): one
 * chip per side and one each for the ship and the beach, so everything there
 * is shows without scrolling. Pressing one opens the large overview at it.
 */
export function PlanOverview({ keeps, groups, isles }: { keeps: Keep[]; groups: CourseCategory[]; isles?: SideIsles }) {
  const { t, tt } = useT();
  const [open, setOpen] = useState<Section | null>(null);
  const side = (list: IsleCourse[]) => [list.filter((c) => c.complete).length, list.length] as const;
  const chips: { id: Section; name: string; mark: React.ReactNode; tone: string; done: number; all: number }[] = [
    ...groups.map((g) => {
      const mine = keeps.filter((k) => k.group === g);
      return { id: g, name: t(categoryDictKey(g)), mark: <Emblem id={BIOMES[g].id} size={14} />, tone: BIOMES[g].main, done: mine.filter(won).length, all: mine.length };
    }),
    ...(isles?.fromManager.length
      ? [{ id: "boss" as const, name: tt("Manager", "หัวหน้า"), mark: <Anchor size={14} />, tone: "#7a1f1a", done: side(isles.fromManager)[0], all: side(isles.fromManager)[1] }]
      : []),
    ...(isles?.ownChoice.length
      ? [{ id: "own" as const, name: tt("Own picks", "เลือกเอง"), mark: <TreePalm size={14} />, tone: "#0f8d93", done: side(isles.ownChoice)[0], all: side(isles.ownChoice)[1] }]
      : []),
  ];
  return (
    <>
      <nav aria-label={tt("Plan overview", "ภาพรวมแผน")} className="flex min-w-0 max-w-full shrink-0 items-stretch gap-0.5 overflow-x-auto rounded-2xl bg-white/12 p-1 ring-1 ring-white/20 backdrop-blur-sm">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setOpen(c.id)}
            className="flex min-h-11 shrink-0 flex-col justify-center gap-1 rounded-xl px-2 text-left max-md:hidden text-white transition-colors hover:bg-white/15 active:scale-[.97]"
          >
            <span className="flex items-center gap-1 whitespace-nowrap text-[11px] font-bold">
              <span className="grid size-5 place-items-center rounded-full bg-white" style={{ color: c.tone }}>
                {c.mark}
              </span>
              {c.name}
              <span className="tabular-nums text-white/80">
                {c.done}/{c.all}
              </span>
            </span>
            <span className="block h-1 w-full overflow-hidden rounded-full bg-white/25">
              <span className="block h-full rounded-full bg-white" style={{ width: `${c.all ? (c.done / c.all) * 100 : 0}%` }} />
            </span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setOpen(chips[0]?.id ?? "CORE")}
          className="flex min-h-11 shrink-0 items-center gap-1.5 max-md:flex-1 max-md:justify-center md:ml-0.5 whitespace-nowrap rounded-xl bg-white px-3 text-xs font-bold text-ink transition-transform hover:scale-[1.03] active:scale-[.97]"
        >
          <LayoutGrid size={15} />
          {tt("Overview", "ดูภาพรวม")}
        </button>
      </nav>
      <OverviewModal open={open} onClose={() => setOpen(null)} keeps={keeps} groups={groups} isles={isles} />
    </>
  );
}

/** Every side, competency and course of the plan on one sheet. */
function OverviewModal({
  open,
  onClose,
  keeps,
  groups,
  isles,
}: {
  open: Section | null;
  onClose: () => void;
  keeps: Keep[];
  groups: CourseCategory[];
  isles?: SideIsles;
}) {
  const { t, tt, lang } = useT();
  // scroll the sheet to the part that was pressed
  const at = (id: Section) => (el: HTMLElement | null) => {
    if (el && open === id && open !== groups[0]) requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
  };
  const sides = (
    [
      ["boss", tt("From your manager", "หัวหน้ามอบหมาย"), <Anchor key="a" size={16} />, "#7a1f1a", isles?.fromManager ?? []],
      ["own", tt("Your own picks", "คอร์สที่เลือกเรียนเอง"), <TreePalm key="p" size={16} />, "#0f8d93", isles?.ownChoice ?? []],
    ] as const
  ).filter(([, , , , list]) => list.length);
  return (
    <Modal
      open={open !== null}
      onClose={onClose}
      width="max-w-6xl"
      title={tt("Plan overview", "ภาพรวมแผนพัฒนา")}
      subtitle={tt(
        "Every side, competency and course in your plan. Press one to go there.",
        "ทุกด้าน ทุกสมรรถนะ และทุกคอร์สในแผนของคุณ กดที่รายการเพื่อไปที่นั่น",
      )}
    >
      <div className={cn("grid gap-4", groups.length >= 3 ? "lg:grid-cols-3" : groups.length === 2 ? "md:grid-cols-2" : "")}>
        {groups.map((g) => {
          const b = BIOMES[g];
          const mine = keeps.filter((k) => k.group === g);
          return (
            <section key={g} ref={at(g)} className="scroll-mt-4 overflow-hidden rounded-2xl ring-1 ring-line">
              <header className="flex items-center gap-2.5 px-4 py-3 text-white" style={{ background: b.main }}>
                <span className="grid size-8 place-items-center rounded-full bg-white" style={{ color: b.main }}>
                  <Emblem id={b.id} size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold leading-tight">{t(categoryDictKey(g))}</span>
                  <span className="block text-xs text-white/80">{pick(lang, b.nameEn, b.nameTh)}</span>
                </span>
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold tabular-nums">
                  {tt(`${mine.filter(won).length} of ${mine.length}`, `${mine.filter(won).length}/${mine.length}`)}
                </span>
              </header>
              <ul className="divide-y divide-line">
                {mine.map((k) => {
                  const late = isLate(k);
                  return (
                    <li key={k.key}>
                      <Link href={keepHref(k.key)} data-travel={b.id} onClick={onClose} className="group block px-4 py-3 transition-colors hover:bg-surface">
                        <span className="flex items-start gap-2">
                          <span
                            className={cn(
                              "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-white",
                              won(k) ? "bg-success" : late ? "bg-accent" : k.state === "fog" || k.state === "sealed" ? "bg-muted/60" : "",
                            )}
                            style={won(k) || late || k.state === "fog" || k.state === "sealed" ? undefined : { background: b.main }}
                          >
                            {won(k) ? <Check size={12} strokeWidth={3} /> : late ? <Clock size={11} /> : k.state === "fog" ? <Hourglass size={10} /> : <ArrowRight size={11} />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold leading-snug text-ink">{pick(lang, k.nameEn, k.nameTh)}</span>
                            <span className="block text-xs text-muted">
                              {stateText(k, late, tt)}
                              {k.manager !== null && k.expected !== null ? (
                                <span className="tabular-nums"> · {tt(`level ${k.manager}, expected ${k.expected}`, `ระดับ ${k.manager} คาดหวัง ${k.expected}`)}</span>
                              ) : null}
                            </span>
                          </span>
                          {k.total ? <span className="shrink-0 text-xs font-bold tabular-nums text-ink">{k.percent}%</span> : null}
                        </span>
                        {k.courses.length ? (
                          <ul className="ml-7 mt-1.5 space-y-0.5">
                            {k.courses.map((c) => (
                              <li key={c.id} className="flex items-center gap-1.5 text-xs text-muted">
                                {c.total && c.done >= c.total ? (
                                  <Check size={12} className="shrink-0 text-success" strokeWidth={3} />
                                ) : c.locked ? (
                                  <Lock size={11} className="shrink-0" />
                                ) : (
                                  <i className="size-1.5 shrink-0 rounded-full" style={{ background: b.main }} />
                                )}
                                <span className="min-w-0 flex-1 truncate">{pick(lang, c.titleEn, c.titleTh)}</span>
                                <span className="shrink-0 tabular-nums">
                                  {c.done}/{c.total}
                                </span>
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
      {sides.length ? (
        <div className={cn("mt-4 grid gap-4", sides.length === 2 && "md:grid-cols-2")}>
          {sides.map(([id, name, mark, tone, list]) => (
            <section key={id} ref={at(id)} className="scroll-mt-4 overflow-hidden rounded-2xl ring-1 ring-line">
              <header className="flex items-center gap-2.5 px-4 py-3 text-white" style={{ background: tone }}>
                <span className="grid size-8 place-items-center rounded-full bg-white" style={{ color: tone }}>
                  {mark}
                </span>
                <span className="min-w-0 flex-1 font-bold">{name}</span>
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold tabular-nums">
                  {list.filter((c) => c.complete).length}/{list.length}
                </span>
              </header>
              <ul className="divide-y divide-line">
                {list.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/lms/${c.slug}`} data-travel={BIOMES[c.category].id} onClick={onClose} className="flex min-h-11 items-center gap-2 px-4 py-2 transition-colors hover:bg-surface">
                      <span className="grid size-5 shrink-0 place-items-center rounded-full text-white" style={{ background: c.complete ? "var(--color-success)" : BIOMES[c.category].main }}>
                        {c.complete ? <Check size={12} strokeWidth={3} /> : <Emblem id={BIOMES[c.category].id} size={11} />}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{pick(lang, c.titleEn, c.titleTh)}</span>
                      <span className="shrink-0 text-xs tabular-nums text-muted">{c.complete ? tt("Done", "จบแล้ว") : `${c.progress}%`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : null}
    </Modal>
  );
}
