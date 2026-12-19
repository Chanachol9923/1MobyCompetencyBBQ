"use client";

import { useState } from "react";
import { Pin } from "lucide-react";
import type { NotificationFeed, NotificationKind, NotificationRow } from "@/components/announcements/types";
import { pick, timeAgo } from "@/components/announcements/format";
import { EMAIL_DELIVERY } from "@/lib/delivery";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { NotificationIcon } from "./NotificationIcon";

/** What people look for, rather than the kinds the system files things under. */
const CATEGORIES: { key: string; en: string; th: string; kinds: NotificationKind[] }[] = [
  { key: "news", en: "Announcements", th: "ประกาศ", kinds: ["ANNOUNCEMENT"] },
  { key: "growth", en: "Assessment & plan", th: "ประเมินและแผน", kinds: ["ASSESSMENT", "IDP"] },
  { key: "learning", en: "Learning", th: "การเรียนรู้", kinds: ["LMS"] },
  { key: "rewards", en: "Rewards", th: "ของรางวัล", kinds: ["REWARD"] },
  { key: "system", en: "System", th: "ระบบ", kinds: ["SYSTEM", "PROBLEM"] },
];

/**
 * The list under the bell, filtered by category. It keeps one height, so
 * changing category never moves the panel, and it starts on "All" each time it
 * is opened, so a forgotten filter cannot hide something new.
 */
export function NotificationList({
  items,
  unread,
  loaded,
  onOpen,
  onReadAll,
}: {
  items: NotificationRow[];
  unread: NotificationFeed["unread"];
  loaded: boolean;
  onOpen: (n: NotificationRow) => void;
  onReadAll: () => void;
}) {
  const { tt, lang } = useT();
  const [chosen, setChosen] = useState("all");
  const category = CATEGORIES.find((c) => c.key === chosen);
  const count = (kinds: NotificationKind[]) => kinds.reduce((sum, k) => sum + (unread[k] ?? 0), 0);
  const total = CATEGORIES.reduce((sum, c) => sum + count(c.kinds), 0);

  const shown = category ? items.filter((n) => category.kinds.includes(n.kind)) : items;
  // a pinned announcement leads its own category; under "All" news stays in order
  if (category?.key === "news") {
    shown.sort((a, b) => Number(b.announcement?.pinned ?? false) - Number(a.announcement?.pinned ?? false));
  }

  const chip = (key: string, label: string, n: number) => (
    <button
      key={key}
      type="button"
      aria-pressed={chosen === key}
      onClick={() => setChosen(key)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150 max-lg:min-h-9",
        chosen === key
          ? "border-brand bg-brand text-white"
          : "border-line text-ink-2 hover:bg-surface",
      )}
    >
      {label}
      {n > 0 ? (
        <span
          className={cn(
            "min-w-4 rounded-full px-1 text-center text-[10px] font-bold leading-4",
            chosen === key ? "bg-white text-brand" : "bg-accent text-white",
          )}
        >
          {n}
        </span>
      ) : null}
    </button>
  );

  return (
    <div className="animate-fade-up absolute right-0 top-11 w-[min(400px,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-line bg-white shadow-xl max-lg:top-[52px]">
      <div className="flex items-center justify-between px-4 pt-3">
        <p className="text-sm font-bold text-ink">{tt("Notifications", "การแจ้งเตือน")}</p>
        <button
          type="button"
          onClick={onReadAll}
          disabled={total === 0}
          className="rounded px-1 text-xs font-medium text-brand transition-colors hover:underline disabled:opacity-45 disabled:hover:no-underline max-lg:min-h-11"
        >
          {tt("Mark all as read", "ทำเป็นอ่านแล้วทั้งหมด")}
        </button>
      </div>
      <div
        role="group"
        aria-label={tt("Category", "หมวดหมู่")}
        className="flex flex-wrap gap-1.5 border-b border-line px-4 pb-3 pt-2.5"
      >
        {chip("all", tt("All", "ทั้งหมด"), total)}
        {CATEGORIES.map((c) => chip(c.key, tt(c.en, c.th), count(c.kinds)))}
      </div>
      {/* keyed, so a category starts from its top */}
      <ul key={chosen} className="animate-enter h-[min(400px,55dvh)] overflow-y-auto scroll-thin">
        {shown.length === 0 ? (
          <li className="grid h-full place-items-center px-4 text-center text-xs text-muted">
            {!loaded
              ? tt("Loading…", "กำลังโหลด…")
              : category
                ? tt(`Nothing under ${category.en} yet`, `ยังไม่มีรายการในหมวด${category.th}`)
                : tt("No notifications yet", "ยังไม่มีการแจ้งเตือน")}
          </li>
        ) : (
          shown.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => onOpen(n)}
                className={cn(
                  "flex w-full gap-3 border-b border-line/70 px-4 py-3 text-left transition-colors duration-150 hover:bg-surface/70 active:bg-surface",
                  !n.read && "bg-brand-tint/60",
                )}
              >
                <span className="mt-0.5 shrink-0">
                  <NotificationIcon n={n} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug text-ink">
                      {n.announcement?.pinned ? (
                        <Pin
                          size={12}
                          className="mr-1 inline -translate-y-px text-amber"
                          aria-label={tt("Pinned", "ปักหมุด")}
                        />
                      ) : null}
                      {pick(lang, n.titleEn, n.titleTh)}
                    </span>
                    <span className="shrink-0 text-[10px] text-muted">{timeAgo(n.createdAt, lang)}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-xs text-muted">
                    {pick(lang, n.bodyEn, n.bodyTh)}
                  </span>
                  {/* only claim an email when one is really sent (lib/delivery) */}
                  {EMAIL_DELIVERY && n.channel !== "IN_APP" ? (
                    <span className="mt-1 inline-block rounded bg-surface px-1.5 py-0.5 text-[10px] text-muted">
                      {tt("also emailed", "ส่งทางอีเมลด้วย")}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
