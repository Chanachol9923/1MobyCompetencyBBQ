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
  PageHeading,
  Pill,
  Progress,
  Tabs,
} from "@/components/ui";
import { ChestArt } from "@/components/learning/journey/ChestArt";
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
import type { PathView } from "@/server/journeys";
import type { CatalogueCourse, CatalogueStats } from "@/server/learning";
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
      <PageHeading
        title={t("nav.lms")}
        subtitle={tt(
          "Courses, one-minute shorts, your learning path and your history — all in one place",
          "หลักสูตร คลิปสั้น เส้นทางการเรียนรู้ และประวัติการเรียนของคุณ รวมไว้ในที่เดียว",
        )}
      />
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

const DOT = {
  complete: "bg-success text-white",
  "in-progress": "bg-brand text-white ring-4 ring-brand/20",
  available: "bg-brand text-white ring-4 ring-brand/20",
  locked: "bg-[#e6e9ed] text-[#a3acb7]",
} as const;

/** One card per journey: the way in small, and the next thing to do on it. */
function JourneyList({ paths }: { paths: PathView[] }) {
  const { tt, lang } = useT();

  if (paths.length === 0) {
    return (
      <Card>
        <EmptyState
          title={tt("No training journeys yet", "ยังไม่มีเส้นทางการฝึกอบรม")}
          hint={tt(
            "A journey is several courses in order, with points to collect on the way.",
            "เส้นทางคือคอร์สหลายคอร์สเรียงต่อกัน มีคะแนนให้เก็บระหว่างทาง",
          )}
        />
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {paths.map((path) => {
        const title = pick(lang, path.titleEn, path.titleTh);
        const description = path.descriptionEn ? pick(lang, path.descriptionEn, path.descriptionTh) : null;
        const ready = path.steps.some((s) => s.chest?.state === "ready");
        const next = path.steps.find((s) => s.stops.some((n) => n.state === "current"));
        // a course from outside the journey that has to be finished first
        const blocked = next ? undefined : path.steps.find((s) => s.missing.length && s.state === "locked")?.missing[0];
        const begun = path.steps.some((s) => s.state === "in-progress" || s.state === "complete");
        return (
          <Link
            key={path.id}
            href={`/lms/path/${path.slug}`}
            className="group flex flex-col overflow-hidden rounded-card border border-line bg-white transition-shadow hover:shadow-[0_10px_28px_rgb(16_24_40/.10)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <span
              className={cn("flex min-h-[112px] flex-col justify-end bg-gradient-to-br p-5 text-white", coverClass(path.cover))}
              style={coverPicture(path.cover)}
            >
              <span className="text-lg font-bold leading-snug [text-shadow:0_1px_8px_rgb(0_0_0/.35)]">{title}</span>
              <span className="mt-0.5 text-sm text-white/90">
                {tt(`${path.steps.length} courses`, `${path.steps.length} คอร์ส`)}
                {path.project ? tt(" and a project", " และโปรเจกต์ 1 ชิ้น") : ""}
              </span>
            </span>
            <span className="flex flex-1 flex-col p-5">
              {description ? <span className="line-clamp-2 text-sm leading-relaxed text-muted">{description}</span> : null}

              {/* the way in small: courses, the chests between them, the end */}
              <span aria-hidden className="mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-3">
                {path.steps.map((s, i) => (
                  <span key={s.courseId} className="flex items-center gap-1.5">
                    {i ? <i className={cn("h-1 w-3 rounded-full", s.state === "locked" ? "bg-line" : "bg-success")} /> : null}
                    <span className={cn("grid size-7 place-items-center rounded-full text-xs font-bold", DOT[s.state])}>
                      {s.state === "complete" ? <Check size={14} strokeWidth={3.4} /> : i + 1}
                    </span>
                    {s.chest ? (
                      <ChestArt
                        open={s.chest.state === "opened"}
                        dull={s.chest.state === "locked"}
                        className={cn("w-7", s.chest.state === "ready" && "animate-chest-call")}
                      />
                    ) : null}
                  </span>
                ))}
                <i className={cn("h-1 w-3 rounded-full", path.finalState === "locked" ? "bg-line" : "bg-success")} />
                <span
                  className={cn(
                    "grid size-8 place-items-center rounded-full",
                    path.finalState === "locked" ? DOT.locked : "bg-[#ffb81f] text-white",
                  )}
                >
                  {path.project && !path.complete ? <Flag size={15} /> : <Trophy size={15} />}
                </span>
              </span>

              <span className="mt-auto flex items-end justify-between gap-4 pt-5">
                <span className="min-w-0 text-sm">
                  {path.complete ? (
                    <b className="text-[#00800f]">{tt("Finished", "เรียนจบแล้ว")}</b>
                  ) : ready ? (
                    <b className="text-[#a35b00]">{tt("A chest is waiting for you", "มีหีบรอให้เปิด")}</b>
                  ) : next || blocked ? (
                    <>
                      <span className="block text-xs text-muted">{next ? tt("Next", "ต่อไป") : tt("First finish", "ต้องเรียนก่อน")}</span>
                      <span className="line-clamp-1 font-medium text-ink">
                        {pick(lang, (next ?? blocked)!.titleEn, (next ?? blocked)!.titleTh)}
                      </span>
                    </>
                  ) : (
                    <b className="text-ink">{tt("Only the end is left", "เหลือแค่ปลายทาง")}</b>
                  )}
                  {path.ahead && !path.complete ? (
                    <span className="mt-0.5 block text-xs text-muted">
                      {tt(`${path.ahead} points to collect`, `เก็บได้อีก ${path.ahead} คะแนน`)}
                    </span>
                  ) : null}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-brand">
                  {path.complete ? tt("Look back", "ดูเส้นทาง") : begun ? tt("Continue", "ไปต่อ") : tt("Start", "เริ่มเส้นทาง")}
                  <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
