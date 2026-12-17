"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const KEY = "1moby-came-from";

/** The pages of this visit, oldest first. Going back takes the last one off again. */
function trail(): string[] {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}

/** Keeps the trail. Mounted once, around every signed-in page. */
export function BackTrail() {
  const pathname = usePathname();
  useEffect(() => {
    const t = trail();
    if (t.at(-1) === pathname) return;
    if (t.at(-2) === pathname) t.pop();
    else t.push(pathname);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(t.slice(-40)));
    } catch {
      // private mode: the link goes to its own page instead
    }
  }, [pathname]);
  return null;
}

/** Is there a page of this visit to go back to? A tab opened on this page has none. */
export const canGoBack = () => trail().length > 1 && window.history.length > 1;

/** Back to the page the person came from; `href` when they came from outside. */
export function useGoBack() {
  const router = useRouter();
  return (href: string) => (canGoBack() ? router.back() : router.push(href));
}

/**
 * "Back" that goes back: to the page the person was on, as they left it, not
 * to the page this one belongs under. `href` is only for someone who came here
 * straight from outside and has nowhere to go back to.
 */
export function BackLink({
  href,
  className,
  children,
  bare = false,
  land,
}: {
  href: string;
  className?: string;
  /** what it says, when it is not just "Back" */
  children?: ReactNode;
  /** only the behaviour: the look is the caller's */
  bare?: boolean;
  /** goes back through the gate of this land (`TravelVeil`) */
  land?: "forest" | "forge" | "peaks" | "sky";
}) {
  const { tt } = useT();
  const router = useRouter();
  return (
    <Link
      href={href}
      data-back=""
      data-travel={land}
      aria-label={tt("Back", "ย้อนกลับ")}
      onClick={(e) => {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || !canGoBack()) return;
        e.preventDefault();
        router.back();
      }}
      className={cn(
        !bare && "inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-brand max-lg:min-h-11",
        className,
      )}
    >
      {children ?? (
        <>
          <ArrowLeft size={15} /> {tt("Back", "ย้อนกลับ")}
        </>
      )}
    </Link>
  );
}

/** The same as a button, for a notice that has nothing else to offer. */
export function BackButton({ href, className }: { href: string; className?: string }) {
  const { tt } = useT();
  const goBack = useGoBack();
  return (
    <Button variant="outline" className={className} onClick={() => goBack(href)}>
      <ArrowLeft size={15} /> {tt("Back", "ย้อนกลับ")}
    </Button>
  );
}
