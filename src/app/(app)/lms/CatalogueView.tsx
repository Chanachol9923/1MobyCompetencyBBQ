"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check, Clapperboard, Flag, History, Route, Search, Target, Trophy } from "lucide-react";
import { HistoryView } from "./HistoryView";
import { ShortsButton, ShortsGrid } from "./MediaViews";
import {
  Card,
  EmptyState,
  Input,
  Pill,
  Tabs,
} from "@/components/ui";
import { TRAILS } from "@/components/learning/trail";
import { LearningBanner } from "@/components/learning/LearningBanner";
import { CourseCard } from "@/components/learning/CourseCard";
import {
  CHAPTER_KINDS,
  CHAPTER_KIND_LABEL,
  COURSE_CATEGORIES,
  categoryDictKey,
  coverClass,
  coverPicture,
  pick,
  type ChapterKind,
  type CourseCategory,
} from "@/components/learning/model";
import type { HistoryItem } from "@/components/learning/history-types";
import type { ShortCard } from "@/components/learning/media-types";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CatalogueCourse, CatalogueStats } from "@/server/learning";
import { SmoothPanel } from "@/components/ui/SmoothPanel";

export type CatalogueQuery = {
  q: string;
  category: CourseCategory | "ALL";
  kind: ChapterKind | "ALL";
  view: "courses" | "shorts" | "history";
};

/**
 * The course catalogue, the shorts and what this person
 * has studied so far.
 *
 * The search box, the category tabs and the content-type chips are not a
 * browser-side filter over a list that was sent anyway — they are the URL, and
 * the URL is the `where` clause. Changing one re-runs the query on the server,
 * which is what keeps a catalogue of any size to three queries.
 */
export function CatalogueView({
  courses,
  stats,
  shorts,
  history,
  query,
}: {
  courses: CatalogueCourse[];
  stats: CatalogueStats;
  shorts: ShortCard[];
  history: HistoryItem[];
  query: CatalogueQuery;
}) {
  const { t, tt, lang } = useT();
  // everything is on the page already: tabs, search and filters are instant,
  // and the URL follows along so a link or a refresh lands in the same place
  const [state, setState] = useState<CatalogueQuery>(query);
  const draftQuery = state.q;

  const go = (next: Partial<CatalogueQuery>) => {
    const merged = { ...state, ...next };
    setState(merged);
    // the address follows outside of React's render, in the event itself
    const params = new URLSearchParams();
    if (merged.q.trim()) params.set("q", merged.q.trim());
    if (merged.category !== "ALL") params.set("category", merged.category);
    if (merged.kind !== "ALL") params.set("kind", merged.kind);
    if (merged.view !== "courses") params.set("view", merged.view);
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `/lms?${qs}` : "/lms");
  };

  // the browser's back/forward lands on another state of this same page
  useEffect(() => setState(query), [query]);

  const visibleCourses = useMemo(() => {
    const needle = state.q.trim().toLowerCase();
    return courses.filter((c) => {
      if (state.category !== "ALL" && c.category !== state.category) return false;
      if (state.kind !== "ALL" && !c.kinds.includes(state.kind)) return false;
      if (!needle) return true;
      return [c.titleEn, c.titleTh, c.descriptionEn, c.descriptionTh].some((v) =>
        v?.toLowerCase().includes(needle),
      );
    });
  }, [courses, state.q, state.category, state.kind]);

  // what the assessment asked for comes first, soonest due first, then in the
  // order of the gap it closes
  const assigned = useMemo(
    () =>
      visibleCourses
        .filter((c) => c.assigned && !c.complete)
        .sort(
          (a, b) =>
            Number(Boolean(a.lock?.locked)) - Number(Boolean(b.lock?.locked)) ||
            a.assigned!.dueAt.localeCompare(b.assigned!.dueAt) ||
            (a.level ?? 0) - (b.level ?? 0),
        ),
    [visibleCourses],
  );
  // a course that can be studied now comes before one still locked (owner, 2026-12-18);
  // otherwise the order from the server stands
  const rest = visibleCourses
    .filter((c) => !assigned.includes(c))
    .sort((a, b) => Number(Boolean(a.lock?.locked)) - Number(Boolean(b.lock?.locked)));
  const overdueCount = assigned.filter((c) => c.assigned!.overdue).length;

  const categoryOptions = [
    { value: "ALL" as const, label: t("label.all") },
    ...COURSE_CATEGORIES.map((c) => ({
      value: c,
      label: t(categoryDictKey(c)),
    })),
  ];

  const kindOptions = [
    { value: "ALL" as const, label: tt("All types", "ทุกประเภท") },
    ...CHAPTER_KINDS.map((k) => ({
      value: k,
      label: CHAPTER_KIND_LABEL[k][lang],
    })),
  ];

  // what Moby suggests: over the whole catalogue, whatever is filtered below
  const due = courses
    .filter((c) => c.assigned && !c.complete && !c.lock?.locked)
    .sort((a, b) => a.assigned!.dueAt.localeCompare(b.assigned!.dueAt) || (a.level ?? 0) - (b.level ?? 0));
  const first = due[0] ?? courses.find((c) => c.progress > 0 && !c.complete);

  return (
    <div
      className="page-wash -mb-16 min-h-full pb-16 transition-colors duration-700"
      style={{ background: state.category === "ALL" || state.view !== "courses" ? "#eef6ff" : TRAILS[state.category].wash }}
    >
    <div className="mx-auto max-w-[1200px] p-4 sm:p-6 lg:p-10">
      <LearningBanner stats={stats} category={state.view === "courses" ? state.category : "ALL"} first={first} late={due.filter((c) => c.assigned!.overdue).length} />

      <Tabs
        className="mb-6 gap-4 overflow-x-auto whitespace-nowrap [scrollbar-width:none] sm:gap-6"
        variant="underline"
        value={state.view}
        onChange={(view) => {
          go({ view });
        }}
        options={[
          {
            value: "courses" as const,
            label: (
              <TabLabel icon={BookOpen}>{tt("Courses", "หลักสูตร")}</TabLabel>
            ),
          },
          {
            value: "shorts" as const,
            label: <TabLabel icon={Clapperboard}>Shorts</TabLabel>,
          },
          {
            value: "history" as const,
            label: (
              <TabLabel icon={History}>
                <span className="sm:hidden">{tt("History", "ประวัติ")}</span>
                <span className="max-sm:hidden">{tt("Learning history", "ประวัติการเรียน")}</span>
              </TabLabel>
            ),
          },
        ]}
      />

      <SmoothPanel swapKey={state.view}>
        {state.view === "shorts" ? (
          <ShortsGrid shorts={shorts} />
        ) : state.view === "history" ? (
          <HistoryView items={history} />
        ) : state.view === "courses" ? (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-3">
              <div className="relative min-w-[220px] flex-1">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                />
                <Input
                  value={draftQuery}
                  onChange={(e) => go({ q: e.target.value })}
                  placeholder={tt("Search courses", "ค้นหาหลักสูตร")}
                  className="pl-9"
                  aria-label={tt("Search courses", "ค้นหาหลักสูตร")}
                />
              </div>
              <Tabs
                value={state.category}
                onChange={(category) => {
                  go({ category });
                }}
                options={categoryOptions}
              />
            </div>

            <div className="mb-6 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted">
                {tt("Content type", "ประเภทเนื้อหา")}
              </span>
              {kindOptions.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => {
                    go({ kind: o.value });
                  }}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors max-lg:min-h-11",
                    state.kind === o.value
                      ? "border-brand bg-brand text-white"
                      : "border-line bg-white text-muted hover:border-line-2 hover:text-ink",
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>

            {shorts.length ? <ShortsButton shorts={shorts} /> : null}

            {assigned.length ? (
              <section id="assigned" className="mb-8 scroll-mt-20">
                <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                  <Target size={18} className="text-accent" />
                  {tt("Assigned to you", "คอร์สที่ได้รับมอบหมาย")}
                  <Pill tone="danger">{assigned.length}</Pill>
                  {overdueCount ? (
                    <Pill tone="danger">
                      {tt(`${overdueCount} overdue`, `เลยกำหนด ${overdueCount}`)}
                    </Pill>
                  ) : null}
                </h2>
                <p className="mb-4 mt-1 text-xs text-muted">
                  {tt(
                    "From your latest assessment: where your supervisor's score is below what your position expects, the courses at the levels in between. Each is due 30 days after it was assigned.",
                    "จากผลประเมินล่าสุด: สมรรถนะที่หัวหน้าให้คะแนนต่ำกว่าระดับที่ตำแหน่งของคุณคาดหวัง ระบบมอบหมายคอร์สในระดับที่อยู่ระหว่างนั้นให้ แต่ละคอร์สครบกำหนด 30 วันหลังได้รับมอบหมาย",
                  )}
                </p>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {assigned.map((c) => (
                    <CourseCard key={c.id} course={c} />
                  ))}
                </div>
              </section>
            ) : null}

            {rest.length ? (
              <>
                {assigned.length ? (
                  <>
                    <h2 className="text-lg font-bold text-ink">{tt("All courses", "หลักสูตรทั้งหมด")}</h2>
                    <p className="mb-4 mt-1 text-xs text-muted">
                      {tt(
                        "Courses you have started and those for your position come first.",
                        "เรียงคอร์สที่กำลังเรียนและคอร์สที่ตรงกับตำแหน่งของคุณขึ้นก่อน",
                      )}
                    </p>
                  </>
                ) : null}
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {rest.map((c) => (
                    <CourseCard key={c.id} course={c} />
                  ))}
                </div>
              </>
            ) : assigned.length ? null : (
              <Card>
                <EmptyState
                  title={tt(
                    "No courses match your filters",
                    "ไม่พบหลักสูตรที่ตรงกับตัวกรอง",
                  )}
                  hint={tt(
                    "Try a different search term, category or content type.",
                    "ลองเปลี่ยนคำค้นหา หมวดหมู่ หรือประเภทเนื้อหา",
                  )}
                />
              </Card>
            )}
          </>
        ) : null}
      </SmoothPanel>
    </div>
    </div>
  );
}

function TabLabel({
  icon: Icon,
  children,
}: {
  icon: typeof BookOpen;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon size={15} className="shrink-0 max-sm:hidden" />
      {children}
    </span>
  );
}
