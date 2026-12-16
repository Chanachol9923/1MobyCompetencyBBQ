"use client";

import Link from "next/link";
import { BookOpen, Route } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** The two things learning is made of, like videos and playlists in YouTube Studio. */
export function LearningTabs({ on }: { on: "courses" | "journeys" }) {
  const { tt } = useT();
  const tabs = [
    { key: "courses", href: "/admin/lms", icon: BookOpen, label: tt("Courses", "คอร์ส") },
    { key: "journeys", href: "/admin/lms/journeys", icon: Route, label: tt("Training journeys", "เส้นทางการฝึกอบรม") },
  ] as const;
  return (
    <nav aria-label={tt("Manage learning", "จัดการการเรียนรู้")} className="mb-5 flex w-fit max-w-full gap-1 rounded-xl bg-surface p-1">
      {tabs.map(({ key, href, icon: Icon, label }) => (
        <Link
          key={key}
          href={href}
          aria-current={on === key ? "page" : undefined}
          className={cn(
            "inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm transition-colors max-lg:min-h-11",
            on === key ? "bg-white font-bold text-brand shadow-sm" : "font-medium text-muted hover:text-ink",
          )}
        >
          <Icon size={16} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
