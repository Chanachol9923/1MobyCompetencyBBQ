"use client";

import { Fragment, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import {
  Archive,
  CircleDashed,
  ClipboardCheck,
  Users,
  X,
  Clapperboard,
  Eye,
  EyeOff,
  FileText,
  LayoutGrid,
  Layers,
  ListVideo,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { Button, Card, IconSwap, Modal, PageHeading, Pill, Select, Tabs } from "@/components/ui";
import { IconAction, SearchInput, TableWrap, Td, Th, coverStyle } from "@/components/admin/shared";
import { CourseCascade } from "@/components/admin/CourseCascade";
import { ResultBanner } from "@/components/admin/rbac-shared";
import type { ActionResult, AdminCourseRow, LmsAdminData } from "@/components/admin/content-types";
import type { MediaAdminData } from "@/components/learning/media-types";
import { CreateCourse } from "@/components/admin/studio/CreateCourse";
import { CATEGORIES, CATEGORY_KEY, editHref, type CourseSection } from "@/components/admin/studio/sections";
import { deleteCourse, setCourseStatus } from "@/server/admin-content";
import { moveToCourse } from "@/server/learning-media";
import { undoable, useUndo } from "@/lib/undo";
import { pathNumbers } from "@/lib/course-path";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type StatusTab = "all" | AdminCourseRow["status"];
/** the level a course brings a learner up to, or every course */
type Sort = "path" | "name" | "learners" | "chapters";
type Need = "all" | "noTest" | "noChapters" | "noCompetency" | "learners";
const NEEDS: Record<Need, (c: AdminCourseRow) => boolean> = {
  all: () => true,
  noTest: (c) => !c.questionCount && c.status !== "ARCHIVED",
  noChapters: (c) => !c.chapters.length && c.status !== "ARCHIVED",
  noCompetency: (c) => !c.competencyId && c.status !== "ARCHIVED",
  learners: (c) => c.enrolledCount > 0,
};
const NEED_CHIPS = [
  { value: "noTest", icon: ClipboardCheck, en: "No test yet", th: "ยังไม่มีข้อสอบ" },
  { value: "noChapters", icon: ListVideo, en: "No chapters yet", th: "ยังไม่มีบทเรียน" },
  { value: "noCompetency", icon: CircleDashed, en: "No competency yet", th: "ยังไม่ระบุสมรรถนะ" },
  { value: "learners", icon: Users, en: "Has learners", th: "มีผู้เรียน" },
] as const;

type Level = "all" | 1 | 2 | 3 | 4;

/**
 * Every course, the way YouTube Studio lists a channel's videos: the cover and
 * name open the editor, and each number opens the part of it that it counts.
 * Shorts have no list of their own; they live in their course.
 */
export function CourseList({ data, media }: { data: LmsAdminData; media: MediaAdminData }) {
  const { t, tt, lang } = useT();
  const { courses, competencies } = data;
  // the courses are kept apart by the level they bring a learner up to (owner, 2026-12-18):
  // a tab per level, and a course is created in the level whose tab is open
  const levels = useMemo(() => {
    return ["all", 1, 2, 3, 4] as Level[];
  }, [courses]);
  const [level, setLevelState] = useState<Level>("all");
  // a refresh or Back lands on the level that was open (read after hydration)
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("level");
    // otherwise every course (owner, 2026-12-18)
    if (["1", "2", "3", "4"].includes(asked ?? "")) setLevelState(Number(asked) as Level);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setLevel = (l: Level) => {
    setLevelState(l);
    const url = new URL(window.location.href);
    url.searchParams.set("level", String(l));
    window.history.replaceState(window.history.state, "", url);
  };
  const ofLevel = (c: AdminCourseRow, l: Level) => l === "all" || c.level === l;
  // every course's place on its learning path: 3.1, 3.2, ...
  const numbers = useMemo(() => pathNumbers(courses.filter((c) => c.status !== "ARCHIVED")), [courses]);
  const inLevel = courses.filter((c) => ofLevel(c, level));
  const counts = {
    total: inLevel.length,
    published: inLevel.filter((c) => c.status === "PUBLISHED").length,
    draft: inLevel.filter((c) => c.status === "DRAFT").length,
    archived: inLevel.filter((c) => c.status === "ARCHIVED").length,
  };
  const [tab, setTab] = useState<StatusTab>("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [competency, setCompetency] = useState("all");
  /** one quick filter for what still needs work, or who is learning (owner, 2026-12-18) */
  const [need, setNeed] = useState<Need>("all");
  const [sort, setSort] = useState<Sort>("path");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<AdminCourseRow | null>(null);
  const [busy, startTransition] = useTransition();

  const pick = (en: string, th: string | null) => (lang === "th" ? (th ?? en) : en);
  const { hold, held } = useUndo();
  const setStatus = (c: AdminCourseRow, status: AdminCourseRow["status"]) =>
    startTransition(async () =>
      setResult(
        await undoable(
          () => setCourseStatus({ courseId: c.id, status }),
          () => setCourseStatus({ courseId: c.id, status: c.status }),
        )(),
      ),
    );

  const filesOf = useMemo(() => {
    const map = new Map<string, { shorts: number }>();
    const at = (id: string) => {
      const found = map.get(id) ?? { shorts: 0 };
      map.set(id, found);
      return found;
    };
    for (const s of media.shorts) if (s.courseId) at(s.courseId).shorts++;
    return map;
  }, [media]);

  const needCount = (n: Need) => inLevel.filter((c) => NEEDS[n](c)).length;
  const filtered = query.trim() !== "" || category !== "all" || competency !== "all" || need !== "all" || sort !== "path" || tab !== "all";
  const clearFilters = () => {
    setQuery("");
    setCategory("all");
    setCompetency("all");
    setNeed("all");
    setSort("path");
    setTab("all");
  };
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const found = courses.filter(
      (c) =>
        ofLevel(c, level) &&
        (tab === "all" || c.status === tab) &&
        NEEDS[need](c) &&
        (category === "all" || c.category === category) &&
        (competency === "all" || c.competencyId === competency) &&
        (!q || `${c.titleEn} ${c.titleTh ?? ""} ${c.slug}`.toLowerCase().includes(q)),
    );
    if (sort === "name") return [...found].sort((a, b) => pick(a.titleEn, a.titleTh).localeCompare(pick(b.titleEn, b.titleTh)));
    if (sort === "learners") return [...found].sort((a, b) => b.enrolledCount - a.enrolledCount);
    if (sort === "chapters") return [...found].sort((a, b) => b.chapters.length - a.chapters.length);
    // in a level, each competency's path together and in its order
    if (level === "all") return found;
    const place = (c: AdminCourseRow) => Number(numbers.get(c.id)?.split(".")[1] ?? 999);
    return [...found].sort(
      (a, b) =>
        Number(!a.competencyName) - Number(!b.competencyName) ||
        (a.competencyName ?? "").localeCompare(b.competencyName ?? "") ||
        place(a) - place(b),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courses, query, category, competency, need, sort, tab, level, numbers, lang]);

  const kept = (c: AdminCourseRow) =>
    c.enrolledCount > 0 || c.certificateCount > 0 || filesOf.has(c.id);

  return (
    <div className="mx-auto max-w-[1280px] p-6 lg:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4 max-sm:mb-5 max-sm:gap-0">
        <PageHeading
          title={tt("Manage learning", "จัดการการเรียนรู้")}
          subtitle={tt(
            "Open a course to edit its chapters, test questions and Shorts in one place.",
            "เปิดคอร์สเพื่อแก้ไขบทเรียน ข้อสอบ และ Shorts ได้ในหน้าเดียว",
          )}
        />
        <Button onClick={() => setCreating(true)}>
          <Plus size={17} />
          {level === "all" ? tt("Create course", "สร้างคอร์ส") : tt(`Create a level ${level} course`, `สร้างคอร์สระดับ ${level}`)}
        </Button>
      </div>

      {/* one tab per level; everything below is about the level that is open */}
      <nav aria-label={tt("Course level", "ระดับคอร์ส")} className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {levels.map((l) => (
          <FilterBox
            key={l}
            on={level === l}
            onClick={() => {
              setLevel(l);
              setTab("all");
              setCompetency("all");
            }}
            mark={l === "all" ? <LayoutGrid size={16} /> : l}
            label={l === "all" ? tt("All courses", "คอร์สทั้งหมด") : tt(`Level ${l}`, `ระดับ ${l}`)}
            count={courses.filter((c) => ofLevel(c, l)).length}
          />
        ))}
      </nav>

      {/* every other filter in one panel, a labelled row each, so the level stays the main choice (owner, 2026-12-18) */}
      <section aria-label={tt("Filter courses", "ตัวกรองคอร์ส")} className="mb-5 rounded-2xl border border-line bg-surface/60 px-4 py-1">
        <FilterRow boxes label={t("label.category")}>
        {(["all", ...CATEGORIES] as const).map((g) => (
            <FilterBox
              key={g}
              small
              on={category === g}
              onClick={() => {
                setCategory(g);
                setCompetency("all");
              }}
              mark={g === "all" ? <Layers size={15} /> : t(CATEGORY_KEY[g]).charAt(0)}
              label={g === "all" ? tt("Every category", "ทุกหมวดหมู่") : t(CATEGORY_KEY[g])}
              count={inLevel.filter((c) => g === "all" || c.category === g).length}
            />
          ))}
        </FilterRow>
        <FilterRow boxes label={tt("Show only", "แสดงเฉพาะ")}>
        {NEED_CHIPS.map(({ value, icon: Icon, en, th }) => (
            <FilterBox
              key={value}
              small
              on={need === value}
              onClick={() => setNeed(need === value ? "all" : value)}
              mark={<Icon size={15} />}
              label={tt(en, th)}
              count={needCount(value)}
            />
          ))}
        </FilterRow>
        <FilterRow label={tt("Find", "ค้นหา")}>
        <SearchInput
            value={query}
            onChange={setQuery}
            placeholder={tt("Search courses", "ค้นหาคอร์ส")}
            className="col-span-2 w-full sm:w-64"
          />
          <Select
            value={competency}
            disabled={category === "all"}
            onChange={(e) => setCompetency(e.target.value)}
            className="col-span-2 w-full sm:w-60"
            aria-label={t("label.competency")}
          >
            <option value="all">
              {category === "all" ? tt("Pick a category first", "เลือกหมวดหมู่ก่อน") : tt("Every competency", "ทุกสมรรถนะ")}
            </option>
            {competencies.filter((c) => c.group === category).map((c) => (
              <option key={c.id} value={c.id}>
                {pick(c.nameEn, c.nameTh)}
              </option>
            ))}
          </Select>
        <Select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="col-span-2 w-full sm:w-52"
            aria-label={tt("Sort by", "เรียงตาม")}
          >
            <option value="path">{tt("Sort: path order", "เรียง: ตามลำดับเส้นทาง")}</option>
            <option value="name">{tt("Sort: name A–Z", "เรียง: ชื่อ ก–ฮ")}</option>
            <option value="learners">{tt("Sort: most learners", "เรียง: ผู้เรียนมากสุด")}</option>
            <option value="chapters">{tt("Sort: most chapters", "เรียง: บทมากสุด")}</option>
          </Select>
          {filtered ? (
            <button type="button" onClick={clearFilters} className="inline-flex h-10 items-center gap-1 rounded-lg px-2 text-sm font-medium text-brand hover:underline max-lg:h-11 sm:ml-auto">
              <X size={14} />
              {tt("Clear filters", "ล้างตัวกรอง")}
            </button>
          ) : null}
        </FilterRow>
      </section>

      <ResultBanner result={result} onDismiss={() => setResult(null)} />
      <Homeless media={media} onResult={setResult} />

      <Tabs
        className="gap-4 overflow-x-auto whitespace-nowrap [scrollbar-width:none] sm:gap-6"
        variant="underline"
        value={tab}
        onChange={setTab}
        options={[
          { value: "all" as const, label: tt(`All ${counts.total}`, `ทั้งหมด ${counts.total}`) },
          { value: "PUBLISHED" as const, label: tt(`Published ${counts.published}`, `เผยแพร่ ${counts.published}`) },
          { value: "DRAFT" as const, label: tt(`Drafts ${counts.draft}`, `ฉบับร่าง ${counts.draft}`) },
          { value: "ARCHIVED" as const, label: tt(`Archived ${counts.archived}`, `คลัง ${counts.archived}`) },
        ]}
      />

      <Card className="mt-4 overflow-hidden">
        <TableWrap>
          <table className="w-full min-w-[900px] border-collapse xl:min-w-0">
            <thead>
              <tr className="border-b border-line/70 bg-surface/60">
                <Th>{t("label.course")}</Th>
                <Th>{tt("Who can see it", "การมองเห็น")}</Th>
                <Th>{tt("What is in it", "เนื้อหาในคอร์ส")}</Th>
                <Th>{tt("Learners", "ผู้เรียน")}</Th>
                <Th className="text-right">{t("label.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {visible.filter((c) => !held.has(c.id)).map((c, i, shown) => {
                const files = filesOf.get(c.id) ?? { shorts: 0 };
                const name = pick(c.titleEn, c.titleTh);
                const live = c.status === "PUBLISHED";
                // in a level, a header over each competency's learning path
                const head = level !== "all" && sort === "path" && (i === 0 || shown[i - 1]!.competencyId !== c.competencyId);
                return (
                  <Fragment key={c.id}>
                  {head ? (
                    <tr className="border-b border-line/60 bg-surface/70">
                      <td colSpan={5} className="px-4 py-2 text-xs font-bold text-ink">
                        {c.competencyName
                          ? tt(`${pick(c.competencyName, c.competencyNameTh)} · learning path`, `${pick(c.competencyName, c.competencyNameTh)} · เส้นทางการเรียน`)
                          : tt("No competency yet", "ยังไม่ระบุสมรรถนะ")}
                      </td>
                    </tr>
                  ) : null}
                  <tr className="group border-b border-line/60 transition-colors last:border-0 hover:bg-surface/50">
                    <Td className="xl:max-w-[440px]">
                      <Link
                        href={editHref(c.id)}
                        className="flex items-center gap-4 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                      >
                        <span
                          className="relative grid aspect-video w-28 shrink-0 place-items-center overflow-hidden rounded-lg text-white"
                          style={coverStyle(c.cover ?? "")}
                        >
                          <Pencil
                            size={18}
                            className="opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
                          />
                          <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 py-1 text-[11px] font-medium leading-none">
                            {tt(`${c.hours} h`, `${c.hours} ชม.`)}
                          </span>
                        </span>
                        <span className="min-w-0">
                          <span className="line-clamp-2 text-sm font-bold leading-snug text-ink transition-colors group-hover:text-brand">
                            {numbers.get(c.id) ? (
                              <span className="mr-1.5 inline-block rounded-md bg-ink px-1.5 py-px align-[1px] text-xs font-extrabold tabular-nums text-white">
                                {numbers.get(c.id)}
                              </span>
                            ) : null}
                            {name}
                          </span>
                          <span className="mt-1 line-clamp-1 text-xs text-muted">
                            {[
                              level === "all" && !c.level ? tt("No level yet", "ยังไม่ระบุระดับ") : null,
                              c.competencyName ? pick(c.competencyName, c.competencyNameTh) : null,
                            ]
                              .filter(Boolean)
                              .join(" · ") || tt("No competency yet", "ยังไม่ระบุสมรรถนะ")}
                          </span>
                        </span>
                      </Link>
                    </Td>
                    <Td>
                      <Pill tone={live ? "success" : c.status === "DRAFT" ? "warn" : "neutral"} className="whitespace-nowrap">
                        {live ? t("status.published") : c.status === "DRAFT" ? t("status.draft") : tt("Archived", "เก็บเข้าคลัง")}
                      </Pill>
                    </Td>
                    <Td>
                      <div className="-ml-2 flex">
                        <Part id={c.id} section="chapters" icon={ListVideo} n={c.chapters.length} needed
                          label={tt(`${c.chapters.length} chapters`, `บทเรียน ${c.chapters.length} บท`)} course={name} />
                        <Part id={c.id} section="test" icon={ClipboardCheck} n={c.questionCount} needed
                          label={tt(`${c.questionCount} test questions`, `ข้อสอบ ${c.questionCount} ข้อ`)} course={name} />
                        <Part id={c.id} section="shorts" icon={Clapperboard} n={files.shorts}
                          label={tt(`${files.shorts} Shorts`, `Shorts ${files.shorts} คลิป`)} course={name} />
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums text-muted">
                      {tt(`${c.enrolledCount} enrolled`, `${c.enrolledCount} คน`)}
                      {c.completedCount ? (
                        <span className="block text-xs">{tt(`${c.completedCount} finished`, `เรียนจบ ${c.completedCount} คน`)}</span>
                      ) : null}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-2">
                        <IconAction
                          disabled={busy}
                          aria-label={live ? tt(`Unpublish ${name}`, `ยกเลิกการเผยแพร่ ${name}`) : tt(`Publish ${name}`, `เผยแพร่ ${name}`)}
                          title={live ? tt("Unpublish", "ยกเลิกการเผยแพร่") : tt("Publish", "เผยแพร่")}
                          onClick={() => setStatus(c, live ? "DRAFT" : "PUBLISHED")}
                        >
                          <IconSwap on={live} whenOn={<EyeOff size={14} />} whenOff={<Eye size={14} />} />
                        </IconAction>
                        <IconAction
                          disabled={busy || c.status === "ARCHIVED"}
                          aria-label={tt(`Archive ${name}`, `เก็บ ${name} เข้าคลัง`)}
                          title={tt("Archive", "เก็บเข้าคลัง")}
                          onClick={() => setStatus(c, "ARCHIVED")}
                        >
                          <Archive size={14} />
                        </IconAction>
                        <IconAction
                          tone="danger"
                          aria-label={`${t("action.delete")} ${name}`}
                          title={t("action.delete")}
                          onClick={() => setConfirm(c)}
                        >
                          <Trash2 size={14} />
                        </IconAction>
                      </div>
                    </Td>
                  </tr>
                  </Fragment>
                );
              })}
              {visible.length === 0 ? (
                <tr>
                  <Td colSpan={5} className="py-12 text-center text-muted">
                    {inLevel.length
                      ? t("admin.noMatch")
                      : level === "all"
                        ? tt("No courses here.", "ไม่มีคอร์สในส่วนนี้")
                        : tt(`No level ${level} courses yet. Create the first one above.`, `ยังไม่มีคอร์สระดับ ${level} กดสร้างคอร์สด้านบนเพื่อเริ่ม`)}
                  </Td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      <CreateCourse open={creating} onClose={() => setCreating(false)} coverIndex={courses.length} level={typeof level === "number" ? level : null} />

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={
          confirm && kept(confirm)
            ? tt("This course cannot be deleted", "ลบคอร์สนี้ไม่ได้")
            : tt("Delete this course?", "ลบคอร์สนี้ใช่ไหม")
        }
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              {t("action.cancel")}
            </Button>
            {confirm && kept(confirm) ? (
              <Button
                disabled={busy || confirm.status === "ARCHIVED"}
                onClick={() => {
                  const target = confirm;
                  setConfirm(null);
                  setStatus(target, "ARCHIVED");
                }}
              >
                {confirm.status === "ARCHIVED" ? tt("Already archived", "อยู่ในคลังแล้ว") : tt("Archive instead", "เก็บเข้าคลังแทน")}
              </Button>
            ) : (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => {
                  const target = confirm;
                  setConfirm(null);
                  if (target)
                    hold({
                      id: target.id,
                      saying: {
                        en: `"${target.titleEn}" deleted.`,
                        th: `ลบ "${target.titleTh ?? target.titleEn}" แล้ว`,
                      },
                      commit: () => deleteCourse({ courseId: target.id }),
                    });
                }}
              >
                {t("action.delete")}
              </Button>
            )}
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          <span className="font-medium text-ink">{confirm ? pick(confirm.titleEn, confirm.titleTh) : ""}</span>{" "}
          {confirm && kept(confirm)
            ? tt(
                "has learners, certificates, a learning path, Shorts or documents. Archiving hides it from new learners and keeps all of that.",
                "มีผู้เรียน ใบประกาศ เส้นทางการเรียน Shorts หรือเอกสารอยู่ การเก็บเข้าคลังจะซ่อนจากผู้เรียนใหม่ โดยข้อมูลเหล่านี้ยังอยู่ครบ",
              )
            : tt(
                `is deleted for good, with its ${confirm?.chapters.length ?? 0} chapters and ${confirm?.questionCount ?? 0} test questions.`,
                `จะถูกลบถาวร พร้อมบทเรียน ${confirm?.chapters.length ?? 0} บท และข้อสอบ ${confirm?.questionCount ?? 0} ข้อ`,
              )}
        </p>
      </Modal>
    </div>
  );
}

/** One number in the "what is in it" column, and the way to that part. */
function Part({
  id,
  section,
  icon: Icon,
  n,
  label,
  course,
  needed,
}: {
  id: string;
  section: CourseSection;
  icon: LucideIcon;
  n: number;
  label: string;
  course: string;
  /** a course is not ready without it, so none stands out */
  needed?: boolean;
}) {
  return (
    <Link
      href={editHref(id, section)}
      aria-label={`${course}: ${label}`}
      title={label}
      className={cn(
        "inline-flex h-8 min-w-12 items-center justify-center gap-1.5 rounded-lg px-2 text-sm tabular-nums transition-colors hover:bg-brand-tint hover:text-brand max-lg:h-11",
        n ? "text-ink" : needed ? "font-bold text-[#9a5b00]" : "text-line-2",
      )}
    >
      <Icon size={15} className="shrink-0" />
      {n}
    </Link>
  );
}

/** Files from before every Short and document had a course: give each one here. */
function Homeless({
  media,
  onResult,
}: {
  media: MediaAdminData;
  onResult: (r: ActionResult) => void;
}) {
  const { t, tt, lang } = useT();
  const [busy, startTransition] = useTransition();
  const [placing, setPlacing] = useState<{ kind: "short" | "document"; id: string; name: string } | null>(null);
  const [courseId, setCourseId] = useState("");
  const [missing, setMissing] = useState(false);
  const pick = (en: string, th: string | null) => (lang === "th" ? (th ?? en) : en);
  const rows = [
    ...media.documents.filter((d) => !d.courseId).map((d) => ({ kind: "document" as const, Icon: FileText, ...d })),
    ...media.shorts.filter((s) => !s.courseId).map((s) => ({ kind: "short" as const, Icon: Clapperboard, ...s })),
  ];
  if (!rows.length) return null;
  return (
    <section className="mb-6 rounded-xl border border-amber/50 bg-amber/10 px-4 py-3">
      <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
        <TriangleAlert size={17} className="shrink-0 text-[#9a5b00]" />
        {rows.length === 1
          ? tt("1 file is not in a course, so learners cannot see it", "มี 1 ไฟล์ที่ยังไม่ได้ใส่ไว้ในคอร์ส ผู้เรียนจึงยังไม่เห็น")
          : tt(
              `${rows.length} files are not in a course, so learners cannot see them`,
              `มี ${rows.length} ไฟล์ที่ยังไม่ได้ใส่ไว้ในคอร์ส ผู้เรียนจึงยังไม่เห็น`,
            )}
      </h2>
      <p className="mt-1 pl-[25px] text-sm text-muted">
        {tt(
          "Choose a course for each one. It then appears on that course's page, and the study assistant can answer from it.",
          "เลือกคอร์สให้ไฟล์ แล้วไฟล์จะขึ้นในหน้าเรียนของคอร์สนั้น และ AI จะใช้ตอบคำถามได้ด้วย",
        )}
      </p>
      <ul className="mt-1 divide-y divide-amber/30">
        {rows.map(({ kind, Icon, id, titleEn, titleTh }) => (
          <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
            <Icon size={17} className="shrink-0 text-muted" />
            <span className="min-w-0 flex-1 basis-48 text-sm">
              <span className="block font-medium text-ink">{pick(titleEn, titleTh)}</span>
              <span className="text-xs text-muted">
                {kind === "document" ? tt("Document (PDF)", "เอกสาร (PDF)") : tt("Short video", "วิดีโอสั้น (Short)")}
              </span>
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setCourseId("");
                setMissing(false);
                setPlacing({ kind, id, name: pick(titleEn, titleTh) });
              }}
            >
              {tt("Choose its course", "เลือกคอร์ส")}
            </Button>
          </li>
        ))}
      </ul>
      <Modal
        open={placing !== null}
        onClose={() => setPlacing(null)}
        title={tt("Choose its course", "เลือกคอร์สให้ไฟล์นี้")}
        subtitle={placing?.name}
        width="max-w-lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setPlacing(null)}>
              {t("action.cancel")}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                if (!placing) return;
                if (!courseId) return setMissing(true);
                const { kind, id } = placing;
                setPlacing(null);
                startTransition(async () => onResult(await moveToCourse({ kind, id, courseId })));
              }}
            >
              {tt("Put it in this course", "ย้ายเข้าคอร์สนี้")}
            </Button>
          </>
        }
      >
        <CourseCascade
          key={placing?.id}
          data={media}
          value={courseId}
          onChange={(id) => {
            setCourseId(id);
            setMissing(false);
          }}
        />
        {missing ? (
          <p role="alert" className="mt-3 text-sm text-accent">
            {tt("Finish all three steps first.", "กรุณาเลือกให้ครบทั้ง 3 ขั้น")}
          </p>
        ) : null}
      </Modal>
    </section>
  );
}

/** A filter as a box: the levels, the categories and "Show only" all look alike (owner, 2026-12-18). */
function FilterBox({
  on,
  onClick,
  mark,
  label,
  count,
  small,
}: {
  on: boolean;
  onClick: () => void;
  mark: ReactNode;
  label: string;
  count: number;
  small?: boolean;
}) {
  const { tt } = useT();
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex shrink-0 items-center rounded-xl border text-left transition-colors",
        small ? "min-h-12 min-w-[132px] gap-2.5 px-3" : "min-h-14 min-w-[150px] gap-3 px-4",
        on ? "border-brand bg-brand-tint" : "border-line bg-white hover:border-line-2",
      )}
    >
      <span
        className={cn(
          "grid shrink-0 place-items-center rounded-lg text-sm font-bold",
          small ? "size-8" : "size-9",
          on ? "bg-brand text-white" : "bg-surface text-ink",
        )}
      >
        {mark}
      </span>
      <span className="min-w-0">
        <span className={cn("block whitespace-nowrap text-sm font-bold leading-tight", on ? "text-brand" : "text-ink")}>{label}</span>
        <span className="block text-xs tabular-nums text-muted">{tt(`${count} ${count === 1 ? "course" : "courses"}`, `${count} คอร์ส`)}</span>
      </span>
    </button>
  );
}

/** One labelled row of the filter panel. */
function FilterRow({ label, children, boxes }: { label: string; children: ReactNode; boxes?: boolean }) {
  return (
    <div role="group" aria-label={label} className="grid items-center gap-2 border-t border-line/70 py-3 first:border-0 sm:grid-cols-[104px_1fr]">
      <span className="text-sm font-bold text-ink">{label}</span>
      <div
        className={cn(
          "items-center gap-2 sm:flex sm:flex-wrap",
          // on a phone a row of boxes slides sideways rather than wrapping every word
          boxes ? "-mx-4 flex overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0" : "grid grid-cols-2",
        )}
      >
        {children}
      </div>
    </div>
  );
}
