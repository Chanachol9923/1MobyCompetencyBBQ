"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Milestone } from "lucide-react";
import { Card, CardHeader } from "@/components/ui";
import { Note } from "@/components/admin/shared";
import type { AdminEmployeeRow, JobRoleRow } from "@/components/admin/content-types";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

/**
 * The 1Moby career ladder, folded out of the real `JobRole` rows: each level,
 * the roles that sit on it and how many people are
 * actually on that rung right now.
 */
export function CareerPathCard({ jobRoles, people = [] }: { jobRoles: JobRoleRow[]; people?: AdminEmployeeRow[] }) {
  const { t, tt, lv } = useT();
  // pointing at a step (or pressing it) shows who is on it (owner, 2026-12-19)
  const [look, setLook] = useState<{ level: string; box: DOMRect } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const later = (fn: () => void, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  };
  const close = useCallback(() => setLook(null), []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const ladder = useMemo(() => {
    const byLevel = new Map<string, JobRoleRow[]>();
    for (const role of jobRoles) {
      byLevel.set(role.level, [...(byLevel.get(role.level) ?? []), role]);
    }
    return [...byLevel.entries()]
      .map(([level, roles]) => ({
        level,
        roles,
        rank: Math.min(...roles.map((r) => r.levelRank)),
        headcount: roles.reduce((a, r) => a + r.employeeCount, 0),
      }))
      .sort((a, b) => a.rank - b.rank);
  }, [jobRoles]);

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Milestone size={18} className="text-brand" />
            {t("label.careerPath")}
          </span>
        }
        subtitle={tt("Career levels at 1Moby — roles and current headcount.",
          "ระดับอาชีพของ 1Moby — บทบาท รหัสเกรด และจำนวนพนักงานปัจจุบัน",
        )}
      />
      {/* a pyramid, the top of the company at its peak and the widest step at
          its base (owner, 2026-12-18: "easier to see") */}
      <div className="px-4 pb-1 pt-2 sm:px-5">
        {ladder.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">{tt("No career roles yet.", "ยังไม่มีบทบาทสายอาชีพ")}</p>
        ) : (
          <ol className="flex flex-col items-center gap-1.5">
            {[...ladder].reverse().map((rung, i, all) => {
              // 0 at the peak, 1 at the base
              const k = all.length > 1 ? i / (all.length - 1) : 1;
              const on = look?.level === rung.level;
              const show = (el: HTMLElement) => setLook({ level: rung.level, box: el.getBoundingClientRect() });
              return (
                <li
                  key={rung.level}
                  role="button"
                  tabIndex={0}
                  aria-expanded={on}
                  aria-label={`${lv(rung.level)}: ${tt("see who is on this level", "ดูว่าใครอยู่ระดับนี้")}`}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== "mouse") return;
                    const el = e.currentTarget;
                    later(() => show(el), look ? 0 : 180);
                  }}
                  onPointerLeave={(e) => e.pointerType === "mouse" && later(close, 220)}
                  onClick={(e) => (on && (e.nativeEvent as PointerEvent).pointerType !== "mouse" ? close() : show(e.currentTarget))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      on ? close() : show(e.currentTarget);
                    }
                  }}
                  className={cn(
                    "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-4 py-2.5 text-white shadow-[0_2px_8px_rgb(16_24_40/.12)] outline-offset-2 transition-[filter] focus-visible:outline-2 focus-visible:outline-brand max-md:!w-full",
                    on && "brightness-110",
                  )}
                  style={{
                    width: `${42 + k * 58}%`,
                    background: `linear-gradient(90deg, hsl(218 ${78 - k * 8}% ${18 + k * 26}%), hsl(214 ${88 - k * 6}% ${26 + k * 26}%))`,
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-tight">{lv(rung.level)}</span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {rung.roles.map((r) => (
                        <span key={r.id} className="rounded-full bg-white/18 px-2 py-0.5 text-[11px] font-semibold">
                          {r.name}
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xl font-extrabold leading-none tabular-nums">{rung.headcount}</span>
                    <span className="block text-[10px] text-white/75">{t("label.headcount")}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        {look ? (
          <PeopleLook
            box={look.box}
            title={lv(look.level)}
            people={people.filter((p) => p.level === look.level)}
            onEnter={() => clearTimeout(timer.current)}
            onLeave={() => later(close, 220)}
            onClose={close}
          />
        ) : null}
      </div>
      <div className="p-5 pt-4">
        <Note>
          {tt("A promotion moves the employee up one step, which changes the levels they are expected to reach.",
            "การเลื่อนระดับจะทำให้พนักงานขยับขึ้นหนึ่งขั้น และเปลี่ยนระดับสมรรถนะที่คาดหวังจากเขา",
          )}
        </Note>
      </div>
    </Card>
  );
}

/**
 * Who is on a step: a small clean panel under it, names and positions only,
 * scrolling when the list is long. Escape, a press outside or scrolling the
 * page closes it.
 */
function PeopleLook({
  box,
  title,
  people,
  onEnter,
  onLeave,
  onClose,
}: {
  box: DOMRect;
  title: string;
  people: AdminEmployeeRow[];
  onEnter: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const { tt } = useT();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !(t as Element).closest?.('[aria-expanded="true"]')) onClose();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", down);
    window.addEventListener("scroll", onClose, { passive: true });
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("scroll", onClose);
    };
  }, [onClose]);

  const sorted = [...people].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  const W = 320;
  const H = 360;
  const left = Math.max(12, Math.min(box.left + box.width / 2 - W / 2, window.innerWidth - W - 12));
  // beside the step when there is room, so the steps under it stay free to point at;
  // else under it, else over it
  const side = window.innerWidth - box.right > W + 24;
  const below = window.innerHeight - box.bottom > H + 16 || box.top < H + 16;
  const style = side
    ? { left: box.right + 12, top: Math.max(12, Math.min(box.top - 8, window.innerHeight - H - 12)), width: W }
    : below
      ? { left, top: box.bottom + 8, width: W }
      : { left, bottom: window.innerHeight - box.top + 8, width: W };

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-label={title}
      onPointerEnter={onEnter}
      onPointerLeave={(e) => e.pointerType === "mouse" && onLeave()}
      className={cn(
        "people-look fixed z-[80] overflow-hidden rounded-2xl border border-line bg-[var(--color-card)] text-ink shadow-[0_12px_32px_rgb(16_24_40/.18)]",
        side ? "origin-left" : below ? "origin-top" : "origin-bottom",
      )}
      style={style}
    >
      <p className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-2.5">
        <span className="truncate text-sm font-bold">{title}</span>
        <span className="shrink-0 text-xs text-muted tabular-nums">{tt(sorted.length === 1 ? "1 person" : `${sorted.length} people`, `${sorted.length} คน`)}</span>
      </p>
      {sorted.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted">{tt("Nobody on this level yet.", "ยังไม่มีใครอยู่ระดับนี้")}</p>
      ) : (
        <ul className="max-h-72 overflow-y-auto overscroll-contain py-1">
          {sorted.map((p) => (
            <li key={p.id} className={cn("flex items-center gap-2.5 px-4 py-1.5", !p.active && "opacity-50")}>
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface text-[11px] font-bold text-muted">
                {p.name.trim().charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold leading-tight">{p.name}</span>
                <span className="block truncate text-xs text-muted">
                  {p.positionName ?? p.jobRoleName}
                  {p.active ? "" : ` · ${tt("Inactive", "ไม่ใช้งาน")}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>,
    document.body,
  );
}
