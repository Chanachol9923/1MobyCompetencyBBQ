"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Check, Lock, Plus, X } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-state";
import { useViewer } from "@/lib/viewer";
import { cn } from "@/lib/utils";
import { setBadgePins } from "@/server/engagement";
import { BadgeMedal, badgeIcon, badgeTone, type PinnedBadge } from "./BadgeMedal";

export const PIN_SLOTS = 3;

/** A badge that could be pinned; one never earned is shown locked. */
export type PinChoice = PinnedBadge & { id: string; times: number };

/** The pinned badges beside a name, smallest of all: overlapping, first on top. */
export function BadgeMedals({
  badges,
  size = 20,
  className,
}: {
  badges: PinnedBadge[];
  size?: number;
  className?: string;
}) {
  if (!badges.length) return null;
  return (
    <span className={cn("inline-flex shrink-0 -space-x-1", className)}>
      {badges.map((b, i) => (
        <span key={b.key} className="relative inline-flex" style={{ zIndex: badges.length - i }}>
          <BadgeMedal badge={b} size={size} className="ring-[1.5px]" />
        </span>
      ))}
    </span>
  );
}

/**
 * The viewer's three places and how to change them. A change shows at once and
 * is saved behind it; if the server refuses, it goes back and says why.
 */
export function useBadgePins(choices: PinChoice[]) {
  const { lang } = useT();
  const { notify } = useUi();
  const saved = useViewer().pins;
  const [pins, setPins] = useState<(string | null)[]>(() => saved.map((b) => b?.key ?? null));
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!pending) setPins(saved.map((b) => b?.key ?? null));
  }, [saved, pending]);

  const save = (next: (string | null)[]) => {
    setPins(next);
    start(async () => {
      const result = await setBadgePins({
        badgeIds: next.map((key) => choices.find((c) => c.key === key)?.id ?? null),
      });
      if (!result.ok) notify(lang === "th" ? result.error.th : result.error.en, "error");
    });
  };
  return { pins, save };
}

/** Three round places. Pressing one opens the picker at that place. */
export function BadgeSlots({
  choices,
  pins,
  onSave,
  size = 56,
  onDark = false,
  className,
}: {
  choices: PinChoice[];
  pins: (string | null)[];
  onSave: (pins: (string | null)[]) => void;
  size?: number;
  /** on the blue banner */
  onDark?: boolean;
  className?: string;
}) {
  const { tt, lang } = useT();
  const [slot, setSlot] = useState<number | null>(null);
  const nameOf = (b: PinnedBadge) => (lang === "th" ? (b.nameTh ?? b.nameEn) : b.nameEn);

  return (
    <>
      <div className={cn("flex shrink-0 items-center gap-3", className)}>
        {pins.map((key, i) => {
          const badge = choices.find((c) => c.key === key);
          return (
            <button
              key={i}
              type="button"
              onClick={() => setSlot(i)}
              title={badge ? nameOf(badge) : tt("Pin a badge", "แปะเหรียญตรา")}
              aria-label={
                badge
                  ? tt(`Change badge ${i + 1}: ${nameOf(badge)}`, `เปลี่ยนเหรียญช่องที่ ${i + 1}: ${nameOf(badge)}`)
                  : tt(`Pin a badge in place ${i + 1}`, `แปะเหรียญตราช่องที่ ${i + 1}`)
              }
              className={cn(
                "grid place-items-center rounded-full transition-[transform,background-color,border-color] duration-200 hover:scale-105 active:scale-95",
                onDark && "focus-visible:outline-white",
                !badge && "border-2 border-dashed",
                !badge &&
                  (onDark
                    ? "border-white/55 text-white/85 hover:border-white hover:bg-white/15"
                    : "border-line-2 text-muted hover:border-brand hover:bg-brand-tint hover:text-brand"),
              )}
              style={{ width: size, height: size }}
            >
              {badge ? (
                <span key={badge.key} className="animate-pop grid">
                  <BadgeMedal badge={badge} size={size} className="shadow-[0_6px_16px_rgba(4,16,48,.28)]" />
                </span>
              ) : (
                <Plus size={Math.round(size * 0.4)} />
              )}
            </button>
          );
        })}
      </div>
      <Picker choices={choices} pins={pins} slot={slot} onSlot={setSlot} onSave={onSave} />
    </>
  );
}

function Picker({
  choices,
  pins,
  slot,
  onSlot,
  onSave,
}: {
  choices: PinChoice[];
  pins: (string | null)[];
  slot: number | null;
  onSlot: (slot: number | null) => void;
  onSave: (pins: (string | null)[]) => void;
}) {
  const { tt, lang } = useT();
  const nameOf = (b: PinnedBadge) => (lang === "th" ? (b.nameTh ?? b.nameEn) : b.nameEn);
  const at = slot ?? 0;

  const takeOff = (i: number) => {
    onSave(pins.map((p, j) => (j === i ? null : p)));
    onSlot(i);
  };
  const choose = (key: string) => {
    if (pins[at] === key) return takeOff(at);
    // one already pinned elsewhere changes places with the one here
    const next = pins.map((p, i) => (i === at ? key : p === key ? pins[at]! : p));
    onSave(next);
    const empty = next.indexOf(null);
    if (empty >= 0) onSlot(empty);
  };

  return (
    <Modal
      open={slot !== null}
      onClose={() => onSlot(null)}
      width="max-w-2xl"
      title={tt("Your badges", "เหรียญตราของคุณ")}
      subtitle={tt(
        "Up to three show beside your name, on your profile, the leaderboard and the podium.",
        "เลือกได้สูงสุด 3 เหรียญ แสดงข้างชื่อคุณในโปรไฟล์ ตารางอันดับ และโพเดียม",
      )}
      footer={<Button onClick={() => onSlot(null)}>{tt("Done", "เสร็จแล้ว")}</Button>}
    >
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-surface p-3 sm:gap-3 sm:p-4">
        {pins.map((key, i) => {
          const badge = choices.find((c) => c.key === key);
          return (
            <div key={i} className="relative">
              <button
                type="button"
                aria-pressed={i === at}
                onClick={() => onSlot(i)}
                className={cn(
                  "flex w-full flex-col items-center gap-2 rounded-xl border-2 px-2 py-3 transition-colors duration-200",
                  i === at ? "border-brand bg-white" : "border-transparent hover:bg-white/70",
                )}
              >
                {badge ? (
                  <span key={badge.key} className="animate-pop grid">
                    <BadgeMedal badge={badge} size={56} className="shadow-sm" />
                  </span>
                ) : (
                  <span className="grid size-14 place-items-center rounded-full border-2 border-dashed border-line-2 text-muted">
                    <Plus size={22} />
                  </span>
                )}
                <span className={cn("w-full truncate text-center text-xs font-semibold", badge ? "text-ink" : "text-muted")}>
                  {badge ? nameOf(badge) : tt(`Place ${i + 1}`, `ช่องที่ ${i + 1}`)}
                </span>
              </button>
              {badge ? (
                <button
                  type="button"
                  onClick={() => takeOff(i)}
                  aria-label={tt(`Take off ${nameOf(badge)}`, `เอา${nameOf(badge)}ออก`)}
                  className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-white text-muted shadow-sm ring-1 ring-line transition-colors hover:text-accent"
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      {choices.some((c) => c.times > 0) ? null : (
        <p className="mt-4 text-sm text-muted">
          {tt("You have not earned a badge yet. What each one asks for is on the ", "คุณยังไม่มีเหรียญตรา ดูวิธีได้แต่ละเหรียญที่")}
          <Link href="/badges#badges" className="font-semibold text-brand hover:underline" onClick={() => onSlot(null)}>
            {tt("Achievements page", "หน้าความสำเร็จ")}
          </Link>
        </p>
      )}
      <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-5">
        {choices.map((c) => {
          const Icon = badgeIcon(c.key);
          const place = pins.indexOf(c.key);
          const locked = c.times === 0;
          return (
            <button
              key={c.key}
              type="button"
              disabled={locked}
              aria-pressed={place >= 0}
              onClick={() => choose(c.key)}
              className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-2 transition-colors duration-150 enabled:hover:bg-surface disabled:cursor-not-allowed"
            >
              <span
                className={cn(
                  "relative grid size-12 place-items-center rounded-full",
                  locked ? "bg-surface text-line-2" : cn("bg-gradient-to-br text-white", badgeTone(c)),
                  place >= 0 && "ring-2 ring-brand ring-offset-2",
                )}
              >
                <Icon size={24} strokeWidth={2.2} />
                {locked || place >= 0 ? (
                  <span
                    className={cn(
                      "absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full ring-2 ring-white",
                      locked ? "bg-line text-muted" : "bg-brand text-white",
                    )}
                  >
                    {locked ? <Lock size={10} /> : <Check size={12} strokeWidth={3} />}
                  </span>
                ) : null}
              </span>
              <span className={cn("line-clamp-2 text-center text-xs leading-snug", locked ? "text-muted" : "font-medium text-ink")}>
                {nameOf(c)}
              </span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
