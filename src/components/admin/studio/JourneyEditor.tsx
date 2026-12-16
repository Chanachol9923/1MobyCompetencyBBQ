"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUp, GripVertical, Plus, Redo2, Trash2, Undo2 } from "lucide-react";
import { Button, Card, Field, Input } from "@/components/ui";
import { BackLink } from "@/components/ui/BackLink";
import { IconAction, Toggle, coverStyle } from "@/components/admin/shared";
import { CoverPicker } from "@/components/admin/studio/CoverPicker";
import { AddCourses, ChestRow, Heading, Pair, Points, Warn } from "@/components/admin/studio/JourneyParts";
import {
  CHEST_POINTS,
  MAX_JOURNEY_COURSES,
  type JourneyCourse,
  type JourneyDraft,
  type JourneyEditorData,
} from "@/components/admin/studio/journey-types";
import { LeaveGuard } from "@/components/admin/studio/LeaveGuard";
import { CATEGORY_KEY } from "@/components/admin/studio/sections";
import { useDraftHistory } from "@/components/admin/studio/useDraftHistory";
import { useSortable } from "@/components/admin/studio/useSortable";
import { ChestArt } from "@/components/learning/journey/ChestArt";
import { JourneyTrail } from "@/components/learning/journey/JourneyTrail";
import { isPicture } from "@/components/learning/model";
import { saveJourney, setJourneyStatus } from "@/server/journey-admin";
import { discardUpload } from "@/server/learning-media";
import { isUndoKey, undoable, useUndo } from "@/lib/undo";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";
import type { PathStepView } from "@/server/journeys";

const GAP = 10;

/** Where one undo step ends and the next begins, whatever the typing speed. */
const shapeOf = (d: JourneyDraft) =>
  `${d.steps.map((s) => `${s.courseId}${s.chestPoints > 0}`).join()}|${d.cover}|${d.hasProject}`;

/** A chest after every second course; on a short way, after the first. */
const spreadChests = (steps: JourneyDraft["steps"]) =>
  steps.map((s, i) => {
    const here = steps.length < 4 ? i === 0 : i % 2 === 1 && i < steps.length - 1;
    return { ...s, chestPoints: here ? CHEST_POINTS : 0 };
  });

/**
 * Building a journey like a playlist: pick the courses, drag them into order,
 * put chests between them, and watch on the right what learners will walk.
 */
export function JourneyEditor({ data }: { data: JourneyEditorData }) {
  const { t, tt, lang } = useT();
  const router = useRouter();
  const { notify } = useUi();
  const { report, latestAt } = useUndo();
  const [draft, setDraft] = useState<JourneyDraft>(data.draft);
  const [saved, setSaved] = useState<JourneyDraft>(data.draft);
  const [busy, setBusy] = useState<"save" | "publish" | "status" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const history = useDraftHistory(draft, setDraft, shapeOf);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);
  const change = (patch: Partial<JourneyDraft>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...patch }));
  };
  const setSteps = (fn: (steps: JourneyDraft["steps"]) => JourneyDraft["steps"]) => {
    setError(null);
    setDraft((d) => ({ ...d, steps: fn(d.steps) }));
  };

  const byId = useMemo(() => new Map(data.courses.map((c) => [c.id, c])), [data.courses]);
  const name = (c: { titleEn: string; titleTh: string | null }) => (lang === "th" ? (c.titleTh ?? c.titleEn) : c.titleEn);
  const usable = (c: JourneyCourse | undefined) => Boolean(c && c.status === "PUBLISHED" && c.chapters.length);
  const title = (lang === "th" && draft.titleTh.trim()) || draft.titleEn;
  const live = data.status === "PUBLISHED";

  // a cover uploaded here and never saved is not left lying in the store
  const fresh = useRef(new Set<string>());
  useEffect(() => {
    const files = fresh.current;
    return () => files.forEach((url) => void discardUpload({ url }).catch(() => {}));
  }, []);

  /* ---------------------------------------------------------------- saving */

  async function write(): Promise<boolean> {
    const sent = draft;
    const res = await saveJourney({ id: data.id, ...sent }).catch(() => null);
    if (!res?.ok) {
      setError(
        res
          ? tt(res.error.en, res.error.th)
          : tt("Could not save. Check the connection and try again.", "บันทึกไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง"),
      );
      return false;
    }
    // the replaced picture is gone from the server, so there is no going back to it
    if (isPicture(saved.cover) && saved.cover !== sent.cover) history.clear();
    fresh.current.delete(sent.cover);
    setSaved(sent);
    return true;
  }

  async function save() {
    setBusy("save");
    const ok = await write();
    setBusy(null);
    if (!ok) return;
    notify(tt("Saved", "บันทึกแล้ว"));
    router.refresh();
  }

  async function setLive(on: boolean) {
    setBusy(on ? "publish" : "status");
    if (on && dirty && !(await write())) return setBusy(null);
    const res = await undoable(
      () => setJourneyStatus({ id: data.id, status: on ? "PUBLISHED" : "DRAFT" }),
      () => setJourneyStatus({ id: data.id, status: on ? "DRAFT" : "PUBLISHED" }),
    )().catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      setError(
        res
          ? tt(res.error.en, res.error.th)
          : tt("Could not change it. Please try again.", "เปลี่ยนไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"),
      );
      return;
    }
    report(res);
    router.refresh();
  }

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const again = (e.ctrlKey || e.metaKey) && !e.altKey && (e.shiftKey ? e.code === "KeyZ" : e.code === "KeyY");
    if ((!again && !isUndoKey(e)) || busy || document.querySelector("[role=dialog]")) return;
    if (again ? !history.canRedo : !history.canUndo || latestAt() > history.changedAt()) return;
    e.preventDefault();
    if (again) history.redo();
    else history.undo();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /* ------------------------------------------------------------ the courses */

  const move = (from: number, to: number) =>
    setSteps((steps) => {
      const next = [...steps];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  const { itemRef, handle, style, dragging } = useSortable(draft.steps.length, GAP, move);

  /** the first published course this one needs that does not stand before it */
  const needs = (i: number) =>
    byId
      .get(draft.steps[i]!.courseId)
      ?.requires.map((id) => byId.get(id))
      .find((c) => c && c.status === "PUBLISHED" && !draft.steps.slice(0, i).some((s) => s.courseId === c.id));
  const bringBefore = (courseId: string, target: string) =>
    setSteps((steps) => {
      const mine = steps.find((s) => s.courseId === courseId) ?? { courseId, chestPoints: 0 };
      const rest = steps.filter((s) => s.courseId !== courseId);
      const at = rest.findIndex((s) => s.courseId === target);
      return [...rest.slice(0, at), mine, ...rest.slice(at)];
    });

  const chests = draft.steps.filter((s) => s.chestPoints > 0).length;
  const walk = draft.steps.filter((s) => usable(byId.get(s.courseId)));
  const { rules } = data;
  const total = walk.reduce(
    (n, s) => n + s.chestPoints + rules.preTest + rules.postTest + byId.get(s.courseId)!.chapters.length * rules.chapter,
    draft.finalPoints,
  );

  // the way is climbed from the bottom, so that is where its preview opens
  const previewBox = useRef<HTMLDivElement>(null);
  const hasPreview = walk.length > 0;
  useEffect(() => {
    previewBox.current?.scrollTo(0, previewBox.current.scrollHeight);
  }, [hasPreview]);

  // every stop in colour with its own icon, so it shows what the way is made of
  const preview = walk.map((s): PathStepView => {
    const c = byId.get(s.courseId)!;
    const stop = { titleEn: null, titleTh: null, minutes: 0, points: 0, state: "current" as const };
    return {
      courseId: c.id,
      slug: "",
      titleEn: c.titleEn,
      titleTh: c.titleTh,
      category: c.category,
      hours: c.hours,
      cover: c.cover,
      progress: 0,
      state: "available",
      missing: [],
      stops: [
        { ...stop, id: `PRE:${c.id}`, kind: "PRE" },
        ...c.chapters.map((ch) => ({ ...stop, ...ch })),
        { ...stop, id: `POST:${c.id}`, kind: "POST" },
      ],
      chest: s.chestPoints ? { points: s.chestPoints, state: "ready" } : null,
    };
  });

  return (
    <div className="mx-auto max-w-[1280px]">
      {/* ------------------------------------------------ always in reach */}
      <div className="sticky top-14 z-20 border-b border-line/70 bg-white max-lg:top-[60px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-10">
          <BackLink
            bare
            href="/admin/lms/journeys"
            className="-ml-2 grid size-9 shrink-0 place-items-center rounded-full text-ink transition-colors hover:bg-surface max-lg:size-11"
          >
            <ArrowLeft size={19} />
          </BackLink>
          <div className="min-w-0 flex-1 max-sm:basis-[60%]">
            <h1 className="truncate text-lg font-bold leading-snug text-ink">
              {title || tt("Untitled journey", "เส้นทางที่ยังไม่มีชื่อ")}
            </h1>
            <p role="status" className="truncate text-xs text-muted">
              {live ? t("status.published") : t("status.draft")} ·{" "}
              {busy === "save" || busy === "publish"
                ? tt("Saving…", "กำลังบันทึก…")
                : dirty
                  ? tt("Not saved yet", "มีการแก้ไขที่ยังไม่ได้บันทึก")
                  : tt("All changes saved", "บันทึกครบแล้ว")}
            </p>
          </div>
          <div className="flex items-center gap-2 max-sm:w-full">
            {(
              [
                [Undo2, tt("Undo", "เลิกทำ"), "Ctrl+Z", history.canUndo, history.undo],
                [Redo2, tt("Redo", "ทำซ้ำ"), "Ctrl+Shift+Z", history.canRedo, history.redo],
              ] as const
            ).map(([Icon, label, key, can, run]) => (
              <button
                key={key}
                type="button"
                aria-label={label}
                title={`${label} (${key})`}
                disabled={busy !== null || !can}
                onClick={run}
                className="grid size-10 shrink-0 place-items-center rounded-full text-ink transition-[background-color,opacity,transform] hover:bg-surface active:scale-95 disabled:pointer-events-none disabled:opacity-30 max-lg:size-11"
              >
                <Icon size={18} />
              </button>
            ))}
            {live ? (
              <Button variant="outline" className="max-sm:flex-1" disabled={busy !== null} onClick={() => void setLive(false)}>
                {tt("Hide", "ซ่อน")}
              </Button>
            ) : null}
            <Button
              variant={live ? "primary" : "outline"}
              className="max-sm:flex-1"
              disabled={busy !== null || !dirty}
              onClick={() => void save()}
            >
              {busy === "save" ? tt("Saving…", "กำลังบันทึก…") : t("action.save")}
            </Button>
            {live ? null : (
              <Button className="max-sm:flex-1" disabled={busy !== null || !walk.length} onClick={() => void setLive(true)}>
                {busy === "publish" ? tt("Publishing…", "กำลังเผยแพร่…") : tt("Publish", "เผยแพร่")}
              </Button>
            )}
          </div>
        </div>
        {error ? (
          <p role="alert" className="border-t border-accent/20 bg-accent/5 px-4 py-2.5 text-sm text-accent sm:px-6 lg:px-10">
            {error}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-x-10 gap-y-10 px-4 py-7 sm:px-6 lg:px-10 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-10">
          {/* ------------------------------------------------- courses */}
          <section>
            <Heading
              title={tt("Courses on the way", "คอร์สบนเส้นทาง")}
              note={
                !draft.steps.length
                  ? tt("Learners take them in this order.", "ผู้เรียนจะเรียนตามลำดับนี้")
                  : tt(
                      `Courses: ${draft.steps.length} · Chests: ${chests}.${total ? ` A learner can collect ${total} points in all.` : ""}`,
                      `${draft.steps.length} คอร์ส ${chests} หีบ${total ? ` ผู้เรียนเก็บได้รวม ${total} คะแนน` : ""}`,
                    )
              }
              action={
                <Button onClick={() => setAdding(true)} disabled={draft.steps.length >= MAX_JOURNEY_COURSES}>
                  <Plus size={16} /> {tt("Add courses", "เพิ่มคอร์ส")}
                </Button>
              }
            />

            {draft.steps.length ? (
              <ol className="flex flex-col" style={{ gap: GAP }}>
                {draft.steps.map((s, i) => {
                  const c = byId.get(s.courseId);
                  const before = needs(i);
                  const label = c ? name(c) : s.courseId;
                  return (
                    <li
                      key={s.courseId}
                      ref={itemRef(i)}
                      style={style(i)}
                      className={cn("rounded-card", dragging === i && "shadow-[0_14px_34px_rgb(16_24_40/.2)]")}
                    >
                      <Card className="overflow-hidden">
                        <div className="flex items-center gap-3 p-3">
                          <button
                            type="button"
                            data-handle
                            {...handle(i)}
                            aria-label={tt(
                              `Move ${label}, number ${i + 1} of ${draft.steps.length}. Use the up and down arrows.`,
                              `ย้าย ${label} ลำดับที่ ${i + 1} จาก ${draft.steps.length} ใช้ลูกศรขึ้นลง`,
                            )}
                            title={tt("Drag to reorder", "ลากเพื่อสลับลำดับ")}
                            className="grid h-12 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-md text-line-2 transition-colors hover:bg-surface hover:text-ink active:cursor-grabbing max-lg:w-10"
                          >
                            <GripVertical size={18} />
                          </button>
                          <span className="w-5 shrink-0 text-center text-sm font-bold tabular-nums text-muted">{i + 1}</span>
                          <span className="aspect-video w-24 shrink-0 rounded-lg max-sm:hidden" style={coverStyle(c?.cover ?? "")} />
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-sm font-bold leading-snug text-ink">{label}</p>
                            {c ? (
                              <p className="mt-0.5 text-xs text-muted">
                                {[
                                  t(CATEGORY_KEY[c.category]),
                                  tt(`${c.chapters.length} chapters`, `${c.chapters.length} บท`),
                                  tt(`${c.hours} h`, `${c.hours} ชม.`),
                                ].join(" · ")}
                              </p>
                            ) : null}
                          </div>
                          <IconAction
                            tone="danger"
                            aria-label={tt(`Take ${label} off the journey`, `เอา ${label} ออกจากเส้นทาง`)}
                            title={tt("Take off the journey", "เอาออกจากเส้นทาง")}
                            onClick={() => setSteps((steps) => steps.filter((x) => x.courseId !== s.courseId))}
                          >
                            <Trash2 size={14} />
                          </IconAction>
                        </div>

                        {!usable(c) ? (
                          <Warn>
                            {c?.chapters.length
                              ? tt("Not published, so learners skip it for now.", "คอร์สนี้ยังไม่เผยแพร่ ตอนนี้ผู้เรียนจะข้ามไป")
                              : tt("No chapters yet, so learners skip it for now.", "คอร์สนี้ยังไม่มีบทเรียน ตอนนี้ผู้เรียนจะข้ามไป")}
                          </Warn>
                        ) : before ? (
                          <Warn
                            action={
                              <button
                                type="button"
                                onClick={() => bringBefore(before.id, s.courseId)}
                                className="inline-flex min-h-8 shrink-0 items-center gap-1 font-medium text-brand hover:underline max-lg:min-h-11"
                              >
                                <ArrowUp size={13} /> {tt("Put it before", "ใส่ไว้ก่อนหน้า")}
                              </button>
                            }
                          >
                            {tt(`Needs "${name(before)}" first.`, `ต้องเรียน "${name(before)}" ก่อน`)}
                          </Warn>
                        ) : null}

                        <ChestRow
                          points={s.chestPoints}
                          onChange={(chestPoints) =>
                            setSteps((steps) => steps.map((x) => (x.courseId === s.courseId ? { ...x, chestPoints } : x)))
                          }
                        />
                      </Card>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="flex min-h-48 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-surface/50 px-6 text-center transition-colors hover:border-line-2"
              >
                <span className="grid size-12 place-items-center rounded-full bg-brand-tint text-brand">
                  <Plus size={22} />
                </span>
                <span className="text-sm font-bold text-ink">{tt("Pick the first courses", "เลือกคอร์สแรก ๆ")}</span>
                <span className="text-sm text-muted">
                  {tt("Choose several at once, then drag them into order.", "เลือกได้หลายคอร์สพร้อมกัน แล้วลากสลับลำดับทีหลังได้")}
                </span>
              </button>
            )}
            {draft.steps.length > 1 && !chests ? (
              <button
                type="button"
                onClick={() => setSteps(spreadChests)}
                className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-brand hover:underline max-lg:min-h-11"
              >
                <ChestArt className="w-6" /> {tt("Place the chests for me", "วางหีบให้อัตโนมัติ")}
              </button>
            ) : null}
          </section>

          {/* ------------------------------------------------- the end */}
          <section>
            <Heading
              title={tt("At the end", "ปลายทาง")}
              note={tt("Everyone who finishes gets a certificate for the journey.", "ทุกคนที่เรียนจบจะได้ใบรับรองของเส้นทางนี้")}
            />
            <Card className="space-y-4 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-ink">{tt("A final project", "โปรเจกต์ปิดท้าย")}</p>
                  <p className="text-xs text-muted">
                    {draft.hasProject
                      ? tt("Learners hand it in before they get the certificate.", "ผู้เรียนต้องส่งงานก่อนรับใบรับรอง")
                      : tt("Off: the certificate comes as soon as every course is done.", "ปิดอยู่: เรียนครบทุกคอร์สแล้วรับใบรับรองได้เลย")}
                  </p>
                </div>
                <Toggle
                  checked={draft.hasProject}
                  label={tt("A final project", "โปรเจกต์ปิดท้าย")}
                  onChange={(hasProject) => change({ hasProject })}
                />
              </div>
              {draft.hasProject ? (
                <div className="space-y-4 border-t border-line/60 pt-4">
                  <Pair
                    draft={draft}
                    onChange={change}
                    en="projectTitleEn"
                    th="projectTitleTh"
                    what="name of a final project"
                    label={tt("Project name", "ชื่อโปรเจกต์")}
                    required
                  />
                  <Pair
                    draft={draft}
                    onChange={change}
                    en="projectBriefEn"
                    th="projectBriefTh"
                    what="brief of a final project"
                    label={tt("What to do", "สิ่งที่ต้องทำ")}
                    long
                  />
                  <Pair
                    draft={draft}
                    onChange={change}
                    en="projectDeliverableEn"
                    th="projectDeliverableTh"
                    what="what to hand in for a final project"
                    label={tt("What to hand in", "สิ่งที่ต้องส่ง")}
                    long
                  />
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-3 border-t border-line/60 pt-4">
                <span className="flex-1 text-sm font-medium text-ink">
                  {tt("Points for finishing the journey", "คะแนนเมื่อเรียนจบเส้นทาง")}
                  <span className="block text-xs font-normal text-muted">{tt("0 gives no points.", "ใส่ 0 หากไม่ให้คะแนน")}</span>
                </span>
                <Points
                  value={draft.finalPoints}
                  label={tt("Points for finishing the journey", "คะแนนเมื่อเรียนจบเส้นทาง")}
                  onChange={(finalPoints) => change({ finalPoints })}
                />
              </div>
            </Card>
          </section>

          {/* ------------------------------------------------- details */}
          <section>
            <Heading title={tt("Name and cover", "ชื่อและหน้าปก")} />
            <div className="space-y-4">
              <Pair
                draft={draft}
                onChange={change}
                en="titleEn"
                th="titleTh"
                what="name of a training journey"
                label={tt("Name", "ชื่อ")}
                required
              />
              <Pair
                draft={draft}
                onChange={change}
                en="descriptionEn"
                th="descriptionTh"
                what="description of a training journey"
                label={tt("Description", "รายละเอียด")}
                long
              />
              <Field label={tt("Who it is for", "เหมาะกับใคร")}>
                <Input
                  value={draft.audience}
                  maxLength={160}
                  placeholder={tt("e.g. new team leads", "เช่น หัวหน้าทีมมือใหม่")}
                  onChange={(e) => change({ audience: e.target.value })}
                />
              </Field>
              <CoverPicker
                value={draft.cover}
                onChange={(cover) => change({ cover })}
                remember={(url) => fresh.current.add(url)}
              />
            </div>
          </section>
        </div>

        {/* --------------------------------------------------- preview */}
        <aside className="min-w-0 xl:sticky xl:top-[148px] xl:self-start">
          <p className="mb-3 text-sm font-medium text-ink">{tt("What learners will see", "ผู้เรียนจะเห็นแบบนี้")}</p>
          <div ref={previewBox} className="scroll-thin max-h-[640px] overflow-y-auto overscroll-contain rounded-3xl border border-line bg-white p-4 xl:max-h-[calc(100dvh-220px)]">
            {preview.length ? (
              <JourneyTrail
                preview
                steps={preview}
                final={{
                  project: draft.hasProject
                    ? {
                        titleEn: draft.projectTitleEn || draft.projectTitleTh || tt("Final project", "โปรเจกต์ปิดท้าย"),
                        titleTh: draft.projectTitleTh || null,
                        briefEn: null,
                        briefTh: null,
                        deliverableEn: null,
                        deliverableTh: null,
                      }
                    : null,
                  finalPoints: draft.finalPoints,
                  finalState: "available",
                }}
              />
            ) : (
              <div className="grid min-h-64 place-items-center text-center text-sm text-muted">
                <p className="max-w-[26ch]">
                  {tt("The way appears here as you add published courses.", "เมื่อเพิ่มคอร์สที่เผยแพร่แล้ว เส้นทางจะปรากฏตรงนี้")}
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>

      <AddCourses
        open={adding}
        onClose={() => setAdding(false)}
        courses={data.courses}
        on={draft.steps.map((s) => s.courseId)}
        onAdd={(ids) => {
          setAdding(false);
          setSteps((steps) => [...steps, ...ids.map((courseId) => ({ courseId, chestPoints: 0 }))].slice(0, MAX_JOURNEY_COURSES));
        }}
      />
      <LeaveGuard
        active={dirty}
        says={tt("What you changed in this journey will be lost.", "สิ่งที่แก้ไขไว้ในเส้นทางนี้จะหายไป")}
      />
    </div>
  );
}
