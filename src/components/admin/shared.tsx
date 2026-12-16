"use client";

import { Info, Search } from "lucide-react";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { AnimatedNumber, Card, Input, ResponsiveTable } from "@/components/ui";
import { coverPicture } from "@/components/learning/model";
import { cn } from "@/lib/utils";
import { formatDateTimeTz, isoDateTz } from "@/lib/datetime";

/**
 * The furniture the admin screens share: tables that fold on a phone, the CSV
 * helpers, the tiles and the small controls.
 *
 * There is deliberately no `AdminOnly` wrapper here any more. Access is decided
 * on the server — every page calls `requirePermission` and every action calls an
 * `assert*` of its own — so a client component that hides a screen after it has
 * already been rendered would be theatre, and a stale client-side notion of
 * "the admin role" is exactly the thing the permission model replaced.
 */

/* ------------------------------------------------------------------ csv */

function esc(value: string | number) {
  const s = String(value ?? "");
  return /["\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Hands a finished CSV string to the browser through a Blob URL. */
export function saveCsv(filename: string, csv: string) {
  // BOM keeps Excel happy with UTF-8 content.
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Builds a CSV client side from rows already on screen and downloads it.
 *
 * Fine for a table the viewer is looking at. Anything that means "the whole
 * company" is built server-side instead, behind `export_employee_list`, and
 * handed to `saveCsv` — a browser cannot be the thing that decides who may
 * export what.
 */
export function downloadCsv(
  filename: string,
  header: string[],
  rows: (string | number)[][],
) {
  const csv = [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  saveCsv(filename, csv);
}

/* -------------------------------------------------------------- layout */

/**
 * Every admin table goes through here, so this is where the phone rendering is
 * decided. From `lg` up it is the same horizontally scrolling table it always
 * was; below `lg` `ResponsiveTable` folds the very same rows into a stacked
 * card list (label/value pairs plus the row's actions) — a 12-column table is
 * not something you can drag sideways on a 375px screen.
 */
export function TableWrap({
  children,
  className,
  scroll = false,
}: {
  children: ReactNode;
  className?: string;
  /**
   * A long list scrolls inside its own box, header pinned, instead of
   * stretching the page.
   */
  scroll?: boolean;
}) {
  return (
    <ResponsiveTable
      className={cn(
        scroll &&
          "max-h-[460px] overflow-y-auto [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-20 [&_thead_th]:bg-surface",
        className,
      )}
    >
      {children}
    </ResponsiveTable>
  );
}

/**
 * A small "i" that explains a column or a number. Hover or focus it to read
 * the text; it works by keyboard and screen readers read the text as its label.
 */
export function InfoTip({ text, align = "center" }: { text: string; align?: "center" | "left" | "right" }) {
  return (
    <span className="group/tip relative ml-1 inline-flex align-middle normal-case tracking-normal">
      <span
        tabIndex={0}
        role="img"
        aria-label={text}
        className="grid size-4 cursor-help place-items-center rounded-full text-muted outline-none hover:text-brand focus-visible:text-brand focus-visible:ring-2 focus-visible:ring-brand/30"
      >
        <Info size={13} />
      </span>
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none invisible absolute top-full z-30 mt-1.5 w-64 whitespace-normal rounded-lg bg-ink px-3 py-2 text-left text-xs font-normal leading-relaxed text-white opacity-0 shadow-lg transition-opacity duration-150",
          "group-hover/tip:visible group-hover/tip:opacity-100 group-focus-within/tip:visible group-focus-within/tip:opacity-100",
          align === "center" && "left-1/2 -translate-x-1/2",
          align === "left" && "left-0",
          align === "right" && "right-0",
        )}
      >
        {text}
      </span>
    </span>
  );
}

export function Th({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <th
      className={cn(
        "whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-muted",
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  className,
  colSpan,
}: {
  children: ReactNode;
  className?: string;
  colSpan?: number;
}) {
  return (
    <td
      colSpan={colSpan}
      className={cn("px-4 py-3 align-middle text-xs text-ink", className)}
    >
      {children}
    </td>
  );
}

/* ------------------------------------------------------------- controls */

type IconActionProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "muted" | "brand" | "danger";
};

export function IconAction({ className, tone = "muted", ...props }: IconActionProps) {
  return (
    <button
      type="button"
      className={cn(
        "grid size-8 place-items-center rounded-lg border border-line bg-white transition-all duration-150",
        "active:scale-95",
        // icon-only controls get a full 44px target on phones
        "max-lg:size-11",
        tone === "muted" && "text-muted hover:bg-surface hover:text-ink",
        tone === "brand" && "text-brand hover:bg-brand-tint",
        tone === "danger" && "text-accent hover:bg-accent/10",
        className,
      )}
      {...props}
    />
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search
        size={15}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-line-2"
      />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-9"
      />
    </div>
  );
}

/** The big number tiles used across the admin sections. */
export function CountTile({
  value,
  label,
  icon,
  tone = "brand",
}: {
  value: ReactNode;
  label: string;
  icon?: ReactNode;
  tone?: "brand" | "amber" | "success" | "ink";
}) {
  return (
    <Card className="flex items-center gap-4 p-5 max-sm:p-4">
      {icon ? (
        <div
          className={cn(
            // two tiles share a phone row: the number and label need the width
            "grid size-11 shrink-0 place-items-center rounded-xl max-sm:hidden",
            tone === "brand" && "bg-brand-tint text-brand",
            tone === "amber" && "bg-amber/15 text-amber",
            tone === "success" && "bg-success/10 text-success",
            tone === "ink" && "bg-surface text-ink",
          )}
        >
          {icon}
        </div>
      ) : null}
      <div className="min-w-0">
        <p
          className={cn(
            "text-3xl font-bold leading-none",
            tone === "brand" && "text-brand",
            tone === "amber" && "text-amber",
            tone === "success" && "text-success",
            tone === "ink" && "text-ink",
          )}
        >
          {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
        </p>
        <p className="mt-1.5 text-sm leading-snug text-muted">{label}</p>
      </div>
    </Card>
  );
}

/** A cover as a style: the picture, or the gradient behind the class names. */
export function coverStyle(cover: string): CSSProperties {
  const picture = coverPicture(cover);
  if (picture) return picture;
  const hexes = cover.match(/#[0-9a-fA-F]{3,8}/g) ?? ["#006bff", "#0b1b3f"];
  const from = hexes[0]!;
  const to = hexes[hexes.length - 1]!;
  return { backgroundImage: `linear-gradient(135deg, ${from}, ${to})` };
}

export const todayIso = () => new Date().toISOString().slice(0, 10);

export function formatDate(iso: string) {
  if (!iso) return "-";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}-${m}-${y}`;
}

/** `2026-04-30T08:12:00Z` -> `30-04-2026 15:12`, in Bangkok time on server and browser alike. */
export const formatDateTime = formatDateTimeTz;

/** The Bangkok calendar day of an ISO timestamp, for date-range filtering. */
export const isoDatePart = isoDateTz;

/* ------------------------------------------------------------- switches */

/** The pill switch used by the notification rules and the RBAC matrix. */
export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** accessible name — the visible label lives next to the switch */
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150",
        // the switch stays 20px tall but the tap area grows to 44px on phones
        "max-lg:after:absolute max-lg:after:-inset-x-2 max-lg:after:-inset-y-3 max-lg:after:content-['']",
        checked ? "bg-success" : "bg-line-2",
        disabled && "cursor-not-allowed opacity-45",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 size-4 rounded-full bg-white transition-all",
          checked ? "left-[18px]" : "left-0.5",
        )}
      />
    </button>
  );
}

/** Small muted footnote used under the demo-level admin surfaces. */
export function Note({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "rounded-lg bg-surface px-3 py-2 text-[11px] leading-relaxed text-muted",
        className,
      )}
    >
      {children}
    </p>
  );
}
