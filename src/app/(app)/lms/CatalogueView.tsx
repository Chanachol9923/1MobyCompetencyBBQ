"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Clapperboard, History, Route, Search, Target } from "lucide-react";
import { HistoryView } from "./HistoryView";
import { ShortsGrid } from "./MediaViews";
import {
  Button,
  Card,
  EmptyState,
  Input,
  PageHeading,
  Pill,
  Progress,
  Tabs,
} from "@/components/ui";
import { CourseCard } from "@/components/learning/CourseCard";
import { ShortsWindow } from "@/components/learning/ShortsWindow";
import {
  CHAPTER_KINDS,
  CHAPTER_KIND_LABEL,
  COURSE_CATEGORIES,
  FALLBACK_COVER,
  categoryDictKey,
  pick,
  type ChapterKind,
  type CourseCategory,
} from "@/components/learning/model";
import type { HistoryItem } from "@/components/learning/history-types";
import type { ShortCard } from "@/components/learning/media-types";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type {
  CatalogueCourse,
  CatalogueStats,
  PathView,
} from "@/server/learning";
import { SmoothPanel } from "@/components/ui/SmoothPanel";

export type CatalogueQuery = {
  q: string;
  category: CourseCategory | "ALL";
  kind: ChapterKind | "ALL";
  view: "courses" | "shorts" | "journey" | "history";
};

/**
 * The course catalogue, the shorts, the training journeys and what this person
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
  paths,
  shorts,
  history,
  query,
}: {
  courses: CatalogueCourse[];
  stats: CatalogueStats;
  paths: PathView[];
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
            a.assigned!.dueAt.localeCompare(b.assigned!.dueAt) ||
            (a.level ?? 0) - (b.level ?? 0),
        ),
    [visibleCourses],
  );
  const rest = visibleCourses.filter((c) => !assigned.includes(c));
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

  return (
    <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
      {/* the Shorts window stands beside the heading, the figures and the tabs,
          so on a desktop it takes no extra height; on a phone it comes first */}
      <div className={cn("mb-6", shorts.length > 0 && "lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-10")}>
      <div className="lg:col-start-1">
      <PageHeading
        title={t("nav.lms")}
        subtitle={tt(
          "Courses, one-minute shorts, your learning path and your history — all in one place",
          "หลักสูตร คลิปสั้น เส้นทางการเรียนรู้ และประวัติการเรียนของคุณ รวมไว้ในที่เดียว",
        )}
      />
      </div>
      {shorts.length > 0 ? (
        <ShortsWindow shorts={shorts} className="mb-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mb-0" />
      ) : null}
      <div className="flex min-w-0 flex-col justify-end lg:col-start-1">
      {state.view !== "shorts" ? (
      <div className="mb-6 grid gap-4 max-sm:grid-cols-3 max-sm:gap-2 sm:grid-cols-3">
        <Card className="p-4 max-sm:p-3">
          <p className="text-xs text-muted">
            {tt("Courses completed", "หลักสูตรที่เรียนจบ")}
          </p>
          <p className="mt-1 text-2xl font-bold text-success">
            {stats.completed}
            <span className="text-sm font-medium text-muted">
              {" "}
              / {stats.total}
            </span>
          </p>
        </Card>
        <Card className="p-4 max-sm:p-3">
          <p className="text-xs text-muted">{t("status.inProgress")}</p>
          <p className="mt-1 text-2xl font-bold text-brand">{stats.inProgress}</p>
        </Card>
        <Card className="p-4 max-sm:p-3">
          <p className="text-xs text-muted">
            {tt("Overall progress", "ความคืบหน้ารวม")}
          </p>
          <p className="mt-1 text-2xl font-bold text-ink">{stats.overall}%</p>
          <Progress className="mt-2" value={stats.overall} tone="amber" />
        </Card>
      </div>
      ) : null}

      <Tabs
        className="gap-4 overflow-x-auto whitespace-nowrap [scrollbar-width:none] sm:gap-6"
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
            value: "journey" as const,
            label: (
              <TabLabel icon={Route}>
                {/* the full name does not fit four tabs on a phone */}
                <span className="sm:hidden">{tt("Journeys", "เส้นทาง")}</span>
                <span className="max-sm:hidden">
                  {tt("Training journey", "เส้นทางการฝึกอบรม")}
                </span>
              </TabLabel>
            ),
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
      </div>
      </div>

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

            {assigned.length ? (
              <section className="mb-8">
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
                  <h2 className="mb-4 text-lg font-bold text-ink">{tt("All courses", "หลักสูตรทั้งหมด")}</h2>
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
        ) : (
          <JourneyList paths={paths} />
        )}
      </SmoothPanel>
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

/* --------------------------------------------------------------- journeys */

function JourneyList({ paths }: { paths: PathView[] }) {
  const { tt, lang } = useT();

  if (paths.length === 0) {
    return (
      <Card>
        <EmptyState
          title={tt("No learning paths yet", "ยังไม่มีเส้นทางการเรียนรู้")}
          hint={tt(
            "A learning path bundles several courses and a final project.",
            "เส้นทางการเรียนรู้คือชุดหลักสูตรหลายวิชาพร้อมโปรเจกต์ปิดท้าย",
          )}
        />
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {paths.map((path) => {
        const title = pick(lang, path.titleEn, path.titleTh);
        const description = path.descriptionEn
          ? pick(lang, path.descriptionEn, path.descriptionTh)
          : null;

        return (
          <Card key={path.id} className="flex flex-col overflow-hidden">
            <div
              className={cn(
                "h-2 w-full bg-gradient-to-r",
                path.cover ?? FALLBACK_COVER,
              )}
            />
            <div className="flex min-w-0 flex-1 flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand">
                    <Route size={13} />{" "}
                    {tt("Learning path", "เส้นทางการเรียนรู้")}
                  </span>
                  <h3 className="mt-1 text-lg font-bold leading-snug text-ink">
                    {title}
                  </h3>
                </div>
                {path.targetLevel ? (
                  <Pill tone={path.complete ? "success" : "brand"}>
                    {path.targetLevel}
                  </Pill>
                ) : null}
              </div>

              {description ? (
                <p className="mt-2 text-xs text-muted">{description}</p>
              ) : null}

              <p className="mt-3 text-xs font-medium text-ink">
                {tt(
                  `${path.steps.length} courses + 1 final project`,
                  `${path.steps.length} หลักสูตร + 1 โปรเจกต์`,
                )}
              </p>

              <ul className="mt-2 space-y-1">
                {path.steps.map((s) => (
                  <li
                    key={s.courseId}
                    className="flex items-center gap-2 text-xs"
                  >
                    <span
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        s.state === "complete" && "bg-success",
                        s.state === "in-progress" && "bg-amber",
                        s.state === "available" && "bg-brand",
                        s.state === "locked" && "bg-line-2",
                      )}
                    />
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate",
                        s.state === "locked" ? "text-line-2" : "text-muted",
                      )}
                    >
                      {pick(lang, s.titleEn, s.titleTh)}
                    </span>
                    <span className="shrink-0 text-[11px] text-line-2">
                      {s.progress}%
                    </span>
                  </li>
                ))}
                <li className="flex items-center gap-2 text-xs">
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      path.projectState === "complete" && "bg-success",
                      path.projectState === "available" && "bg-brand",
                      path.projectState === "locked" && "bg-line-2",
                    )}
                  />
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      path.projectState === "locked"
                        ? "text-line-2"
                        : "text-muted",
                    )}
                  >
                    {path.projectTitleEn
                      ? pick(lang, path.projectTitleEn, path.projectTitleTh)
                      : tt("Final project", "โปรเจกต์สุดท้าย")}
                  </span>
                </li>
              </ul>

              <div className="mt-4">
                <div className="mb-1 flex justify-between text-[11px] text-muted">
                  <span>
                    {path.done} / {path.total} {tt("steps", "ขั้นตอน")}
                  </span>
                  <span className="font-medium text-ink">{path.percent}%</span>
                </div>
                <Progress
                  value={path.percent}
                  tone={path.complete ? "success" : "brand"}
                />
              </div>

              <div className="mt-4 flex-1" />
              <Link href={`/lms/path/${path.slug}`} className="block">
                <Button
                  className="w-full"
                  variant={path.complete ? "outline" : "primary"}
                >
                  {path.complete
                    ? tt("Review journey", "ทบทวนเส้นทาง")
                    : tt("Open journey", "เปิดเส้นทางการเรียนรู้")}
                  <ArrowRight size={16} />
                </Button>
              </Link>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
