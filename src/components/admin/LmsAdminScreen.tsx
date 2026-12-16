"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  Archive,
  BookOpen,
  ClipboardCheck,
  Eye,
  EyeOff,
  GraduationCap,
  Pencil,
  Plus,
  Tags,
  Lock,
  Trash2,
  Video,
  X,
} from "lucide-react";
import {
  Button,
  Card,
  Field,
  IconSwap,
  Input,
  Modal,
  Pill,
  Select,
  Textarea,
} from "@/components/ui";
import {
  CountTile,
  IconAction,
  SearchInput,
  TableWrap,
  Td,
  Th,
  coverStyle,
} from "@/components/admin/shared";
import { ResultBanner } from "@/components/admin/rbac-shared";
import type {
  ActionResult,
  AdminCourseRow,
  CompetencyGroupValue,
  LmsAdminData,
} from "@/components/admin/content-types";
import { deleteCourse, saveCourse, setCourseStatus } from "@/server/admin-content";
import { discardUpload } from "@/server/learning-media";
import {
  ChapterEditor,
  chapterFromRow,
  chapterPayload,
  isBlankChapter,
  useChapterUploader,
  type ChapterDraft,
} from "@/components/admin/ChapterEditor";
import { CourseTestEditor } from "@/components/admin/CourseTestEditor";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const CATEGORIES: CompetencyGroupValue[] = ["CORE", "FUNCTIONAL", "MANAGERIAL"];

const CATEGORY_LABEL: Record<CompetencyGroupValue, { key: string }> = {
  CORE: { key: "group.core" },
  FUNCTIONAL: { key: "group.functional" },
  MANAGERIAL: { key: "group.managerial" },
};

const COVERS = [
  "from-[#006bff] to-[#0b1b3f]",
  "from-[#f05123] to-[#faa21b]",
  "from-[#00b916] to-[#0b1b3f]",
  "from-[#006bff] to-[#00b916]",
  "from-[#1c1e29] to-[#006bff]",
];

type Draft = {
  titleEn: string;
  titleTh: string;
  descriptionEn: string;
  descriptionTh: string;
  category: CompetencyGroupValue;
  competencyId: string;
  hours: string;
  cover: string;
  glossary: string;
  level: string;
  /** ids of the courses a learner completes before this one */
  prerequisites: string[];
  chapters: ChapterDraft[];
};

const emptyDraft = (coverIndex: number): Draft => ({
  titleEn: "",
  titleTh: "",
  descriptionEn: "",
  descriptionTh: "",
  category: "CORE",
  competencyId: "",
  hours: "6",
  cover: COVERS[coverIndex % COVERS.length]!,
  glossary: "",
  level: "",
  prerequisites: [],
  // a new course starts empty: dropping files is how most chapters arrive
  chapters: [],
});

const fromCourse = (c: AdminCourseRow): Draft => ({
  titleEn: c.titleEn,
  titleTh: c.titleTh ?? "",
  descriptionEn: c.descriptionEn ?? "",
  descriptionTh: c.descriptionTh ?? "",
  category: c.category,
  competencyId: c.competencyId ?? "",
  hours: String(c.hours),
  cover: c.cover ?? COVERS[0]!,
  glossary: c.glossary.join(", "),
  level: c.level ? String(c.level) : "",
  prerequisites: c.prerequisiteIds,
  chapters: c.chapters.map(chapterFromRow),
});

/**
 * The course library, writing `Course` and `Chapter`.
 *
 * Chapter order is the `sortOrder` column, so the arrows in step 2 are the real
 * syllabus order a learner walks through. A chapter that already exists keeps
 * its id through a save, which is what keeps everybody's completed lessons
 * completed when the syllabus is edited around them.
 */
export function LmsAdminScreen({ data }: { data: LmsAdminData }) {
  const { t, tt, lang } = useT();
  const { courses, competencies, counts } = data;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  /** only the courses that have no test questions yet */
  const [noTest, setNoTest] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [editing, setEditing] = useState<AdminCourseRow | null>(null);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(0));
  const [confirm, setConfirm] = useState<AdminCourseRow | null>(null);
  // the course whose pre/post-test bank is open
  const [testFor, setTestFor] = useState<AdminCourseRow | null>(null);
  const [busy, startTransition] = useTransition();
  // files uploaded in the open editor and not yet saved against anything
  const fresh = useRef(new Set<string>());
  const forget = (url: string | undefined) => {
    if (url && fresh.current.delete(url)) void discardUpload({ url }).catch(() => {});
  };
  // bumps whenever the editor opens or closes, so a late upload knows it is stale
  const session = useRef(0);
  function closeEditor() {
    session.current++;
    for (const url of fresh.current) void discardUpload({ url }).catch(() => {});
    fresh.current.clear();
    setOpen(false);
  }
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const updateChapters = (fn: (chapters: ChapterDraft[]) => ChapterDraft[]) =>
    setDraft((d) => ({ ...d, chapters: fn(d.chapters) }));
  const uploader = useChapterUploader({
    session,
    getChapters: () => draftRef.current.chapters,
    update: updateChapters,
    remember: (url) => fresh.current.add(url),
    forget,
  });
  const uploading = draft.chapters.filter((c) => c.upload).length;

  const title = (c: { titleEn: string; titleTh: string | null }) =>
    lang === "th" ? (c.titleTh ?? c.titleEn) : c.titleEn;

  const competencyName = (c: { nameEn: string; nameTh: string | null }) =>
    lang === "th" ? (c.nameTh ?? c.nameEn) : c.nameEn;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return courses.filter((c) => {
      if (noTest && (c.questionCount > 0 || c.status === "ARCHIVED")) return false;
      if (filter !== "all" && c.competencyId !== filter) return false;
      if (!q) return true;
      return `${c.titleEn} ${c.titleTh ?? ""} ${c.slug}`.toLowerCase().includes(q);
    });
  }, [courses, query, filter, noTest]);
  const withoutTest = courses.filter((c) => !c.questionCount && c.status !== "ARCHIVED").length;

  const competencyOptions = useMemo(
    () => competencies.filter((c) => c.group === draft.category),
    [competencies, draft.category],
  );

  function run(fn: () => Promise<ActionResult>) {
    startTransition(async () => setResult(await fn()));
  }

  // a form stays open until its save succeeds, so a refusal never costs the
  // administrator what they typed
  const [formError, setFormError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) setFormError(null);
  }, [open]);
  function runForm(fn: () => Promise<ActionResult>) {
    setFormError(null);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        fresh.current.clear();
        session.current++;
        setOpen(false);
        setResult(res);
      } else {
        setFormError(tt(res.error.en, res.error.th));
      }
    });
  }

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  function openCreate() {
    session.current++;
    setDraft(emptyDraft(courses.length));
    setEditing(null);
    setStep(1);
    setOpen(true);
  }

  function openEdit(c: AdminCourseRow) {
    session.current++;
    setDraft(fromCourse(c));
    setEditing(c);
    setStep(1);
    setOpen(true);
  }

  function save() {
    if (uploading) return;
    const untitled = draft.chapters.findIndex((ch) => !isBlankChapter(ch) && !ch.titleEn.trim());
    if (untitled >= 0) {
      setFormError(
        tt(
          `Chapter ${untitled + 1} needs an English title.`,
          `บทที่ ${untitled + 1} ต้องมีชื่อภาษาอังกฤษ`,
        ),
      );
      return;
    }
    const payload = {
      courseId: editing?.id ?? "",
      titleEn: draft.titleEn,
      titleTh: draft.titleTh,
      descriptionEn: draft.descriptionEn,
      descriptionTh: draft.descriptionTh,
      category: draft.category,
      competencyId: draft.competencyId,
      hours: draft.hours,
      cover: draft.cover,
      glossary: draft.glossary,
      level: draft.level,
      // before migration 0018 the list is left alone rather than refused
      ...(data.prerequisitesReady ? { prerequisites: draft.prerequisites } : {}),
      chapters: draft.chapters.filter((ch) => !isBlankChapter(ch)).map(chapterPayload),
    };
    runForm(() => saveCourse(payload));
  }

  const statusPill = (status: AdminCourseRow["status"]) =>
    status === "PUBLISHED" ? (
      <Pill tone="success">{t("status.published")}</Pill>
    ) : status === "ARCHIVED" ? (
      <Pill tone="neutral">{tt("Archived", "เก็บเข้าคลัง")}</Pill>
    ) : (
      <Pill tone="warn">{t("status.draft")}</Pill>
    );

  return (
    <div>
      <ResultBanner result={result} onDismiss={() => setResult(null)} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <CountTile
          value={counts.total}
          label={tt("Total courses", "หลักสูตรทั้งหมด")}
          icon={<BookOpen size={20} />}
        />
        <CountTile
          value={counts.published}
          label={t("status.published")}
          tone="success"
          icon={<GraduationCap size={20} />}
        />
        <CountTile
          value={counts.chapters}
          label={tt("Chapters", "บทเรียน")}
          tone="ink"
          icon={<Video size={20} />}
        />
        <CountTile
          value={counts.taggedCompetencies}
          label={tt("Skill tags", "แท็กสมรรถนะ")}
          tone="amber"
          icon={<Tags size={20} />}
        />
      </div>

      <Card className="mt-5">
        <div className="flex flex-wrap items-center gap-3 p-5">
          <h3 className="text-lg font-bold text-ink">{tt("Courses", "หลักสูตร")}</h3>
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder={tt("Search courses...", "ค้นหาหลักสูตร...")}
            className="w-full sm:w-60"
          />
          <Select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full sm:w-64"
            aria-label={t("label.competency")}
          >
            <option value="all">{tt("All competencies", "ทุกสมรรถนะ")}</option>
            {competencies.map((c) => (
              <option key={c.id} value={c.id}>
                {competencyName(c)}
              </option>
            ))}
          </Select>
          <button
            type="button"
            aria-pressed={noTest}
            onClick={() => setNoTest((v) => !v)}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm transition-colors max-lg:h-11",
              noTest ? "border-brand bg-brand-tint font-medium text-brand" : "border-line bg-white text-muted hover:text-ink",
            )}
          >
            <ClipboardCheck size={15} />
            {tt("No test yet", "ยังไม่มีข้อสอบ")}
            <b className="tabular-nums">{withoutTest}</b>
          </button>
          <Button className="ml-auto" size="sm" onClick={openCreate}>
            <Plus size={15} />
            {tt("New course", "หลักสูตรใหม่")}
          </Button>
        </div>

        <TableWrap>
          <table className="w-full min-w-[960px] xl:min-w-0 border-collapse">
            <thead>
              <tr className="border-y border-line/70 bg-surface/60">
                <Th>{t("label.course")}</Th>
                <Th>{t("label.category")}</Th>
                <Th>{t("label.competency")}</Th>
                <Th>{tt("Chapters", "บทเรียน")}</Th>
                <Th>{tt("Test", "ข้อสอบ")}</Th>
                <Th>{tt("Hours", "ชั่วโมง")}</Th>
                <Th>{tt("Enrolled", "ผู้ลงทะเบียน")}</Th>
                <Th>{t("label.status")}</Th>
                <Th className="text-right">{t("label.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => (
                <tr key={c.id} className="border-b border-line/60 last:border-0">
                  <Td>
                    <div className="flex items-center gap-3">
                      <span
                        className="size-9 shrink-0 rounded-lg"
                        style={coverStyle(c.cover ?? "")}
                      />
                      <span className="min-w-0">
                        <span className="block font-bold">{title(c)}</span>
                        {c.pathStepCount ? (
                          <span className="block truncate text-[10px] text-muted">
                            {tt(
                              `In ${c.pathStepCount} learning path(s)`,
                              `อยู่ใน ${c.pathStepCount} เส้นทางการเรียนรู้`,
                            )}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  </Td>
                  <Td className="text-muted">{t(CATEGORY_LABEL[c.category].key)}</Td>
                  <Td className="text-muted">{(lang === "th" ? (c.competencyNameTh ?? c.competencyName) : c.competencyName) ?? "—"}</Td>
                  <Td className="text-muted">
                    {c.chapters.length}
                    {(() => {
                      const media = c.chapters.filter((ch) => ch.kind !== "ARTICLE");
                      const files = media.filter((ch) => ch.mediaUrl).length;
                      return media.length ? (
                        <span className={files ? "block text-[10px] text-success" : "block text-[10px] text-line-2"}>
                          {tt(`${files}/${media.length} files`, `ไฟล์ ${files}/${media.length}`)}
                        </span>
                      ) : null;
                    })()}
                  </Td>
                  <Td>
                    <button
                      type="button"
                      onClick={() => setTestFor(c)}
                      aria-label={tt(`Test questions for ${c.titleEn}`, `ข้อสอบของ ${c.titleTh ?? c.titleEn}`)}
                      className={cn(
                        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition-colors max-lg:min-h-11",
                        c.questionCount
                          ? "border-line bg-white text-ink hover:border-brand hover:text-brand"
                          : "border-dashed border-amber text-[#9a5b00] hover:bg-amber/10",
                      )}
                    >
                      {c.questionCount ? <ClipboardCheck size={13} className="text-success" /> : <Plus size={13} />}
                      {c.questionCount ? tt(`${c.questionCount} questions`, `${c.questionCount} ข้อ`) : tt("Add test", "เพิ่มข้อสอบ")}
                    </button>
                  </Td>
                  <Td className="whitespace-nowrap text-muted">
                    {tt(`${c.hours} hours`, `${c.hours} ชม.`)}
                  </Td>
                  <Td className="text-muted">
                    {c.enrolledCount}
                    {c.completedCount ? (
                      <span className="ml-1 text-[10px] text-success">
                        {tt(`(${c.completedCount} done)`, `(จบแล้ว ${c.completedCount})`)}
                      </span>
                    ) : null}
                  </Td>
                  <Td>{statusPill(c.status)}</Td>
                  <Td>
                    <div className="flex justify-end gap-2">
                      <IconAction
                        disabled={busy}
                        aria-label={
                          c.status === "PUBLISHED"
                            ? tt("Unpublish", "ยกเลิกการเผยแพร่")
                            : tt("Publish", "เผยแพร่")
                        }
                        onClick={() =>
                          run(() =>
                            setCourseStatus({
                              courseId: c.id,
                              status: c.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED",
                            }),
                          )
                        }
                      >
                        <IconSwap
                          on={c.status === "PUBLISHED"}
                          whenOn={<EyeOff size={14} />}
                          whenOff={<Eye size={14} />}
                        />
                      </IconAction>
                      <IconAction
                        disabled={busy || c.status === "ARCHIVED"}
                        aria-label={tt(`Archive ${c.titleEn}`, `เก็บ ${c.titleEn} เข้าคลัง`)}
                        onClick={() =>
                          run(() =>
                            setCourseStatus({ courseId: c.id, status: "ARCHIVED" }),
                          )
                        }
                      >
                        <Archive size={14} />
                      </IconAction>
                      <IconAction
                        tone="brand"
                        aria-label={`${t("action.edit")} ${c.titleEn}`}
                        onClick={() => openEdit(c)}
                      >
                        <Pencil size={14} />
                      </IconAction>
                      <IconAction
                        tone="danger"
                        aria-label={`${t("action.delete")} ${c.titleEn}`}
                        onClick={() => setConfirm(c)}
                      >
                        <Trash2 size={14} />
                      </IconAction>
                    </div>
                  </Td>
                </tr>
              ))}
              {visible.length === 0 ? (
                <tr>
                  <Td colSpan={9} className="py-10 text-center text-muted">
                    {t("admin.noMatch")}
                  </Td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      {/* ---------------------------------------------- create / edit ---- */}
      <Modal
        open={open}
        onClose={closeEditor}
        title={
          editing ? tt("Edit course", "แก้ไขหลักสูตร") : tt("Create course", "สร้างหลักสูตร")
        }
        subtitle={
          step === 1
            ? tt("Step 1 of 2 · Course details", "ขั้นที่ 1 จาก 2 · รายละเอียดหลักสูตร")
            : tt("Step 2 of 2 · Chapters", "ขั้นที่ 2 จาก 2 · บทเรียน")
        }
        width="max-w-3xl"
        footer={
          step === 1 ? (
            <>
              <Button variant="outline" onClick={closeEditor}>
                {t("action.cancel")}
              </Button>
              <Button onClick={() => setStep(2)}>
                {tt("Next: chapters", "ถัดไป: บทเรียน")}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setStep(1)}>
                {t("action.back")}
              </Button>
              <Button onClick={save} disabled={busy || uploading > 0}>
                {uploading
                  ? tt(`Uploading ${uploading} file(s)…`, `กำลังอัปโหลด ${uploading} ไฟล์…`)
                  : editing
                    ? t("action.saveChanges")
                    : t("action.save")}
              </Button>
            </>
          )
        }
      >
        {formError ? (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-ink"
          >
            {formError}
          </p>
        ) : null}
        {step === 1 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`${tt("Course name (English)", "ชื่อหลักสูตร (อังกฤษ)")} *`}>
              <Input
                value={draft.titleEn}
                placeholder={tt("Course name", "ชื่อหลักสูตร")}
                onChange={(e) => set("titleEn", e.target.value)}
              />
            </Field>
            <Field label={tt("Course name (Thai)", "ชื่อหลักสูตร (ไทย)")}>
              <Input
                value={draft.titleTh}
                placeholder={tt("Optional", "ไม่บังคับ")}
                onChange={(e) => set("titleTh", e.target.value)}
              />
            </Field>
            <Field label={t("label.category")}>
              <Select
                value={draft.category}
                onChange={(e) => {
                  const category = e.target.value as CompetencyGroupValue;
                  const first = competencies.find((c) => c.group === category);
                  setDraft((d) => ({
                    ...d,
                    category,
                    competencyId: first?.id ?? "",
                  }));
                }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(CATEGORY_LABEL[c].key)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label={tt("Linked competency", "สมรรถนะที่เชื่อมโยง")}
              hint={tt("This is how the course is suggested for a development gap.",
                "ใช้แนะนำหลักสูตรนี้ให้กับผู้ที่มีส่วนต่างในสมรรถนะนี้",
              )}
            >
              <Select
                value={draft.competencyId}
                onChange={(e) => set("competencyId", e.target.value)}
              >
                <option value="">{tt("Not linked", "ไม่เชื่อมโยง")}</option>
                {competencyOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {competencyName(c)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label={tt("Description (English)", "รายละเอียด (อังกฤษ)")}
              className="sm:col-span-2"
            >
              <Textarea
                value={draft.descriptionEn}
                placeholder={tt("What the course is about", "หลักสูตรนี้เกี่ยวกับอะไร")}
                onChange={(e) => set("descriptionEn", e.target.value)}
              />
            </Field>
            <Field
              label={tt("Description (Thai)", "รายละเอียด (ไทย)")}
              className="sm:col-span-2"
            >
              <Textarea
                value={draft.descriptionTh}
                placeholder={tt("Optional", "ไม่บังคับ")}
                onChange={(e) => set("descriptionTh", e.target.value)}
              />
            </Field>
            <Field
              label={tt("Course level", "ระดับของคอร์ส")}
              hint={tt(
                "The competency level it brings a learner up to. It is assigned automatically to people whose assessed score is below this level and whose position expects at least it.",
                "ระดับสมรรถนะที่คอร์สนี้พาผู้เรียนไปถึง ระบบจะมอบหมายให้อัตโนมัติกับพนักงานที่ผลประเมินต่ำกว่าระดับนี้ และตำแหน่งคาดหวังอย่างน้อยระดับนี้",
              )}
            >
              <Select value={draft.level} onChange={(e) => set("level", e.target.value)}>
                <option value="">{tt("Not assigned automatically", "ไม่มอบหมายอัตโนมัติ")}</option>
                <option value="1">{tt("Level 1 — getting started", "ระดับ 1 — เริ่มต้น")}</option>
                <option value="2">{tt("Level 2 — foundation", "ระดับ 2 — พื้นฐาน")}</option>
                <option value="3">{tt("Level 3 — meets the standard", "ระดับ 3 — ได้มาตรฐาน")}</option>
                <option value="4">{tt("Level 4 — advanced", "ระดับ 4 — ขั้นสูง")}</option>
              </Select>
            </Field>
            <Field label={tt("Hours", "ชั่วโมง")}>
              <Input
                type="number"
                min={0}
                value={draft.hours}
                onChange={(e) => set("hours", e.target.value)}
              />
            </Field>
            <Field label={tt("Cover", "ภาพหน้าปก")}>
              <Select value={draft.cover} onChange={(e) => set("cover", e.target.value)}>
                {COVERS.map((c, i) => (
                  <option key={c} value={c}>
                    {tt(`Gradient ${i + 1}`, `ไล่สีแบบที่ ${i + 1}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label={tt("Glossary for subtitles", "คำศัพท์ประจำหลักสูตร (ช่วยถอดเสียง)")}
              hint={tt(
                "Product names and English terms the videos use, separated by commas. The AI uses them to fix words speech recognition mishears.",
                "ชื่อเฉพาะและศัพท์อังกฤษที่วิดีโอพูดถึง คั่นด้วยจุลภาค AI ใช้แก้คำที่ระบบถอดเสียงได้ยินผิด เช่น โค้ด, merge conflict, pull request",
              )}
              className="sm:col-span-2"
            >
              <Input
                value={draft.glossary}
                placeholder={tt("e.g. code review, merge conflict, Jira", "เช่น code review, merge conflict, Jira")}
                onChange={(e) => set("glossary", e.target.value)}
              />
            </Field>
            <Field
              label={tt("Complete these courses first", "คอร์สที่ต้องเรียนจบก่อน")}
              hint={
                data.prerequisitesReady
                  ? tt(
                      "Learners can start this course only after completing every course picked here, so the content follows on. Someone already part-way through keeps going.",
                      "ผู้เรียนจะเริ่มคอร์สนี้ได้เมื่อเรียนคอร์สที่เลือกไว้ครบแล้ว เพื่อให้เนื้อหาต่อเนื่องกัน ผู้ที่เรียนค้างอยู่แล้วเรียนต่อได้ตามเดิม",
                    )
                  : tt(
                      "Available once database migration 0018 is applied.",
                      "ใช้ได้เมื่อรัน migration 0018 ของฐานข้อมูลแล้ว",
                    )
              }
              className="sm:col-span-2"
            >
              {data.prerequisitesReady ? (
                <PrerequisitePicker
                  courses={courses}
                  selfId={editing?.id ?? null}
                  value={draft.prerequisites}
                  onChange={(ids) => set("prerequisites", ids)}
                  title={title}
                />
              ) : null}
            </Field>
          </div>
        ) : (
          <div className="space-y-4">
            <ChapterEditor
              chapters={draft.chapters}
              update={updateChapters}
              uploader={uploader}
              forget={forget}
            />
            <p className="text-xs leading-relaxed text-muted">
              {draft.chapters.length === 0
                ? tt(
                    "No chapters yet — a course with no syllabus cannot be published.",
                    "ยังไม่มีบทเรียน — หลักสูตรที่ไม่มีเนื้อหาจะเผยแพร่ไม่ได้",
                  )
                : tt("Saving keeps each chapter's progress, so re-ordering never resets anyone's completed lessons. Removing a chapter deletes the progress recorded for it.",
                    "การบันทึกจะคงความคืบหน้าของแต่ละบทไว้ การสลับลำดับจึงไม่ล้างบทที่ผู้เรียนเรียนจบแล้ว แต่การลบบทเรียนจะลบความคืบหน้าของบทนั้นไปด้วย",
                  )}
            </p>
          </div>
        )}
      </Modal>

      {testFor ? (
        <CourseTestEditor
          course={{ id: testFor.id, title: title(testFor) }}
          onClose={() => setTestFor(null)}
          onSaved={(res) => {
            setTestFor(null);
            setResult(res);
          }}
        />
      ) : null}

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={tt("Delete course", "ลบหลักสูตร")}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              {t("action.cancel")}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                const target = confirm;
                setConfirm(null);
                if (target) run(() => deleteCourse({ courseId: target.id }));
              }}
            >
              {t("action.delete")}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          {tt("Delete", "ลบ")}{" "}
          <span className="font-medium text-ink">
            {confirm ? title(confirm) : ""}
          </span>{" "}
          {tt(
            `and its ${confirm?.chapters.length ?? 0} chapters?`,
            `พร้อมบทเรียน ${confirm?.chapters.length ?? 0} บทหรือไม่?`,
          )}{" "}
          {confirm &&
          (confirm.enrolledCount || confirm.certificateCount || confirm.pathStepCount)
            ? tt("People are enrolled on it, so it can't be deleted — archive it instead.",
                "มีผู้ลงทะเบียนเรียนอยู่ จึงลบไม่ได้ กรุณาเก็บเข้าคลังแทน",
              )
            : tt(
                "Nothing is attached to it, so this is safe.",
                "ยังไม่มีข้อมูลใดผูกกับหลักสูตรนี้ จึงลบได้อย่างปลอดภัย",
              )}
        </p>
      </Modal>
    </div>
  );
}

/**
 * Picks the courses a learner must complete before this one. Drafts are
 * offered too (a sequence can be prepared before it is published); a required
 * course that is not published never holds anybody back. Loops are refused by
 * the server when the course is saved.
 */
function PrerequisitePicker({
  courses,
  selfId,
  value,
  onChange,
  title,
}: {
  courses: AdminCourseRow[];
  selfId: string | null;
  value: string[];
  onChange: (ids: string[]) => void;
  title: (c: { titleEn: string; titleTh: string | null }) => string;
}) {
  const { tt } = useT();
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const options = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return courses.filter(
      (c) =>
        c.id !== selfId &&
        c.status !== "ARCHIVED" &&
        !value.includes(c.id) &&
        (!needle || `${c.titleEn} ${c.titleTh ?? ""} ${c.slug}`.toLowerCase().includes(needle)),
    );
  }, [courses, selfId, value, q]);

  return (
    <div className="space-y-2">
      {value.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((id) => {
            const c = byId.get(id);
            return (
              <li
                key={id}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-brand-tint py-1 pl-2.5 pr-1 text-xs font-medium text-brand"
              >
                <Lock size={11} className="shrink-0" />
                <span className="truncate">{c ? title(c) : id}</span>
                <button
                  type="button"
                  onClick={() => onChange(value.filter((v) => v !== id))}
                  aria-label={tt("Remove", "นำออก")}
                  className="grid size-5 shrink-0 place-items-center rounded-full hover:bg-brand/15"
                >
                  <X size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-muted">{tt("None — anyone can start it.", "ไม่มี — เริ่มเรียนได้ทันที")}</p>
      )}
      <Input
        value={q}
        placeholder={tt("Search courses to add…", "ค้นหาคอร์สเพื่อเพิ่ม…")}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="max-h-44 overflow-y-auto rounded-lg border border-line">
        {options.length ? (
          options.map((c) => (
            <li key={c.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => {
                  onChange([...value, c.id]);
                  setQ("");
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-surface"
              >
                <Plus size={12} className="shrink-0 text-brand" />
                <span className="min-w-0 flex-1 truncate text-ink">{title(c)}</span>
                {c.level ? (
                  <span className="shrink-0 text-muted">{tt(`Level ${c.level}`, `ระดับ ${c.level}`)}</span>
                ) : null}
                {c.status === "DRAFT" ? <Pill tone="warn">{tt("Draft", "ฉบับร่าง")}</Pill> : null}
              </button>
            </li>
          ))
        ) : (
          <li className="px-3 py-2 text-xs text-muted">{tt("No matching courses", "ไม่พบคอร์สที่ตรงกัน")}</li>
        )}
      </ul>
    </div>
  );
}
