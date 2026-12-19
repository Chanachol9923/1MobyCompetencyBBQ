"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Emblem, type Biome } from "@/components/idp/biomes";
import { canGoBack } from "@/components/ui/BackLink";
import { Moby } from "@/components/learning/Moby";
import { reducedMotion } from "@/lib/motion";

const CLOSE_MS = 340;
const OPEN_MS = 460;
/** the gate stays shut at least this long, so Moby's flight to the land is seen whole */
const MIN_SHUT_MS = 1000;
/** no page for this long: open again on the old one */
const GIVE_UP_MS = 7000;
const EVENT = "1moby-travel";
/** a land, or the open sky between them for a page that belongs to none */
export type Land = Biome["id"] | "sky";
type Colours = { veil: string; rim: string; id?: Biome["id"] };
/** bright, light colours of each land (owner, 2026-12-19: Managerial like #f7a83a) */
const LANDS: Record<Land, Colours> = {
  forest: { veil: "#4cc08a", rim: "#c9f2dc", id: "forest" },
  forge: { veil: "#55a8ea", rim: "#d3ebfc", id: "forge" },
  peaks: { veil: "#f7a83a", rim: "#ffe2b5", id: "peaks" },
  sky: { veil: "#5fb0f5", rim: "#d6ecff" },
};

/** Go to a page of a land through its gate. For a link, `data-travel` does the same. */
export function travel(href: string, land: Land) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { href, land } }));
}

/**
 * The way between the pages of one world: the view closes to a point in the
 * bright colours of the land while Moby flies over to the land's sign, and
 * opens on the next page. The
 * map, a stronghold and a lesson then feel like one place and no half-loaded
 * page is ever seen (owner, 2026-12-17). It stands in the layout, so it lives
 * through the change. A link with `data-travel="forest|forge|peaks|sky"` uses
 * it, a `BackLink` too; every other link works as always.
 */
export function TravelVeil() {
  const router = useRouter();
  const pathname = usePathname();
  const [land, setLand] = useState<Land | null>(null);
  const [phase, setPhase] = useState<"close" | "open">("close");
  const leaving = useRef<string | null>(null);
  const timer = useRef(0);
  const shutAt = useRef(0);

  useEffect(() => {
    const go = (href: string, to: Land, back = false) => {
      const leave = () => (back ? router.back() : router.push(href));
      if (leaving.current !== null) return;
      const url = new URL(href, window.location.href);
      if (reducedMotion() || (!back && url.pathname === window.location.pathname)) {
        leave();
        return;
      }
      if (!back) router.prefetch(href);
      leaving.current = window.location.pathname;
      shutAt.current = Date.now();
      setPhase("close");
      setLand(to);
      timer.current = window.setTimeout(() => {
        leave();
        timer.current = window.setTimeout(() => setPhase("open"), GIVE_UP_MS);
      }, CLOSE_MS);
    };
    const onTravel = (e: Event) => {
      const { href, land: to } = (e as CustomEvent<{ href: string; land: Land }>).detail;
      go(href, to);
    };
    // before Next's own handler, which would change the page at once
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[data-travel]");
      const to = a?.dataset.travel as Land | undefined;
      if (!a || !to || !(to in LANDS) || a.target || a.origin !== window.location.origin) return;
      e.preventDefault();
      e.stopPropagation();
      go(a.pathname + a.search + a.hash, to, "back" in a.dataset && canGoBack());
    };
    window.addEventListener(EVENT, onTravel);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener(EVENT, onTravel);
      document.removeEventListener("click", onClick, true);
    };
  }, [router]);

  // the address has changed: open once the page itself is there, not its grey outline
  useEffect(() => {
    if (leaving.current === null || pathname === leaving.current) return;
    const since = Date.now();
    const id = window.setInterval(() => {
      if (document.querySelector("[data-page-loading]") && Date.now() - since < GIVE_UP_MS) return;
      window.clearInterval(id);
      window.clearTimeout(timer.current);
      const wait = Math.max(120, MIN_SHUT_MS - (Date.now() - shutAt.current));
      timer.current = window.setTimeout(() => setPhase("open"), wait);
    }, 60);
    return () => window.clearInterval(id);
  }, [pathname]);
  useEffect(() => {
    if (phase !== "open") return;
    const id = window.setTimeout(() => {
      leaving.current = null;
      setLand(null);
      setPhase("close");
    }, OPEN_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  if (!land) return null;
  const b = LANDS[land];
  const closing = phase === "close";
  return (
    <div aria-hidden className="fixed inset-0 z-[100] overflow-hidden">
      <i className={closing ? "veil-close" : "veil-open"} style={{ "--veil": b.veil, "--rim": b.rim } as CSSProperties} />
      {/* Moby flies in from the right and stops beside the land's sign, never over it */}
      <div className={`absolute inset-0 grid place-items-center ${closing ? "veil-sign-in" : "veil-sign-out"}`}>
        <div className="flex items-center gap-5 text-white">
          {b.id ? (
            <span className="veil-place grid size-[132px] place-items-center rounded-full bg-white/20 ring-2 ring-white/50">
              <Emblem id={b.id} size={72} />
            </span>
          ) : null}
          <div className="veil-moby w-[92px]">
            <Moby land={b.id} />
          </div>
        </div>
      </div>
    </div>
  );
}
