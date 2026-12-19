"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Dices, RotateCcw } from "lucide-react";
import { BadgeArt } from "@/components/profile/BadgeArt";
import { BADGE_ICONS } from "@/components/profile/BadgeMedal";
import {
  BASES,
  COLORS,
  MOVE,
  RIBBONS,
  randomDesign,
  type BadgeDesign,
  type Part,
} from "@/lib/badge-design";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const ICON_NAMES = Object.keys(BADGE_ICONS);

const PARTS: { key: Part; en: string; th: string }[] = [
  { key: "base", en: "Base", th: "ฐาน" },
  { key: "ribbon", en: "Ribbon", th: "ริบบิ้น" },
  { key: "icon", en: "Icon", th: "ไอคอน" },
  { key: "text", en: "Text", th: "ข้อความ" },
];

/**
 * Put a badge together (owner, 2026-12-19): pick a base, a ribbon and an
 * icon, a colour for each and the text's, move all but the base up or down,
 * or shuffle for one that looks like no other badge. The preview counts up
 * as if it were earned again and again; that can be switched off.
 */
export function BadgeDesigner({
  design,
  title,
  taken,
  onChange,
}: {
  design: BadgeDesign;
  title: string;
  /** the designs of the other badges, so a shuffle never repeats one */
  taken: BadgeDesign[];
  onChange: (d: BadgeDesign) => void;
}) {
  const { tt } = useT();
  const [part, setPart] = useState<Part>("base");
  const [counting, setCounting] = useState(true);
  const [count, setCount] = useState(2);

  useEffect(() => {
    if (!counting) return;
    const t = setInterval(() => setCount((n) => (n >= 6 ? 2 : n + 1)), 1400);
    return () => clearInterval(t);
  }, [counting]);

  const set = (next: Partial<BadgeDesign>) => onChange({ ...design, ...next });
  const move = (by: number) => {
    if (part === "base") return;
    const v = Math.max(-MOVE, Math.min(MOVE, design.y[part] + by));
    set({ y: { ...design.y, [part]: v } });
  };

  const choices =
    part === "base"
      ? BASES.map((b) => ({ key: b, on: design.base === b, pick: () => set({ base: b }), art: { ...design, base: b } }))
      : part === "ribbon"
        ? RIBBONS.map((r) => ({ key: r, on: design.ribbon === r, pick: () => set({ ribbon: r }), art: { ...design, ribbon: r } }))
        : part === "icon"
          ? ICON_NAMES.map((i) => ({ key: i, on: design.icon === i, pick: () => set({ icon: i }), art: null }))
          : [];

  return (
    <div className="grid gap-4 sm:grid-cols-[150px_minmax(0,1fr)]">
      {/* the preview */}
      <div className="flex flex-col items-center gap-2 rounded-2xl bg-surface p-3">
        <BadgeArt design={design} title={title || tt("Badge", "เหรียญ")} count={counting ? count : undefined} size={126} />
        <label className="flex cursor-pointer items-center gap-2 text-[11px] font-bold text-muted">
          <input type="checkbox" checked={counting} onChange={(e) => setCounting(e.target.checked)} className="accent-[var(--color-brand)]" />
          {tt("Show the count", "แสดงจำนวนครั้ง")}
        </label>
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <div role="tablist" className="flex flex-1 gap-0.5 rounded-xl bg-surface p-0.5">
            {PARTS.map((p) => (
              <button
                key={p.key}
                type="button"
                role="tab"
                aria-selected={part === p.key}
                onClick={() => setPart(p.key)}
                className={cn(
                  "min-h-8 flex-1 rounded-[10px] px-2 text-xs font-bold transition-colors",
                  part === p.key ? "bg-[var(--color-card)] text-ink shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {tt(p.en, p.th)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onChange(randomDesign(ICON_NAMES, [...taken, design]))}
            title={tt("Shuffle: a look no other badge has", "สุ่มแบบที่ไม่ซ้ำกับเหรียญอื่น")}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line px-2.5 text-xs font-bold text-ink transition-transform hover:bg-surface active:scale-95"
          >
            <Dices size={15} />
            {tt("Shuffle", "สุ่ม")}
          </button>
        </div>

        {/* what the part can be */}
        {choices.length ? (
          <div className="scroll-thin mt-3 flex gap-1.5 overflow-x-auto pb-1">
            {choices.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={c.on}
                title={c.key.replace(/-/g, " ")}
                onClick={c.pick}
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-xl border-2 transition-colors",
                  c.on ? "border-brand bg-brand/5" : "border-transparent bg-surface hover:border-line",
                )}
              >
                {c.art ? (
                  <BadgeArt design={c.art} size={36} />
                ) : (
                  (() => {
                    const Pic = BADGE_ICONS[c.key]!;
                    return <Pic size={18} className="text-ink" aria-hidden />;
                  })()
                )}
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-muted">{tt("The text is the badge's title.", "ข้อความบนเหรียญคือชื่อเหรียญ")}</p>
        )}

        {/* its colour: twelve, drawn in this part's own tone on the badge */}
        <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label={tt("Colour", "สี")}>
          {COLORS.map((col, i) => {
            const on = design.c[part] === i;
            return (
              <button
                key={col.en}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={tt(col.en, col.th)}
                title={tt(col.en, col.th)}
                onClick={() => set({ c: { ...design.c, [part]: i } })}
                className={cn(
                  "size-6 rounded-full transition-transform active:scale-90",
                  on ? "ring-2 ring-ink ring-offset-2 ring-offset-[var(--color-card)]" : "hover:scale-110",
                )}
                style={{ background: col.swatch }}
              />
            );
          })}
        </div>

        {/* its place, for all but the base */}
        {part !== "base" ? (
          <div className="mt-3 flex items-center gap-1.5 text-xs font-bold text-muted">
            <span className="mr-1">{tt("Position", "ตำแหน่ง")}</span>
            <button type="button" aria-label={tt("Move up", "เลื่อนขึ้น")} onClick={() => move(-2)} disabled={design.y[part] <= -MOVE} className="grid size-8 place-items-center rounded-lg border border-line text-ink hover:bg-surface disabled:opacity-40">
              <ChevronUp size={16} />
            </button>
            <button type="button" aria-label={tt("Move down", "เลื่อนลง")} onClick={() => move(2)} disabled={design.y[part] >= MOVE} className="grid size-8 place-items-center rounded-lg border border-line text-ink hover:bg-surface disabled:opacity-40">
              <ChevronDown size={16} />
            </button>
            {design.y[part] !== 0 ? (
              <button type="button" onClick={() => set({ y: { ...design.y, [part]: 0 } })} className="ml-1 inline-flex min-h-8 items-center gap-1 rounded-lg px-2 hover:bg-surface hover:text-ink">
                <RotateCcw size={13} />
                {tt("Reset", "ตั้งค่าเดิม")}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
