"use client";

import { useEffect, useRef } from "react";
import { reducedMotion } from "./motion";

/** what an address names, and the id the page gives that thing */
const NAMED = ["goal", "badge", "certificate"] as const;
/** pages whose older notifications only named the page */
const USUAL: Record<string, string> = { "/lms": "assigned" };

const WANTED = "1moby:point-out";
const LOOK_EVERY_MS = 120;
const GIVE_UP_MS = 10_000;

let stop = () => {};

/**
 * Follow an address to the exact thing it is about: wait for the page to show
 * it, bring it to the middle of the screen and let it glow once.
 *
 *   /idp?goal=abc            → #goal-abc
 *   /badges?badge=key#badges → #badge-key, or the section if it is not there
 *   /assessment#result       → #result
 */
export function pointOut(href: string) {
  stop();
  const url = new URL(href, window.location.origin);
  const named = NAMED.flatMap((n) => {
    const value = url.searchParams.get(n);
    return value ? [`${n}-${value}`] : [];
  })[0];
  const section = url.hash.slice(1) || USUAL[url.pathname];
  const first = named ?? section;
  if (!first) return;

  const started = Date.now();
  let sectionSince = 0;
  const timer = window.setInterval(() => {
    if (Date.now() - started > GIVE_UP_MS) return stop();
    // the page may hold it behind a tab or a "see all"
    window.dispatchEvent(new CustomEvent(WANTED, { detail: first }));
    const el = onScreen(first);
    if (el) {
      stop();
      return show(el, first === section);
    }
    // the page is here without it (a goal since removed): its section will do
    const around = section && section !== first ? onScreen(section) : null;
    if (!around) return;
    sectionSince ||= Date.now();
    if (Date.now() - sectionSince > 1500) {
      stop();
      show(around, true);
    }
  }, LOOK_EVERY_MS);
  stop = () => {
    window.clearInterval(timer);
    stop = () => {};
  };
}

/** For a page that keeps things behind a tab: called with the id being looked for. */
export function usePointedOut(reveal: (id: string) => void) {
  const latest = useRef(reveal);
  latest.current = reveal;
  useEffect(() => {
    const on = (e: Event) => latest.current((e as CustomEvent<string>).detail);
    window.addEventListener(WANTED, on);
    return () => window.removeEventListener(WANTED, on);
  }, []);
}

function onScreen(id: string) {
  const el = document.getElementById(id);
  if (!el || !el.getClientRects().length) return null;
  return getComputedStyle(el).visibility === "hidden" ? null : el;
}

function show(el: HTMLElement, section: boolean) {
  const calm = reducedMotion();
  el.scrollIntoView({ block: section ? "start" : "center", inline: "center", behavior: calm ? "auto" : "smooth" });
  const lit = { boxShadow: "0 0 0 8px rgb(0 107 255 / .14), 0 0 0 2px rgb(0 107 255 / .55)", borderRadius: "14px" };
  const off = { boxShadow: "0 0 0 8px rgb(0 107 255 / 0), 0 0 0 2px rgb(0 107 255 / 0)", borderRadius: "14px" };
  el.animate([off, { ...lit, offset: 0.2 }, { ...lit, offset: 0.65 }, off], {
    duration: 2600,
    // after the page has glided there
    delay: calm ? 0 : 350,
    easing: "ease-in-out",
  });
}
