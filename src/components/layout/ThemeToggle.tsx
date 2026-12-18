"use client";

import { useEffect, useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { THEME_COOKIE, type Theme } from "@/lib/theme-cookie";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const readTheme = (): Theme =>
  typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light";

/**
 * Light or dark, beside the language switch (owner, 2026-12-18). The new
 * theme spreads as a circle from the button, the sun turns into the moon,
 * and the choice is kept in a cookie so the next page starts in it. With
 * reduced motion it simply changes.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { tt } = useT();
  const [theme, setTheme] = useState<Theme>("light");
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => setTheme(readTheme()), []);

  function apply(next: Theme) {
    document.documentElement.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    setTheme(next);
  }

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
    // the spreading circle is heavy for a computer on the light look
    if (still || !doc.startViewTransition || !ref.current || "lite" in document.documentElement.dataset) return apply(next);
    const r = ref.current.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const run = doc.startViewTransition(() => apply(next));
    run.ready
      .then(() =>
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
          { duration: 520, easing: "cubic-bezier(0.22, 0.8, 0.36, 1)", pseudoElement: "::view-transition-new(root)" },
        ),
      )
      .catch(() => {});
  }

  const dark = theme === "dark";
  return (
    <button
      ref={ref}
      type="button"
      onClick={toggle}
      aria-pressed={dark}
      aria-label={dark ? tt("Switch to light theme", "เปลี่ยนเป็นธีมสว่าง") : tt("Switch to dark theme", "เปลี่ยนเป็นธีมมืด")}
      title={dark ? tt("Light theme", "ธีมสว่าง") : tt("Dark theme", "ธีมมืด")}
      className={cn(
        "relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-line text-muted transition-colors duration-150 hover:bg-surface hover:text-ink active:scale-95 max-lg:size-11",
        className,
      )}
    >
      {/* both icons are there; one turns away as the other turns in */}
      <Sun
        size={17}
        aria-hidden
        className={cn(
          "absolute transition-[transform,opacity] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none",
          dark ? "-rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100",
        )}
      />
      <Moon
        size={16}
        aria-hidden
        className={cn(
          "absolute transition-[transform,opacity] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none",
          dark ? "rotate-0 scale-100 text-[#ffd76a] opacity-100" : "rotate-90 scale-50 opacity-0",
        )}
      />
    </button>
  );
}
