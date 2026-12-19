"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { heatColor, heatInk } from "@/components/charts";
import { useT } from "@/lib/i18n";
import { cn, initials } from "@/lib/utils";
import { definitionOf, nameOf } from "./gap";

export type HeatMember = {
  id: string;
  name: string;
  position: string | null;
  /** who they report to, when they are further down the tree; a row opens to show them */
  parentId?: string | null;
  /** how many people stand under them; those with more come first */
  under?: number;
};

export type HeatCompetency = {
  id: string;
  nameEn: string;
  nameTh: string | null;
  definitionEn: string | null;
  definitionTh: string | null;
};

/**
 * Team competency heat map: members down the side, competencies across the top.
 *
 * Built on CSS grid rather than a table so the whole matrix sizes itself to the
 * card — every member and every competency of the group are on screen at once
 * at desktop width, with no inner scrolling. Below `lg` the grid keeps a
 * sensible minimum width and the wrapper scrolls horizontally instead.
 *
 * `scoreOf` returns `null` when that person is not assessed on that competency —
 * the cell then reads "N/A" and is never coloured.
 */
export function HeatMapTable({
  members,
  competencies,
  scoreOf,
  expectedOf,
  selectedId,
  onSelect,
  maxHeight,
  className,
  tint,
}: {
  /** the colour of the rows further down, a little deeper on each level */
  tint?: string;
  members: HeatMember[];
  competencies: HeatCompetency[];
  scoreOf: (employeeId: string, competencyId: string) => number | null;
  expectedOf?: (employeeId: string, competencyId: string) => number | null;
  selectedId?: string | null;
  onSelect?: (employeeId: string) => void;
  /** optional cap; omit so the grid simply fits its container */
  maxHeight?: number;
  className?: string;
}) {
  const { t, tt, lang } = useT();

  /** Member column is a little wider than a score cell; the rest share evenly. */
  const columns = {
    gridTemplateColumns: `minmax(0,1.6fr) repeat(${Math.max(competencies.length, 1)}, minmax(0,1fr))`,
  };

  /**
   * Floor only — every column is `minmax(0,1fr)` so the grid expands to fill
   * whatever the card gives it. Kept small enough that a full group still fits
   * without scrolling at `lg`, where the sidebar eats 250px.
   */
  const minWidth = 140 + competencies.length * 46;

  // the tree: the viewer's own people first, each opening onto theirs
  // (owner, 2026-12-19); team leads with the most people come first
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const rows = useMemo(() => {
    const ids = new Set(members.map((m) => m.id));
    const kids = new Map<string | null, HeatMember[]>();
    for (const m of members) {
      const p = m.parentId && ids.has(m.parentId) ? m.parentId : null;
      kids.set(p, [...(kids.get(p) ?? []), m]);
    }
    const order = (a: HeatMember, b: HeatMember) => (b.under ?? 0) - (a.under ?? 0) || a.name.localeCompare(b.name);
    const out: { m: HeatMember; depth: number; has: boolean }[] = [];
    const walk = (p: string | null, depth: number) => {
      for (const m of [...(kids.get(p) ?? [])].sort(order)) {
        const has = (kids.get(m.id)?.length ?? 0) > 0;
        out.push({ m, depth, has });
        if (has && open.has(m.id)) walk(m.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }, [members, open]);
  const anyTree = rows.some((x) => x.has) || rows.some((x) => x.depth > 0);
  const toggle = (id: string) =>
    setOpen((now) => {
      const next = new Set(now);
      if (next.has(id)) {
        next.delete(id);
        // closing a branch closes everything inside it too
        const drop = (p: string) => members.filter((x) => x.parentId === p).forEach((x) => (next.delete(x.id), drop(x.id)));
        drop(id);
      } else next.add(id);
      return next;
    });
  /** faint, and a little deeper on each level, never enough to hide a score */
  const wash = (depth: number) =>
    tint ? `color-mix(in srgb, ${tint} ${Math.min(depth * 10, 30)}%, transparent)` : undefined;

  // where the chosen row is, for the sliding outline
  const rowsRef = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ top: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const box = rowsRef.current;
    if (!box) return;
    const place = () => {
      const el = selectedId ? box.querySelector<HTMLElement>(`[data-row="${CSS.escape(selectedId)}"]`) : null;
      setMark(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(box);
    return () => ro.disconnect();
  }, [selectedId, members, rows]);

  return (
    <div
      className={cn("scroll-thin overflow-x-auto px-1 pb-1", className)}
      style={{
        ...(maxHeight ? { maxHeight, overflowY: "auto" as const } : {}),
      }}
    >
      <div
        role="table"
        aria-label={tt("Team competency heat map", "ฮีตแมปสมรรถนะของทีม")}
        className="min-w-0"
        style={{ minWidth }}
      >
        {/* ------------------------------------------------------- header */}
        <div role="row" className="grid gap-1" style={columns}>
          <span
            role="columnheader"
            className="flex items-end px-1 pb-1 text-[10px] leading-tight text-muted"
          >
            {t("label.member")}
          </span>
          {competencies.map((c) => (
            <span
              key={c.id}
              role="columnheader"
              title={`${nameOf(c, lang)} — ${definitionOf(c, lang) ?? ""}`}
              className="flex items-end justify-center px-0.5 pb-1 text-center text-[10px] font-medium leading-[1.2] text-muted"
            >
              <span className="line-clamp-2">{nameOf(c, lang)}</span>
            </span>
          ))}
        </div>

        {/* --------------------------------------------------------- rows */}
        <div ref={rowsRef} className="relative mt-1 flex flex-col gap-1">
          {/* one outline that slides to the chosen row, instead of jumping (owner, 2026-12-19) */}
          {mark ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 z-10 rounded-md outline outline-2 outline-offset-1 outline-brand transition-[transform,height] duration-[450ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
              style={{ transform: `translateY(${mark.top}px)`, height: mark.height }}
            />
          ) : null}
          {rows.map(({ m, depth, has }, row) => {
            const active = selectedId === m.id;
            const isOpen = open.has(m.id);
            const cells = (
              <>
                <span className="flex min-w-0 items-center gap-1.5 pr-2" style={{ paddingLeft: 4 + depth * 14 }}>
                  {/* opens the people under this person, and picks them (owner, 2026-12-19) */}
                  {has ? (
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-label={tt(
                        `${isOpen ? "Hide" : "Show"} the ${m.under ?? ""} people under ${m.name}`,
                        `${isOpen ? "ซ่อน" : "ดู"}ลูกทีม ${m.under ?? ""} คนของ ${m.name}`,
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(m.id);
                        onSelect?.(m.id);
                      }}
                      className="grid size-6 shrink-0 place-items-center rounded-md border border-line bg-[var(--color-card)] text-muted transition-colors hover:border-brand hover:text-brand"
                    >
                      <ChevronRight size={14} className={cn("transition-transform duration-200", isOpen && "rotate-90")} />
                    </button>
                  ) : anyTree ? (
                    <span aria-hidden className="size-6 shrink-0" />
                  ) : null}
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-line-2/60 text-[10px] font-bold text-white">
                    {initials(m.name)}
                  </span>
                  <span className="min-w-0 text-left">
                    <span className="block truncate text-[12px] font-bold leading-tight text-ink">
                      {m.name}
                    </span>
                    <span className="block truncate text-[10px] leading-tight text-muted">
                      {m.position ?? ""}
                    </span>
                  </span>
                </span>

                {competencies.map((c, col) => {
                  // cells arrive in a calm wave from the top left
                  const wave = { animationDelay: `${Math.min(row + col, 14) * 40}ms` };
                  const score = scoreOf(m.id, c.id);
                  const name = nameOf(c, lang);
                  if (score == null) {
                    return (
                      <span
                        key={c.id}
                        role="cell"
                        title={tt(`${m.name} is not assessed on ${name}`,
                          `${m.name} ไม่ได้ประเมิน ${name}`,
                        )}
                        className="heat-cell grid h-9 place-items-center rounded-md bg-surface text-[10px] text-muted"
                        style={wave}
                      >
                        {tt("N/A", "ไม่ประเมิน")}
                      </span>
                    );
                  }
                  const expected = expectedOf?.(m.id, c.id) ?? null;
                  return (
                    <span
                      key={c.id}
                      role="cell"
                      className="heat-cell grid h-9 place-items-center rounded-md text-[13px] font-semibold"
                      style={{ ...wave, background: heatColor(score), color: heatInk(score) }}
                      title={
                        expected != null
                          ? `${m.name} · ${name} — ${score} / ${t("label.expected")} ${expected}`
                          : `${m.name} · ${name} — ${score}`
                      }
                    >
                      {score}
                    </span>
                  );
                })}
              </>
            );

            const rowClass = cn(
              "grid w-full gap-1 rounded-md text-left",
              depth > 0 && "animate-fade-up",
              onSelect && "cursor-pointer outline-none transition-colors hover:bg-surface/70 focus-visible:ring-2 focus-visible:ring-brand",
            );

            return onSelect ? (
              <div
                key={m.id}
                role="row"
                tabIndex={0}
                aria-current={active || undefined}
                aria-level={depth + 1}
                data-row={m.id}
                onClick={() => onSelect(m.id)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === "Enter" || e.key === " ") (e.preventDefault(), onSelect(m.id));
                  else if (e.key === "ArrowRight" && has && !isOpen) toggle(m.id);
                  else if (e.key === "ArrowLeft" && isOpen) toggle(m.id);
                }}
                className={rowClass}
                style={{ ...columns, background: depth > 0 ? wash(depth) : undefined }}
                title={m.name}
              >
                {cells}
              </div>
            ) : (
              <div
                key={m.id}
                role="row"
                className={rowClass}
                style={columns}
                title={m.name}
              >
                {cells}
              </div>
            );
          })}

          {members.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              {tt("No team members yet.", "ยังไม่มีสมาชิกในทีม")}
            </p>
          ) : null}
        </div>

        {/* -------------------------------------------------------- legend */}
        <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-muted">
          {[4, 3, 2, 1].map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-sm"
                style={{ background: heatColor(s) }}
              />
              {s} · {t(`rating.${s}`)}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-surface ring-1 ring-line" />
            {tt("Not assessed", "ไม่ประเมิน")}
          </li>
        </ul>
      </div>
    </div>
  );
}
