"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Bell, Languages, Menu, Pin, Users } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Modal, Pill } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { useViewer } from "@/lib/viewer";
import { useUi } from "@/lib/ui-state";
import { pointOut } from "@/lib/point-out";
import { useStreakPlaying } from "@/components/streak/streak-store";
import { markAllNotificationsRead, markNotificationRead } from "@/server/announcements";
import type { NotificationFeed, NotificationRow } from "@/components/announcements/types";
import { audienceLabel, formatWhen, pick } from "@/components/announcements/format";
import { useMobileNav } from "./mobile-nav";
import { NotificationIcon } from "./NotificationIcon";
import { NotificationList } from "./NotificationList";
import { NotificationPops } from "./NotificationPops";

/** how often a page in front of someone looks for news */
const LOOK_EVERY_MS = 60_000;
/** the newest notification this browser has already shown, per account */
const SHOWN_KEY = (userId: string) => `1moby-notifications-shown:${userId}`;
/** more than this at once is a list, and the bell has the list */
const MOST_POPS = 3;

export function Topbar() {
  const viewer = useViewer();
  const { tt, lang, setLang } = useT();
  const { setOpen: setNavOpen } = useMobileNav();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRow[]>([]);
  /** the one being read as a card */
  const [reading, setReading] = useState<NotificationRow | null>(null);
  const [unreadBy, setUnreadBy] = useState<NotificationFeed["unread"]>({});
  const unread = Object.values(unreadBy).reduce((sum, n) => sum + n, 0);
  const [loaded, setLoaded] = useState(false);
  // bumps when the unread count goes up, which swings the bell once
  const [ring, setRing] = useState(0);
  const lastUnread = useRef(0);
  useEffect(() => {
    if (unread > lastUnread.current) setRing((r) => r + 1);
    lastUnread.current = unread;
  }, [unread]);
  const [, startTransition] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  /** arrived since the last look; shown in the corner, then gone */
  const [pops, setPops] = useState<NotificationRow[]>([]);
  const gone = useCallback((id: string) => setPops((list) => list.filter((n) => n.id !== id)), []);
  const openNow = useRef(open);
  openNow.current = open;
  const shown = useRef<string | null>(null);

  const load = useCallback(async () => {
    let feed: NotificationFeed;
    try {
      // the open list filters by category, so it needs more than the latest
      const res = await fetch(openNow.current ? "/api/notifications?all" : "/api/notifications", { cache: "no-store" });
      if (!res.ok || res.redirected) return;
      feed = await res.json();
    } catch {
      return; // offline for a moment; the next look catches up
    }
    setItems(feed.items);
    setUnreadBy(feed.unread);
    setLoaded(true);

    const key = SHOWN_KEY(viewer.userId);
    let last = shown.current;
    try {
      last = localStorage.getItem(key) ?? last;
    } catch {
      /* private mode: this page still remembers */
    }
    const newest = feed.items[0]?.createdAt ?? "0";
    if (last === null || newest > last) {
      shown.current = newest;
      try {
        localStorage.setItem(key, newest);
      } catch {
        /* as above */
      }
    }
    // a browser seen for the first time has no "new": the bell shows it all
    if (last === null || openNow.current) return;
    const fresh = feed.items.filter((n) => !n.read && n.createdAt > last).slice(0, MOST_POPS).reverse();
    if (fresh.length) {
      setPops((list) => [...list.filter((n) => !fresh.some((f) => f.id === n.id)), ...fresh].slice(-MOST_POPS));
    }
  }, [viewer.userId]);

  /**
   * The bell looks again when the page changes, when something was just done
   * (every finished action says so in a toast), when the streak scene is over,
   * when the tab comes back to the front, and once a minute while it is there.
   * A tab in the background asks for nothing.
   */
  const pathname = usePathname();
  const { toast } = useUi();
  const toastId = toast?.id;
  const playing = useStreakPlaying();
  useEffect(() => {
    if (!playing) void load();
  }, [load, pathname, playing]);
  useEffect(() => {
    if (toastId) void load();
  }, [load, toastId]);
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") void load();
    };
    const every = window.setInterval(look, LOOK_EVERY_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(every);
      document.removeEventListener("visibilitychange", look);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    setPops([]); // the list says it all
    void load();
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open, load]);

  const markAllRead = () => {
    setItems((list) => list.map((n) => ({ ...n, read: true })));
    setUnreadBy({});
    startTransition(async () => {
      await markAllNotificationsRead();
      await load();
    });
  };

  const openNotification = (n: NotificationRow) => {
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    if (!n.read) setUnreadBy((by) => ({ ...by, [n.kind]: Math.max(0, (by[n.kind] ?? 0) - 1) }));
    setOpen(false);
    // straight to the very thing it is about; only one that leads nowhere, an
    // announcement above all, is read here as a card
    if (n.href) {
      router.push(n.href);
      pointOut(n.href);
    } else setReading(n);
    startTransition(async () => {
      await markNotificationRead(n.id);
      await load();
    });
  };

  return (
    <header className="app-top sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-white/85 px-3 backdrop-blur max-lg:h-[60px] sm:px-4 lg:px-10">
      {/* nav trigger, mobile only - sits in the bar rather than floating over it.
          Below lg it is the "more" affordance next to the bottom tab bar. */}
      <button
        type="button"
        onClick={() => setNavOpen(true)}
        aria-label={tt("Open navigation", "เปิดเมนู")}
        className="grid size-9 shrink-0 place-items-center rounded-lg border border-line text-ink transition-colors duration-150 hover:bg-surface active:scale-95 active:bg-surface max-lg:size-11 lg:hidden"
      >
        <Menu size={18} />
      </button>

      <span className="flex-1" />
      {/* language: one control the height of its neighbours, a thumb that slides to
          the language picked (owner, 2026-12-18: "make it nice") */}
      <div
        role="group"
        aria-label={tt("Language", "ภาษา")}
        className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-line bg-surface/60 p-[3px] pl-2 max-lg:h-11"
      >
        <Languages size={15} aria-hidden className="shrink-0 text-muted" />
        <span className="relative grid h-full grid-cols-2">
          <i
            aria-hidden
            className={cn(
              "absolute inset-y-0 left-0 w-1/2 rounded-md bg-brand shadow-[0_1px_2px_rgb(16_24_40/.12),0_2px_6px_rgb(0_102_255/.3)] transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none",
              lang === "th" && "translate-x-full",
            )}
          />
          {(["en", "th"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              onClick={() => setLang(l)}
              className={cn(
                "relative z-10 min-w-10 rounded-md px-2 text-xs font-bold transition-colors duration-200 max-lg:min-w-11",
                lang === l ? "text-white" : "text-muted hover:text-ink",
              )}
            >
              {l === "en" ? "EN" : "ไทย"}
            </button>
          ))}
        </span>
      </div>

      {/* light or dark, beside the language (owner, 2026-12-18) */}
      <ThemeToggle />

      {/* notifications */}
      <div className="relative shrink-0" ref={ref}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label={tt("Notifications", "การแจ้งเตือน")}
          aria-expanded={open}
          className="relative grid size-9 place-items-center rounded-lg border border-line text-muted transition-colors duration-150 hover:bg-surface hover:text-ink active:scale-95 active:bg-surface max-lg:size-11"
        >
          <Bell key={ring} size={17} className={ring ? "animate-bell-ring" : undefined} />
          {unread > 0 ? (
            <span
              key={`badge-${unread}`}
              className="animate-pop absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white"
            >
              {unread}
            </span>
          ) : null}
        </button>

        {open ? (
          <NotificationList
            items={items}
            unread={unreadBy}
            loaded={loaded}
            onOpen={openNotification}
            onReadAll={markAllRead}
          />
        ) : null}
      </div>

      {/* the streak scene covers the page; news waits for it to end */}
      <NotificationPops items={playing ? [] : pops} onOpen={openNotification} onGone={gone} />

      <Modal
        open={Boolean(reading)}
        onClose={() => setReading(null)}
        width={reading?.announcement ? "max-w-2xl" : "max-w-lg"}
        title={reading ? <ReadingTitle n={reading} /> : ""}
        subtitle={
          reading?.announcement ? (
            <span className="mt-2.5 flex flex-wrap items-center gap-2">
              {reading.announcement.pinned ? (
                <Pill tone="warn">
                  <Pin size={11} className="mr-1" />
                  {tt("Pinned", "ปักหมุด")}
                </Pill>
              ) : null}
              <Pill tone="brand">
                <Users size={11} className="mr-1" />
                {audienceLabel(reading.announcement.audience, reading.announcement.audienceLabel, lang)}
              </Pill>
              <span className="text-[11px]">{formatWhen(reading.createdAt, lang)}</span>
            </span>
          ) : reading ? (
            formatWhen(reading.createdAt, lang)
          ) : undefined
        }
      >
        {reading ? (
          <p className="whitespace-pre-line text-sm leading-relaxed text-ink">
            {pick(lang, reading.bodyEn, reading.bodyTh)}
          </p>
        ) : null}
      </Modal>

      {/* identity */}
      <div className="hidden items-center gap-2 rounded-lg border border-line px-3 py-1.5 sm:flex">
        <span className="text-xs">
          <span className="block font-semibold leading-tight text-ink">
            {viewer.name}
          </span>
          <span className="block leading-tight text-muted">
            {[lang === "th" ? (viewer.roleNameTh ?? viewer.roleName) : viewer.roleName, viewer.jobRoleName]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </div>
    </header>
  );
}

function ReadingTitle({ n }: { n: NotificationRow }) {
  const { lang } = useT();
  return (
    <span className="flex items-start gap-3">
      <NotificationIcon n={n} size={40} />
      <span className="min-w-0 self-center leading-snug">{pick(lang, n.titleEn, n.titleTh)}</span>
    </span>
  );
}
