"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Megaphone, Pin, Users } from "lucide-react";
import { Card, EmptyState, Modal, Pill, Tabs } from "@/components/ui";
import { SearchInput } from "@/components/admin/shared";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { markAnnouncementRead } from "@/server/announcements";
import type { AnnouncementFeed as Feed } from "./types";
import { audienceLabel, channelLabel, excerpt, formatWhen, pick } from "./format";

/**
 * What every signed-in person sees at /announcements.
 *
 * The rows arrive already narrowed to this viewer's audience (the server never
 * sends anyone else's); the unread filter and the search then work on them in
 * the browser, instantly.
 *
 * A click lifts the announcement up as a card over the dimmed feed, which is
 * also what records the read receipt. The open one is in the URL (?open=), so a
 * notification can link straight to it and Back closes it.
 */
export function AnnouncementFeed({
  feed,
  filter: initialFilter,
  query,
  openId: initialOpenId = null,
  keepView = false,
}: {
  feed: Feed;
  filter: "all" | "unread";
  query: string;
  /** the announcement a link asked for */
  openId?: string | null;
  /** on the tabbed page: keep ?view=feed when the filters change the URL */
  keepView?: boolean;
}) {
  const { t, tt, lang } = useT();
  // the whole feed is here: the unread filter and the search are instant,
  // with the URL kept in step so a refresh or a link opens the same view
  const [filter, setFilter] = useState(initialFilter);
  const [draftQuery, setDraftQuery] = useState(query);
  useEffect(() => {
    setFilter(initialFilter);
    setDraftQuery(query);
  }, [initialFilter, query]);

  const [openId, setOpenId] = useState(initialOpenId);
  // a notification followed while already here changes the address; the address,
  // not the prop, is asked, since a late re-render may still carry a closed one
  useEffect(() => {
    setOpenId(new URLSearchParams(window.location.search).get("open"));
  }, [initialOpenId]);
  // read in this visit, before the server's copy catches up
  const [readNow, setReadNow] = useState<ReadonlySet<string>>(new Set());
  const isRead = (a: Feed["items"][number]) => a.read || readNow.has(a.id);
  const current = feed.items.find((a) => a.id === openId) ?? null;
  const currentId = current?.id;
  const currentUnread = current ? !current.read : false;
  useEffect(() => {
    if (!currentId || !currentUnread) return;
    setReadNow((s) => (s.has(currentId) ? s : new Set(s).add(currentId)));
    void markAnnouncementRead(currentId);
  }, [currentId, currentUnread]);

  // Back closes the card instead of leaving the page
  useEffect(() => {
    const onPop = () => setOpenId(new URLSearchParams(window.location.search).get("open"));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const open = (id: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("open", id);
    window.history.pushState(null, "", url);
    setOpenId(id);
  };
  const close = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("open");
    window.history.replaceState(null, "", url);
    setOpenId(null);
  };

  const sync = (f: "all" | "unread", q: string) => {
    const params = new URLSearchParams();
    if (keepView) params.set("view", "feed");
    if (f !== "all") params.set("filter", f);
    if (q.trim()) params.set("q", q.trim());
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `/announcements?${qs}` : "/announcements");
  };

  const items = useMemo(() => {
    const needle = draftQuery.trim().toLowerCase();
    return feed.items.filter((a) => {
      // the one being read stays put until its card is closed
      if (filter === "unread" && (a.read || readNow.has(a.id)) && a.id !== openId) return false;
      if (!needle) return true;
      return [a.titleEn, a.titleTh, a.bodyEn, a.bodyTh].some((v) => v?.toLowerCase().includes(needle));
    });
  }, [feed.items, filter, draftQuery, readNow, openId]);
  const unread = feed.items.filter((a) => !isRead(a)).length;

  const nothingAtAll = feed.totalCount === 0;

  return (
    <>
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={filter}
            onChange={(v) => {
              setFilter(v);
              sync(v, draftQuery);
            }}
            options={[
              { value: "all" as const, label: t("label.all") },
              {
                value: "unread" as const,
                label: `${tt("Unread", "ยังไม่ได้อ่าน")}${
                  unread ? ` (${unread})` : ""
                }`,
              },
            ]}
          />
          <SearchInput
            className="w-full sm:w-72"
            value={draftQuery}
            onChange={(v) => {
              setDraftQuery(v);
              sync(filter, v);
            }}
            placeholder={tt("Search announcements...", "ค้นหาประกาศ...")}
          />
        </div>
      </Card>

      <div className="mt-5 space-y-3">
        {items.map((a) => {
          const title = pick(lang, a.titleEn, a.titleTh);
          const body = pick(lang, a.bodyEn, a.bodyTh);
          const read = isRead(a);
          return (
            <button
              key={a.id}
              type="button"
              aria-haspopup="dialog"
              onClick={() => open(a.id)}
              className="block w-full rounded-xl text-left"
            >
              <Card
                interactive
                className={cn(
                  "flex gap-4 p-5",
                  !read && "border-brand/40 bg-brand-tint/20",
                )}
              >
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-xl",
                    read ? "bg-surface text-muted" : "bg-brand-tint text-brand",
                  )}
                >
                  <Megaphone size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-bold text-ink">
                      {a.pinned ? (
                        <Pin
                          size={13}
                          className="mr-1 inline -translate-y-px text-amber"
                          aria-label={tt("Pinned", "ปักหมุด")}
                        />
                      ) : null}
                      {title}
                    </p>
                    {!read ? (
                      <span className="mt-1 flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-brand">
                        <span className="size-2 rounded-full bg-brand" aria-hidden />
                        {tt("New", "ใหม่")}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {excerpt(body)}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Pill tone="brand">
                      <Users size={11} className="mr-1" />
                      {audienceLabel(a.audience, a.audienceLabel, lang)}
                    </Pill>
                    <Pill>{channelLabel(a.channel, lang)}</Pill>
                    <span className="flex items-center gap-1 text-[11px] text-muted">
                      <CalendarDays size={12} />
                      {formatWhen(a.publishedAt, lang)}
                    </span>
                  </div>
                </div>
              </Card>
            </button>
          );
        })}

        {items.length === 0 ? (
          <Card className="p-2">
            <EmptyState
              title={
                nothingAtAll
                  ? tt("No announcements yet", "ยังไม่มีประกาศ")
                  : filter === "unread"
                    ? tt("Nothing unread", "อ่านครบทุกประกาศแล้ว")
                    : tt("Nothing matches your search", "ไม่พบประกาศที่ตรงกับการค้นหา")
              }
              hint={
                nothingAtAll
                  ? tt("Announcements addressed to you will appear here as soon as they are published.",
                      "ประกาศที่ส่งถึงคุณจะแสดงที่นี่ทันทีที่มีการเผยแพร่",
                    )
                  : undefined
              }
            />
          </Card>
        ) : null}
      </div>

      <Modal
        open={Boolean(current)}
        onClose={close}
        width="max-w-2xl"
        title={
          current ? (
            <span className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand">
                <Megaphone size={18} />
              </span>
              <span className="min-w-0 self-center leading-snug">
                {pick(lang, current.titleEn, current.titleTh)}
              </span>
            </span>
          ) : (
            ""
          )
        }
        subtitle={
          current ? (
            <span className="mt-2.5 flex flex-wrap items-center gap-2">
              {current.pinned ? (
                <Pill tone="warn">
                  <Pin size={11} className="mr-1" />
                  {tt("Pinned", "ปักหมุด")}
                </Pill>
              ) : null}
              <Pill tone="brand">
                <Users size={11} className="mr-1" />
                {audienceLabel(current.audience, current.audienceLabel, lang)}
              </Pill>
              <Pill>{channelLabel(current.channel, lang)}</Pill>
              <span className="flex items-center gap-1 text-[11px]">
                <CalendarDays size={12} />
                {formatWhen(current.publishedAt, lang)}
              </span>
            </span>
          ) : undefined
        }
      >
        {current ? (
          <p className="whitespace-pre-line text-sm leading-relaxed text-ink">
            {pick(lang, current.bodyEn, current.bodyTh)}
          </p>
        ) : null}
      </Modal>
    </>
  );
}
