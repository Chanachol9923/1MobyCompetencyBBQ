"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { KeyRound, LogOut, User, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { StreakNavBadge } from "@/components/streak/StreakNavBadge";
import { signOut } from "next-auth/react";
import { useViewer } from "@/lib/viewer";
import { useT } from "@/lib/i18n";
import { BadgeMedal } from "@/components/profile/BadgeMedal";
import { navFor, type NavItem } from "./nav";
import { ReportProblemButton } from "@/components/problems/ReportProblem";
import { useMobileNav } from "./mobile-nav";
import { BottomNav, NAV_ICON } from "./BottomNav";
import { Logo } from "./Logo";
import { ChangePasswordModal } from "@/components/auth/ChangePasswordModal";

export function Sidebar() {
  const viewer = useViewer();
  const { t, tt, lang, lv } = useT();
  const pathname = usePathname();
  const router = useRouter();
  const { open, setOpen } = useMobileNav();
  const [changingPassword, setChangingPassword] = useState(false);
  // the item just clicked, highlighted before its page has arrived
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => setPending(null), [pathname]);
  const here = pending ?? pathname;

  // the menu is derived from what this person may actually do, so an admin
  // changing a role changes the menu without a deploy
  const items = navFor(viewer);
  if (items.length === 0) return null;


  /**
   * Same column for both surfaces. `drawer` only adds phone affordances —
   * destination icons, larger rows and home-indicator clearance — so the
   * desktop rail renders exactly as it did before.
   */
  const body = (drawer: boolean) => (
    <div
      className={cn(
        "flex h-full w-[250px] shrink-0 flex-col bg-brand",
        drawer && "pb-[env(safe-area-inset-bottom)]",
      )}
    >
      <Link
        href={items[0]!.href}
        className="flex h-16 items-center px-6 text-2xl focus-visible:outline-white focus-visible:-outline-offset-2 [@media(min-height:900px)]:h-[72px]"
        onClick={() => setOpen(false)}
      >
        <Logo className="text-2xl" />
      </Link>

      {/* user chip */}
      <div className="flex items-center gap-2 bg-accent px-3 py-2.5 text-white">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/25">
          <User size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold leading-tight">{viewer.name}</span>
            {viewer.featuredBadge ? (
              <BadgeMedal badge={viewer.featuredBadge} size={18} className="ring-1" />
            ) : null}
          </span>
          <span className="block truncate text-[10px] leading-tight text-white/85">
            {viewer.jobRoleName ?? (lang === "th" ? (viewer.roleNameTh ?? viewer.roleName) : viewer.roleName) ?? viewer.email}
          </span>
          {viewer.level ? (
            <span className="block truncate text-[10px] leading-tight text-white/85">
              ({lv(viewer.level)})
            </span>
          ) : null}
        </span>
      </div>

      <NavList
        items={items}
        here={here}
        drawer={drawer}
        openProblems={viewer.openProblems}
        onNavigate={(href, e) => {
          setOpen(false);
          // move the highlight now; the page follows a moment later
          if (!e.metaKey && !e.ctrlKey && !e.shiftKey && href !== pathname) setPending(href);
        }}
      />

      <div className="border-t border-white/15 px-4 py-2.5">
        <p className="truncate text-[11px] text-white/70" title={viewer.email}>
          {viewer.email}
        </p>
        <div className="mt-1.5 grid gap-0.5">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setChangingPassword(true);
            }}
            className={cn(
              "flex h-8 items-center gap-2 rounded-lg px-2 text-sm font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white",
              drawer && "h-11",
            )}
          >
            <KeyRound size={15} />
            {tt("Change password", "เปลี่ยนรหัสผ่าน")}
          </button>
          <button
            type="button"
            onClick={() => void signOut({ redirectTo: "/login" })}
            className={cn(
              "flex h-8 items-center gap-2 rounded-lg px-2 text-sm font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white",
              drawer && "h-11",
            )}
          >
            <LogOut size={15} />
            {t("action.logout")}
          </button>
          <ReportProblemButton drawer={drawer} />
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="sticky top-0 hidden h-screen lg:block">{body(false)}</aside>

      {/* the trigger lives in the top bar; this is just the drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="animate-drawer-in h-full overflow-y-auto scroll-thin">
            {body(true)}
          </div>
          <button
            type="button"
            aria-label={tt("Close navigation", "ปิดเมนู")}
            className="animate-backdrop flex-1 bg-ink/40"
            onClick={() => setOpen(false)}
          >
            <X className="ml-4 mt-4 text-white" size={22} />
          </button>
        </div>
      ) : null}

      {/* phone tab bar — the primary way around the app below lg */}
      <BottomNav />

      {changingPassword ? (
        <ChangePasswordModal
          loginId={viewer.email}
          onClose={() => setChangingPassword(false)}
        />
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------- the menu */

const isActiveFor = (here: string) => (href: string) =>
  href === "/admin" ? here === "/admin" : here === href || here.startsWith(href + "/");

/**
 * The list of destinations. The highlight is a single block that slides to the
 * current item, so moving between pages reads as one motion; it moves the
 * moment an item is clicked, before the page has finished loading.
 */
function NavList({
  items,
  here,
  drawer,
  openProblems,
  onNavigate,
}: {
  items: NavItem[];
  here: string;
  drawer: boolean;
  openProblems: number;
  onNavigate: (href: string, e: MouseEvent) => void;
}) {
  const { t, tt } = useT();
  const nav = useRef<HTMLElement>(null);
  const [mark, setMark] = useState<{ top: number; height: number } | null>(null);
  const isActive = isActiveFor(here);

  const measure = useCallback(() => {
    const el = nav.current?.querySelector<HTMLElement>('[data-current="true"]');
    setMark((cur) => {
      if (!el) return null;
      const next = { top: el.offsetTop, height: el.offsetHeight };
      return cur && cur.top === next.top && cur.height === next.height ? cur : next;
    });
  }, []);
  useLayoutEffect(measure, [here, measure]);
  useEffect(() => {
    if (!nav.current) return;
    const ro = new ResizeObserver(measure);
    ro.observe(nav.current);
    return () => ro.disconnect();
  }, [measure]);

  const ready = mark !== null;

  return (
    <nav ref={nav} className="relative mt-2 flex-1 overflow-y-auto scroll-thin">
      {ready ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 z-0 bg-brand-dark transition-[top,height] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-r-full before:bg-white"
          style={{ top: mark.top, height: mark.height }}
        />
      ) : null}
      {items.map((item) => {
        const Icon = NAV_ICON[item.href];
        const inGroup = isActive(item.href);
        const current = inGroup && !item.children;
        return (
          <div key={item.href}>
            <Link
              href={item.href}
              onClick={(e) => onNavigate(item.href, e)}
              data-current={current}
              aria-current={current ? "page" : undefined}
              className={cn(
                // compact on a short laptop screen so the whole menu fits
                // without scrolling; roomy again from 900px of height
                "relative z-10 block px-4 py-2.5 text-[15px] font-bold text-white transition-colors duration-150 [@media(min-height:900px)]:py-3.5",
                "focus-visible:outline-white focus-visible:-outline-offset-2",
                drawer && "flex min-h-[52px] items-center gap-3",
                inGroup && item.children
                  ? "bg-brand-dark/60"
                  : current
                    ? !ready && "bg-brand-dark"
                    : "hover:bg-white/10",
              )}
            >
              {drawer && Icon ? <Icon size={18} className="shrink-0 text-white/85" /> : null}
              {t(item.labelKey)}
              {item.href === "/achievements" || item.href === "/admin/achievements" ? (
                <StreakNavBadge className="ml-2 align-[-3px]" />
              ) : null}
              {item.href === "/admin/problems" && openProblems > 0 ? (
                <span
                  className="ml-2 inline-grid min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold leading-5 text-white"
                  aria-label={tt(`${openProblems} unclaimed`, `ยังไม่มีผู้รับเรื่อง ${openProblems} เรื่อง`)}
                >
                  {openProblems}
                </span>
              ) : null}
            </Link>
            {item.children ? (
              <ul className={cn("pb-1", inGroup && "bg-brand-dark/60")}>
                {item.children.map((child) => {
                  const on = here === child.href;
                  return (
                    <li key={child.href}>
                      <Link
                        href={child.href}
                        onClick={(e) => onNavigate(child.href, e)}
                        data-current={on}
                        aria-current={on ? "page" : undefined}
                        className={cn(
                          "relative z-10 flex items-center gap-2 py-1.5 pl-8 pr-4 text-sm text-white/85 transition-colors duration-150 [@media(min-height:900px)]:py-2",
                          "focus-visible:outline-white focus-visible:-outline-offset-2",
                          drawer && "min-h-11 pl-11",
                          on ? cn("font-bold text-white", !ready && "bg-brand-dark") : "hover:bg-white/10 hover:text-white",
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "size-1.5 shrink-0 rounded-full transition-colors",
                            on ? "bg-white" : "bg-white/40",
                          )}
                        />
                        {t(child.labelKey)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
