"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Download,
  Lock,
  Mail,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import {
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Modal,
  PageHeading,
  Pill,
} from "@/components/ui";
import {
  Note,
  SearchInput,
  TableWrap,
  Td,
  Th,
  downloadCsv,
  formatDate,
} from "@/components/admin/shared";
import { ResultBanner } from "@/components/admin/rbac-shared";
import { FunctionalCompetencyModal } from "@/components/admin/FunctionalCompetencyModal";
import { GROUP_KEY, LevelMatrix, cellKey, toLevels, type LevelChanges } from "@/components/admin/LevelMatrix";
import type { ActionResult, AssessmentAdminData, CycleListItem } from "@/components/admin/content-types";
import {
  deleteCycle,
  remindEveryonePending,
  saveCycle,
} from "@/server/admin-content";
import { PERMISSIONS } from "@/lib/permissions";
import { usePermission } from "@/lib/viewer";
import { undoable, useUndo } from "@/lib/undo";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { todayIso, type CyclePhase } from "@/lib/cycle-phase";
import { twin } from "@/components/ui/TranslateOffer";

type CycleDraft = {
  cycleId: string;
  nameEn: string;
  nameTh: string;
  startsAt: string;
  endsAt: string;
};

const DAY_MS = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * A ready-made next cycle: the quarter after the latest one (or the current
 * quarter's remainder when there is none).
 */
function nextCycleDraft(latest: CycleListItem | undefined): CycleDraft {
  const today = todayIso();
  const after = latest ? iso(new Date(new Date(latest.endsAt).getTime() + DAY_MS)) : today;
  const startsAt = after < today ? today : after;
  const start = new Date(`${startsAt}T00:00:00.000Z`);
  const quarter = Math.floor(start.getUTCMonth() / 3);
  const year = start.getUTCFullYear();
  const endsAt = iso(new Date(Date.UTC(year, quarter * 3 + 3, 0)));
  return {
    cycleId: "",
    nameEn: `Q${quarter + 1} ${year}`,
    nameTh: `ไตรมาส ${quarter + 1} ปี ${year + 543}`,
    startsAt,
    endsAt,
  };
}

/**
 * Assessment cycles and the competency framework.
 *
 * A list of every quarter, newest first. A cycle is set up before it starts:
 * names, dates and the levels each career role is expected to reach (owner,
 * 2026-12-19: the levels are the cycle's own). From its first day all of it is
 * read-only: opening it shows its progress, who still has to submit, and the
 * levels it runs on. A new cycle starts from the latest one's levels, so only
 * what differs needs touching, and nothing already run changes.
 */
export function AssessmentAdminScreen({
  data,
}: {
  data: AssessmentAdminData;
}) {
  const { t, tt, lang, lv } = useT();
  const router = useRouter();
  const { can } = usePermission();
  const { cycle, cycles, jobRoles, competencies, matrix, nextMatrix, employees, counts } = data;
  const [creating, setCreating] = useState(false);

  const canEditFramework = can(PERMISSIONS.MANAGE_FRAMEWORK);

  const [result, setResult] = useState<ActionResult | null>(null);
  const [busy, startTransition] = useTransition();

  const selected = cycles.find((c) => c.id === cycle?.id) ?? null;
  const phase: CyclePhase | null = selected?.phase ?? null;

  const [draft, setDraft] = useState<CycleDraft | null>(() =>
    selected && selected.phase === "upcoming"
      ? {
          cycleId: selected.id,
          nameEn: selected.nameEn,
          nameTh: selected.nameTh,
          startsAt: selected.startsAt,
          endsAt: selected.endsAt,
        }
      : null,
  );
  const [levels, setLevels] = useState<LevelChanges>({});
  const [newDraft, setNewDraft] = useState<CycleDraft | null>(null);
  const [newLevels, setNewLevels] = useState<LevelChanges>({});
  const [step, setStep] = useState<"dates" | "levels">("dates");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [query, setQuery] = useState("");

  const competencyName = (c: { nameEn: string; nameTh: string | null }) =>
    lang === "th" ? (c.nameTh ?? c.nameEn) : c.nameEn;

  const visibleEmployees = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((p) =>
      [p.name, p.jobRoleName, p.level, p.departmentName ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      ),
    );
  }, [employees, query]);

  const { hold, held } = useUndo();

  function run(fn: () => Promise<ActionResult>) {
    startTransition(async () => setResult(await fn()));
  }

  function startNew() {
    setNewDraft(nextCycleDraft(cycles[0]));
    setNewLevels({});
    setStep("dates");
  }

  function submitCycle(d: CycleDraft, changed: LevelChanges, onDone: () => void) {
    startTransition(async () => {
      const was = cycles.find((c) => c.id === d.cycleId);
      const res = await undoable(
        () =>
          saveCycle({
            cycleId: d.cycleId,
            nameEn: d.nameEn,
            nameTh: d.nameTh,
            startsAt: d.startsAt,
            endsAt: d.endsAt,
            levels: toLevels(changed),
          }),
        (cycleId) =>
          was
            ? saveCycle({
                cycleId: was.id,
                nameEn: was.nameEn,
                nameTh: was.nameTh,
                startsAt: was.startsAt,
                endsAt: was.endsAt,
                levels: toLevels(changed, matrix),
              })
            : deleteCycle({ cycleId }),
      )();
      setResult(res);
      if (res.ok) {
        onDone();
        router.refresh();
      }
    });
  }

  function removeCycle() {
    if (!selected) return;
    setConfirmDelete(false);
    const { id: cycleId, nameEn, nameTh } = selected;
    hold({
      id: cycleId,
      saying: { en: `"${nameEn}" deleted.`, th: `ลบรอบ "${nameTh}" แล้ว` },
      commit: () => deleteCycle({ cycleId }),
    });
    router.replace("/admin/assessment");
  }

  function exportMatrix() {
    downloadCsv(
      `1moby-expected-levels-${selected?.nameEn ?? ""}.csv`.replace(/\s+/g, "-"),
      [t("label.competency"), tt("Group", "กลุ่ม"), ...jobRoles.map((r) => r.name)],
      competencies.map((c) => [
        competencyName(c),
        t(GROUP_KEY[c.group]),
        ...jobRoles.map((r) => {
          const v = matrix[cellKey(r.id, c.id)] ?? null;
          return v === null ? "-" : v;
        }),
      ]),
    );
  }

  const datesChanged = Boolean(
    draft &&
      selected &&
      (draft.nameEn !== selected.nameEn ||
        draft.nameTh !== selected.nameTh ||
        draft.startsAt !== selected.startsAt ||
        draft.endsAt !== selected.endsAt),
  );
  const changedLevels = Object.keys(levels).length;
  const dirty = datesChanged || changedLevels > 0;
  const discard = () => {
    setLevels({});
    if (selected) {
      setDraft({
        cycleId: selected.id,
        nameEn: selected.nameEn,
        nameTh: selected.nameTh,
        startsAt: selected.startsAt,
        endsAt: selected.endsAt,
      });
    }
  };
  const table = { jobRoles, competencies };
  const exportButton = (
    <Button variant="outline" size="sm" className="shrink-0 whitespace-nowrap" onClick={exportMatrix}>
      <Download size={14} className="text-brand" />
      {t("action.exportCsv")}
    </Button>
  );

  const cycleName = (c: { nameEn: string; nameTh: string }) => (lang === "th" ? c.nameTh : c.nameEn);

  return (
    <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
      <PageHeading
        title={tt("Manage assessments", "จัดการการประเมิน")}
        subtitle={tt(
          "Set up each quarter's dates and expected levels before it starts, follow it while it runs, and look back at old ones.",
          "ตั้งวันที่และระดับที่คาดหวังของแต่ละไตรมาสก่อนเริ่ม ติดตามระหว่างรอบ และย้อนดูรอบเก่าได้",
        )}
        right={
          <div className="flex flex-wrap items-center gap-2">
            {canEditFramework && data.functionalSetsReady ? (
              <Button variant="outline" disabled={busy} onClick={() => setCreating(true)}>
                <Plus size={15} className="text-brand" />
                {tt("New functional competency", "สร้างสมรรถนะด้านสายงาน")}
              </Button>
            ) : null}
            <Button onClick={startNew}>
              <Plus size={15} />
              {tt("New cycle", "สร้างรอบใหม่")}
            </Button>
          </div>
        }
      />

      <ResultBanner result={result} onDismiss={() => setResult(null)} />

        <div className="grid items-start gap-5 lg:grid-cols-[280px_1fr]">
          {/* ------------------------------------------------ the list */}
          <Card className="overflow-hidden p-0">
            {cycles.length ? (
              <ul className="divide-y divide-line">
                {cycles.filter((c) => !held.has(c.id)).map((c) => {
                  const active = c.id === selected?.id;
                  return (
                    <li key={c.id}>
                      <Link
                        href={`/admin/assessment?cycle=${c.id}`}
                        scroll={false}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "block px-4 py-3 transition-colors",
                          active ? "bg-brand-tint/60" : "hover:bg-surface/60",
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className={cn("truncate text-sm font-semibold", active ? "text-brand" : "text-ink")}>
                            {cycleName(c)}
                          </span>
                          <PhasePill phase={c.phase} />
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {formatDate(c.startsAt)} – {formatDate(c.endsAt)}
                        </span>
                        {c.phase === "active" ? (
                          <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-line/60">
                            <span
                              className="block h-full rounded-full bg-gradient-to-r from-brand to-[#ff8a1f]"
                              style={{ width: `${cycleTime(c).pct}%` }}
                            />
                          </span>
                        ) : null}
                        {c.phase !== "upcoming" ? (
                          <span className="mt-0.5 block text-xs text-muted">
                            {tt(
                              `Self ${c.selfSubmitted} · Supervisor ${c.supervisorSubmitted} submitted`,
                              `ส่งแล้ว: ตนเอง ${c.selfSubmitted} · หัวหน้า ${c.supervisorSubmitted}`,
                            )}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="p-5 text-sm text-muted">
                {tt("No cycles yet. Create the first one.", "ยังไม่มีรอบการประเมิน เริ่มสร้างรอบแรกได้เลย")}
              </p>
            )}
          </Card>

          {/* ---------------------------------------------- the detail */}
          {selected ? (
            <div className="min-w-0 space-y-5">
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold text-ink">{cycleName(selected)}</h2>
                      <PhasePill phase={selected.phase} />
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                      <CalendarDays size={14} />
                      {formatDate(selected.startsAt)} – {formatDate(selected.endsAt)}
                    </p>
                  </div>
                  {phase === "upcoming" ? (
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirmDelete(true)}>
                      <Trash2 size={14} className="text-accent" />
                      {tt("Delete", "ลบรอบนี้")}
                    </Button>
                  ) : null}
                </div>

                <CycleTimeline cycle={selected} />

                {phase === "upcoming" && draft ? (
                  <div className="mt-5 border-t border-line pt-5">
                    <CycleForm draft={draft} onChange={setDraft} />
                  </div>
                ) : (
                  <>
                    <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
                      <Progress
                        label={tt("Self-assessments", "ประเมินตนเอง")}
                        done={counts.selfSubmitted}
                        total={counts.assessable}
                      />
                      <Progress
                        label={tt("Supervisor reviews", "หัวหน้าประเมิน")}
                        done={counts.supervisorSubmitted}
                        total={counts.assessable}
                      />
                    </div>
                    <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
                      <Lock size={12} />
                      {phase === "active"
                        ? tt(
                            "This cycle has started, so its name, dates and expected levels are locked. Changes go into the next cycle.",
                            "รอบนี้เริ่มแล้ว จึงแก้ชื่อ วันที่ และระดับที่คาดหวังไม่ได้ หากต้องการเปลี่ยนให้ตั้งในรอบถัดไป",
                          )
                        : tt("This cycle has ended. It is kept as a record.", "รอบนี้สิ้นสุดแล้ว เก็บไว้เป็นข้อมูลย้อนหลัง")}
                    </p>
                  </>
                )}
              </Card>

              {phase === "upcoming" && draft ? (
                <>
                  <Card className="overflow-hidden p-0">
                    <CardHeader
                      title={tt("Expected levels", "ระดับที่คาดหวัง")}
                      subtitle={tt(
                        "The level each career role should reach in this cycle. A dash means the role is not assessed on it. They can be changed until the cycle starts.",
                        "ระดับที่แต่ละบทบาทควรทำได้ในรอบนี้ เครื่องหมาย – คือบทบาทนั้นไม่ถูกประเมินข้อนี้ แก้ได้จนถึงวันเริ่มรอบ",
                      )}
                      right={exportButton}
                    />
                    {canEditFramework ? null : <CannotEditLevels />}
                    <LevelMatrix
                      {...table}
                      matrix={matrix}
                      changes={levels}
                      onChange={canEditFramework ? setLevels : undefined}
                      disabled={busy}
                    />
                  </Card>
                  {/* stays within reach while the table is scrolled */}
                  <div
                    aria-hidden={!dirty}
                    inert={!dirty}
                    className={cn(
                      "sticky bottom-4 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-[0_12px_32px_rgb(16_24_40/.16)] transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none max-md:bottom-20",
                      !dirty && "pointer-events-none translate-y-2 opacity-0",
                    )}
                  >
                    <p className="text-sm font-semibold text-ink">
                      {changedLevels
                        ? tt(
                            `${changedLevels} ${changedLevels === 1 ? "level" : "levels"} changed, not saved yet`,
                            `แก้ระดับไป ${changedLevels} ช่อง ยังไม่ได้บันทึก`,
                          )
                        : tt("Changes not saved yet", "มีการแก้ไขที่ยังไม่ได้บันทึก")}
                    </p>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={busy} onClick={discard}>
                        <RotateCcw size={14} />
                        {tt("Discard", "ยกเลิกการแก้")}
                      </Button>
                      <Button size="sm" disabled={busy || !cycleReady(draft)} onClick={() => submitCycle(draft, levels, () => setLevels({}))}>
                        <Save size={14} />
                        {tt("Save changes", "บันทึกการเปลี่ยนแปลง")}
                      </Button>
                    </div>
                  </div>
                </>
              ) : null}

              {phase !== "upcoming" ? (
                <Fold
                  title={tt("Expected levels", "ระดับที่คาดหวัง")}
                  lead={tt("What this cycle is measured against. Locked since it started.", "เกณฑ์ที่ใช้วัดในรอบนี้ ล็อกตั้งแต่วันเริ่มรอบ")}
                  right={exportButton}
                >
                  <LevelMatrix {...table} matrix={matrix} />
                </Fold>
              ) : null}

              {phase !== "upcoming" ? (
                <Card className="overflow-hidden p-0">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div>
                      <h3 className="text-base font-bold text-ink">{tt("People", "รายบุคคล")}</h3>
                      {counts.headcount > counts.assessable ? (
                        <p className="mt-0.5 text-xs text-muted">
                          {tt(
                            `${counts.headcount - counts.assessable} not assessed (their career role has no competencies)`,
                            `${counts.headcount - counts.assessable} คนไม่ถูกประเมิน (บทบาทไม่มีสมรรถนะที่ประเมิน)`,
                          )}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <SearchInput
                        value={query}
                        onChange={setQuery}
                        placeholder={t("admin.searchEmployee")}
                        className="w-full sm:w-56"
                      />
                      {phase === "active" ? (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy || counts.selfSubmitted >= counts.assessable}
                            onClick={() => run(() => remindEveryonePending({ mode: "SELF" }))}
                          >
                            <Mail size={13} className="text-brand" />
                            {tt("Remind everyone pending", "เตือนคนที่ยังไม่ส่ง")}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy || counts.supervisorSubmitted >= counts.assessable}
                            onClick={() => run(() => remindEveryonePending({ mode: "SUPERVISOR" }))}
                          >
                            <Mail size={13} className="text-brand" />
                            {tt("Remind supervisors", "เตือนหัวหน้า")}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <TableWrap scroll>
                    <table className="w-full min-w-[560px] border-collapse">
                      <thead>
                        <tr className="border-y border-line/70 bg-surface/60">
                          <Th>{t("label.employee")}</Th>
                          <Th>{t("label.level")}</Th>
                          <Th>{t("mode.self")}</Th>
                          <Th>{t("mode.supervisor")}</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleEmployees.map((p) => (
                          <tr key={p.id} className="border-b border-line/60 last:border-0">
                            <Td>
                              <span className="block font-semibold">{p.name}</span>
                              <span className="block text-[11px] text-muted">
                                {p.jobRoleName}
                                {p.departmentName ? ` · ${p.departmentName}` : ""}
                              </span>
                            </Td>
                            <Td className="whitespace-nowrap text-muted">{lv(p.level)}</Td>
                            {p.assessedCount === 0 ? (
                              <Td colSpan={2}>
                                <Pill tone="neutral">{tt("Not assessed", "ไม่ถูกประเมิน")}</Pill>
                              </Td>
                            ) : (
                              <>
                                <Td>
                                  <Pill tone={p.selfSubmitted ? "success" : "warn"} className={p.selfSubmitted ? undefined : PENDING_PILL}>
                                    {p.selfSubmitted ? t("status.completed") : tt("Pending", "ยังไม่ส่ง")}
                                  </Pill>
                                </Td>
                                <Td>
                                  <Pill tone={p.supervisorSubmitted ? "success" : "warn"} className={p.supervisorSubmitted ? undefined : PENDING_PILL}>
                                    {p.supervisorSubmitted ? t("status.completed") : tt("Pending", "ยังไม่ส่ง")}
                                  </Pill>
                                </Td>
                              </>
                            )}
                          </tr>
                        ))}
                        {visibleEmployees.length === 0 ? (
                          <tr>
                            <Td colSpan={4} className="py-10 text-center text-muted">
                              {t("admin.noMatch")}
                            </Td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </TableWrap>
                </Card>
              ) : null}
            </div>
          ) : (
            <Card className="grid place-items-center p-10 text-center">
              <p className="text-sm text-muted">
                {tt("Create a cycle to start the first assessment.", "สร้างรอบการประเมินเพื่อเริ่มการประเมินครั้งแรก")}
              </p>
              <Button className="mt-4" onClick={startNew}>
                <Plus size={15} />
                {tt("New cycle", "สร้างรอบใหม่")}
              </Button>
            </Card>
          )}
        </div>

      {/* -------------------------------------------- create a new cycle */}
      <Modal
        open={Boolean(newDraft)}
        onClose={() => setNewDraft(null)}
        title={tt("New cycle", "สร้างรอบการประเมินใหม่")}
        subtitle={
          step === "dates"
            ? tt(
                "Filled in with the next quarter. The name and dates can be changed until the start date.",
                "ระบบใส่ไตรมาสถัดไปไว้ให้แล้ว แก้ชื่อและวันที่ได้จนถึงวันเริ่ม",
              )
            : cycles[0]
              ? tt(
                  `Copied from ${cycles[0].nameEn}. Change only what should be different; ${cycles[0].nameEn} keeps its own.`,
                  `คัดลอกมาจาก${cycles[0].nameTh} แก้เฉพาะช่องที่ต้องการให้ต่าง ระดับของ${cycles[0].nameTh}จะไม่เปลี่ยน`,
                )
              : tt("The level each career role should reach.", "ระดับที่แต่ละบทบาทควรทำได้")
        }
        width="max-w-4xl"
        fixedHeight
        footer={
          step === "dates" ? (
            <>
              <Button variant="outline" onClick={() => setNewDraft(null)}>
                {t("action.cancel")}
              </Button>
              <Button disabled={!newDraft || !cycleReady(newDraft)} onClick={() => setStep("levels")}>
                {tt("Next: expected levels", "ถัดไป: ระดับที่คาดหวัง")}
                <ArrowRight size={15} />
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" disabled={busy} onClick={() => setStep("dates")}>
                <ArrowLeft size={15} />
                {tt("Back", "ย้อนกลับ")}
              </Button>
              <Button
                disabled={busy || !newDraft}
                onClick={() => newDraft && submitCycle(newDraft, newLevels, () => setNewDraft(null))}
              >
                <Plus size={15} />
                {tt(`Create ${newDraft?.nameEn ?? "cycle"}`, `สร้าง${newDraft?.nameTh ?? "รอบ"}`)}
              </Button>
            </>
          )
        }
      >
        {newDraft ? (
          <div className="space-y-5">
            <ol className="flex items-center gap-3 text-sm">
              <StepMark n={1} on={step === "dates"} done={step === "levels"} label={tt("Name and dates", "ชื่อและวันที่")} />
              <span aria-hidden className="h-px w-8 bg-line" />
              <StepMark n={2} on={step === "levels"} label={tt("Expected levels", "ระดับที่คาดหวัง")} />
              {step === "levels" ? (
                <li className="ml-auto text-xs text-muted" aria-live="polite">
                  {Object.keys(newLevels).length
                    ? tt(`${Object.keys(newLevels).length} changed`, `แก้ไป ${Object.keys(newLevels).length} ช่อง`)
                    : tt("Nothing changed", "ยังไม่ได้แก้")}
                </li>
              ) : null}
            </ol>
            {step === "dates" ? (
              <CycleForm draft={newDraft} onChange={setNewDraft} />
            ) : (
              <>
                {canEditFramework ? null : <CannotEditLevels />}
                <LevelMatrix
                  {...table}
                  matrix={nextMatrix}
                  changes={newLevels}
                  onChange={canEditFramework ? setNewLevels : undefined}
                  disabled={busy}
                />
              </>
            )}
          </div>
        ) : null}
      </Modal>

      {/* ------------------------------------------- delete an upcoming cycle */}
      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={tt("Delete this cycle?", "ลบรอบนี้?")}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              {t("action.cancel")}
            </Button>
            <Button variant="danger" disabled={busy} onClick={removeCycle}>
              {tt("Delete", "ลบ")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {tt(
            `"${selected?.nameEn ?? ""}" has not started, so nobody has rated anything in it yet.`,
            `"${selected?.nameTh ?? ""}" ยังไม่เริ่ม จึงยังไม่มีใครให้คะแนนในรอบนี้`,
          )}
        </p>
      </Modal>

      <FunctionalCompetencyModal
        open={creating}
        onClose={() => setCreating(false)}
        onResult={setResult}
      />
    </div>
  );
}

/** "Not sent yet" reads orange: something is still owed. */
const PENDING_PILL = "border-[#ff8a1f]/40 bg-[#fff1e3] text-[#e86a00]";

const dayIndex = (iso: string) => Math.floor(Date.parse(iso.slice(0, 10)) / DAY_MS);

/** How far through its dates a cycle is, counted in whole days. */
function cycleTime(c: { startsAt: string; endsAt: string; phase: CyclePhase }) {
  const start = dayIndex(c.startsAt);
  const end = dayIndex(c.endsAt);
  const today = dayIndex(todayIso());
  const total = Math.max(1, end - start + 1);
  const elapsed = c.phase === "upcoming" ? 0 : c.phase === "ended" ? total : Math.min(total, today - start + 1);
  return {
    total,
    elapsed,
    left: Math.max(0, end - today),
    untilStart: Math.max(0, start - today),
    pct: Math.round((elapsed / total) * 100),
  };
}

/**
 * The cycle's dates as a track: the filled part is time gone, a pin marks
 * today, and the words under it say what that means in days.
 */
function CycleTimeline({ cycle }: { cycle: { startsAt: string; endsAt: string; phase: CyclePhase } }) {
  const { tt } = useT();
  const time = cycleTime(cycle);
  const { phase } = cycle;
  return (
    <div className="mt-5 rounded-xl bg-surface/60 p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-ink">
          {phase === "upcoming"
            ? tt(`Starts in ${time.untilStart} days`, `เริ่มในอีก ${time.untilStart} วัน`)
            : phase === "active"
              ? tt(`Day ${time.elapsed} of ${time.total}`, `วันที่ ${time.elapsed} จาก ${time.total} วัน`)
              : tt(`Ran for ${time.total} days`, `ดำเนินการครบ ${time.total} วัน`)}
        </p>
        <p className="text-xs text-muted">
          {phase === "active"
            ? tt(`${time.pct}% of the time used · ${time.left} days left`, `ผ่านไป ${time.pct}% · เหลือ ${time.left} วัน`)
            : phase === "upcoming"
              ? tt(`${time.total} days long`, `ระยะเวลา ${time.total} วัน`)
              : tt("Finished", "จบแล้ว")}
        </p>
      </div>
      <div className="relative h-3 rounded-full bg-line/60">
        <div
          className={cn(
            "h-full rounded-full",
            phase === "ended" ? "bg-line-2" : "bg-gradient-to-r from-brand via-brand to-[#ff8a1f]",
          )}
          style={{ width: `${time.pct}%` }}
        />
        {phase === "active" ? (
          <span
            className="absolute top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center"
            style={{ left: `${time.pct}%` }}
          >
            <span className="absolute size-6 animate-ping rounded-full bg-[#ff8a1f]/30" />
            <span className="relative size-5 rounded-full border-[3px] border-white bg-[#ff8a1f] shadow-[0_1px_4px_rgba(0,0,0,.3)]" />
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted">
        <span>{tt("Start", "เริ่ม")} {formatDate(cycle.startsAt)}</span>
        <span>{tt("End", "สิ้นสุด")} {formatDate(cycle.endsAt)}</span>
      </div>
    </div>
  );
}

/** Both names are filled in and the dates run forwards; the server checks the rest. */
const cycleReady = (d: CycleDraft) =>
  Boolean(d.nameEn.trim() && d.nameTh.trim() && d.startsAt && d.endsAt && d.endsAt > d.startsAt);

function PhasePill({ phase }: { phase: CyclePhase }) {
  const { tt } = useT();
  if (phase === "active") return <Pill tone="brand">{tt("In progress", "กำลังดำเนินการ")}</Pill>;
  if (phase === "upcoming") return <Pill tone="warn">{tt("Upcoming", "ยังไม่เริ่ม")}</Pill>;
  return <Pill tone="neutral">{tt("Ended", "สิ้นสุดแล้ว")}</Pill>;
}

function Progress({ label, done, total }: { label: string; done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span className="tabular-nums text-muted">
          <b className="text-ink">{done}</b>/{total}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface">
        <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** The running or ended cycle's levels: there to look up, folded so the people stay in view. */
function Fold({ title, lead, right, children }: { title: string; lead: string; right: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center gap-3 p-5">
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Lock size={16} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold text-ink">{title}</span>
            <span className="block text-xs text-muted">{lead}</span>
          </span>
          <ChevronDown size={18} className={cn("shrink-0 text-muted transition-transform duration-200", open && "rotate-180")} />
        </button>
      </div>
      <div
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          {children}
          <div className="flex justify-end border-t border-line/60 p-4">{right}</div>
        </div>
      </div>
    </Card>
  );
}

function CannotEditLevels() {
  const { tt } = useT();
  return (
    <div className="px-5 pb-3">
      <Note>
        {tt(
          "Your role can see the expected levels but not change them — that needs “Manage competency framework”.",
          "บทบาทของคุณดูระดับที่คาดหวังได้แต่แก้ไขไม่ได้ ต้องมีสิทธิ์ “จัดการกรอบสมรรถนะ”",
        )}
      </Note>
    </div>
  );
}

function StepMark({ n, on, done, label }: { n: number; on: boolean; done?: boolean; label: string }) {
  return (
    <li aria-current={on ? "step" : undefined} className={cn("flex items-center gap-2", on ? "font-bold text-ink" : "text-muted")}>
      <span
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums",
          on ? "bg-ink text-white" : done ? "bg-success/15 text-success" : "bg-surface text-muted",
        )}
      >
        {n}
      </span>
      {label}
    </li>
  );
}

/** Name and dates of a cycle that has not started. */
function CycleForm({ draft, onChange }: { draft: CycleDraft; onChange: (d: CycleDraft) => void }) {
  const { t, tt } = useT();
  const set = (patch: Partial<CycleDraft>) => onChange({ ...draft, ...patch });

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field twin={twin(draft.nameTh, draft.nameEn, "en", "assessment cycle name", (v) => set({ nameEn: v }))} label={tt("Name (English)", "ชื่อรอบ (อังกฤษ)")}>
          <Input value={draft.nameEn} onChange={(e) => set({ nameEn: e.target.value })} placeholder="Q1 2027" />
        </Field>
        <Field twin={twin(draft.nameEn, draft.nameTh, "th", "assessment cycle name", (v) => set({ nameTh: v }))} label={tt("Name (Thai)", "ชื่อรอบ (ไทย)")}>
          <Input value={draft.nameTh} onChange={(e) => set({ nameTh: e.target.value })} placeholder="ไตรมาส 1 ปี 2570" />
        </Field>
        <Field label={t("label.startDate")}>
          <Input type="date" min={todayIso()} value={draft.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
        </Field>
        <Field label={tt("End date", "วันสิ้นสุด")}>
          <Input type="date" min={draft.startsAt} value={draft.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
        </Field>
      </div>
    </div>
  );
}
