"use client";

import { Fragment, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  Download,
  Lock,
  Mail,
  Plus,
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
  Select,
  Tabs,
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
import type {
  ActionResult,
  AssessmentAdminData,
  CompetencyGroupValue,
  CycleListItem,
  MatrixCompetency,
} from "@/components/admin/content-types";
import {
  deleteCycle,
  remindEveryonePending,
  saveCycle,
  setExpectedLevel,
} from "@/server/admin-content";
import { PERMISSIONS } from "@/lib/permissions";
import { usePermission } from "@/lib/viewer";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { todayIso, type CyclePhase } from "@/lib/cycle-phase";

type WeightKey = "core" | "functional" | "managerial";
const WEIGHT_KEYS: WeightKey[] = ["core", "functional", "managerial"];
type Weights = Record<WeightKey, number>;
const WEIGHT_TONE: Record<WeightKey, { bar: string; text: string; accent: string }> = {
  core: { bar: "bg-amber", text: "text-amber", accent: "accent-[#faa21b]" },
  functional: { bar: "bg-success", text: "text-success", accent: "accent-[#00b916]" },
  managerial: { bar: "bg-accent", text: "text-accent", accent: "accent-[#f05123]" },
};

const GROUPS: CompetencyGroupValue[] = ["CORE", "FUNCTIONAL", "MANAGERIAL"];
const GROUP_KEY: Record<CompetencyGroupValue, string> = {
  CORE: "group.core",
  FUNCTIONAL: "group.functional",
  MANAGERIAL: "group.managerial",
};

const cellKey = (jobRoleId: string, competencyId: string) =>
  `${jobRoleId}:${competencyId}`;

type CycleDraft = {
  cycleId: string;
  nameEn: string;
  nameTh: string;
  startsAt: string;
  endsAt: string;
  weights: Weights;
};

const DAY_MS = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * A ready-made next cycle: the quarter after the latest one (or the current
 * quarter's remainder when there is none), with the latest cycle's weighting.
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
    weights: {
      core: latest?.weightCore ?? 35,
      functional: latest?.weightFunctional ?? 40,
      managerial: latest?.weightManagerial ?? 25,
    },
  };
}

type PendingCell = {
  jobRoleId: string;
  jobRoleName: string;
  competency: MatrixCompetency;
  from: number | null;
  to: number | null;
  employeeCount: number;
  scoredCount: number;
};

/**
 * Assessment cycles and the competency framework.
 *
 * Cycles: a list of every quarter, newest first. A cycle is set up before it
 * starts — names, dates, weighting — and from its first day it is read-only:
 * opening it shows its progress and who still has to submit. Old cycles stay
 * one click away.
 *
 * Framework: the expected-level matrix. Every cell is a row of `ExpectedLevel`,
 * and "Not assessed" is a real, saved null. Because one cell can change what a
 * whole career role is measured on, the change is described and confirmed
 * before it is written.
 */
export function AssessmentAdminScreen({
  data,
  initialTab,
}: {
  data: AssessmentAdminData;
  initialTab: "cycles" | "framework";
}) {
  const { t, tt, lang, lv } = useT();
  const router = useRouter();
  const { can } = usePermission();
  const { cycle, cycles, jobRoles, competencies, matrix, scored, affected, employees, counts } = data;
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState(initialTab);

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
          weights: {
            core: selected.weightCore,
            functional: selected.weightFunctional,
            managerial: selected.weightManagerial,
          },
        }
      : null,
  );
  const [newDraft, setNewDraft] = useState<CycleDraft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [pending, setPending] = useState<PendingCell | null>(null);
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

  function run(fn: () => Promise<ActionResult>) {
    startTransition(async () => setResult(await fn()));
  }

  function changeTab(next: "cycles" | "framework") {
    setTab(next);
    const params = new URLSearchParams(window.location.search);
    if (next === "framework") params.set("tab", "framework");
    else params.delete("tab");
    window.history.replaceState(null, "", `?${params.toString()}`);
  }

  function submitCycle(d: CycleDraft, onDone?: () => void) {
    startTransition(async () => {
      const res = await saveCycle({
        cycleId: d.cycleId,
        nameEn: d.nameEn,
        nameTh: d.nameTh,
        startsAt: d.startsAt,
        endsAt: d.endsAt,
        ...d.weights,
      });
      setResult(res);
      if (res.ok) {
        onDone?.();
        router.refresh();
      }
    });
  }

  function removeCycle() {
    if (!selected) return;
    setConfirmDelete(false);
    startTransition(async () => {
      const res = await deleteCycle({ cycleId: selected.id });
      setResult(res);
      if (res.ok) router.replace("/admin/assessment");
    });
  }

  function requestCellChange(
    jobRoleId: string,
    jobRoleName: string,
    employeeCount: number,
    competency: MatrixCompetency,
    raw: string,
  ) {
    const key = cellKey(jobRoleId, competency.id);
    const from = matrix[key] ?? null;
    const to = raw === "none" ? null : Number(raw);
    if (from === to) return;
    setPending({
      jobRoleId,
      jobRoleName,
      competency,
      from,
      to,
      employeeCount,
      scoredCount: scored[key] ?? 0,
    });
  }

  function applyCellChange() {
    const cell = pending;
    setPending(null);
    if (!cell) return;
    startTransition(async () => {
      const res = await setExpectedLevel({
        jobRoleId: cell.jobRoleId,
        competencyId: cell.competency.id,
        level: cell.to,
      });
      setResult(res);
    });
  }

  function exportMatrix() {
    downloadCsv(
      "1moby-expected-level-matrix.csv",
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

  const cycleName = (c: { nameEn: string; nameTh: string }) => (lang === "th" ? c.nameTh : c.nameEn);

  return (
    <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
      <PageHeading
        title={tt("Manage assessments", "จัดการการประเมิน")}
        subtitle={tt(
          "Set up each quarter's cycle before it starts, follow it while it runs, and look back at old ones.",
          "ตั้งค่ารอบของแต่ละไตรมาสก่อนเริ่ม ติดตามระหว่างรอบ และย้อนดูรอบเก่าได้",
        )}
        right={
          tab === "cycles" ? (
            <Button onClick={() => setNewDraft(nextCycleDraft(cycles[0]))}>
              <Plus size={15} />
              {tt("New cycle", "สร้างรอบใหม่")}
            </Button>
          ) : null
        }
      />

      <ResultBanner result={result} onDismiss={() => setResult(null)} />

      <Tabs
        value={tab}
        onChange={changeTab}
        variant="underline"
        className="mb-5"
        options={[
          { value: "cycles", label: tt("Cycles", "รอบการประเมิน") },
          { value: "framework", label: tt("Expected levels", "ระดับที่คาดหวัง") },
        ]}
      />

      {tab === "cycles" ? (
        <div className="grid items-start gap-5 lg:grid-cols-[280px_1fr]">
          {/* ------------------------------------------------ the list */}
          <Card className="overflow-hidden p-0">
            {cycles.length ? (
              <ul className="divide-y divide-line">
                {cycles.map((c) => {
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
                    <div className="mt-5 flex justify-end">
                      <Button disabled={busy || weightTotal(draft.weights) !== 100} onClick={() => submitCycle(draft)}>
                        <Save size={15} />
                        {tt("Save changes", "บันทึกการเปลี่ยนแปลง")}
                      </Button>
                    </div>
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
                    <div className="mt-5">
                      <p className="mb-2 text-xs font-medium text-muted">{tt("Score weighting", "การถ่วงน้ำหนักคะแนน")}</p>
                      <WeightBar
                        weights={{
                          core: selected.weightCore,
                          functional: selected.weightFunctional,
                          managerial: selected.weightManagerial,
                        }}
                      />
                    </div>
                    <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
                      <Lock size={12} />
                      {phase === "active"
                        ? tt(
                            "This cycle has started, so its settings are locked. Changes go into the next cycle.",
                            "รอบนี้เริ่มแล้ว จึงแก้การตั้งค่าไม่ได้ หากต้องการเปลี่ยนให้ตั้งในรอบถัดไป",
                          )
                        : tt("This cycle has ended. It is kept as a record.", "รอบนี้สิ้นสุดแล้ว เก็บไว้เป็นข้อมูลย้อนหลัง")}
                    </p>
                  </>
                )}
              </Card>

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
              <Button className="mt-4" onClick={() => setNewDraft(nextCycleDraft(cycles[0]))}>
                <Plus size={15} />
                {tt("New cycle", "สร้างรอบใหม่")}
              </Button>
            </Card>
          )}
        </div>
      ) : null}

      {tab === "framework" ? (
        <>
      <Card className="mt-5">
        <CardHeader
          title={tt("Expected level matrix", "ตารางระดับที่คาดหวัง")}
          subtitle={tt("Competency × career role. A dash means that role is deliberately not assessed on that competency, so it never appears in their gap report. Functional competencies apply only to the positions that use them (Staff records → Position); positions without their own set use the default set.",
            "สมรรถนะ × บทบาทสายอาชีพ เครื่องหมาย – หมายถึงตั้งใจไม่ประเมินสมรรถนะนั้นในบทบาทนี้ และจะไม่ปรากฏในรายงานส่วนต่าง สมรรถนะเฉพาะใช้กับตำแหน่งที่เลือกไว้เท่านั้น (ข้อมูลพนักงาน → ตำแหน่ง) ตำแหน่งที่ไม่ได้เลือกใช้ชุดเริ่มต้น",
          )}
          right={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={exportMatrix}>
                <Download size={14} className="text-brand" />
                {t("action.exportCsv")}
              </Button>
              {canEditFramework ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!data.functionalSetsReady || busy}
                  title={
                    data.functionalSetsReady
                      ? undefined
                      : tt("Needs database migration 0017", "ต้องรัน migration 0017 ของฐานข้อมูลก่อน")
                  }
                  onClick={() => setCreating(true)}
                >
                  <Plus size={14} className="text-brand" />
                  {tt("New functional competency", "สร้างสมรรถนะเฉพาะ")}
                </Button>
              ) : null}
            </div>
          }
        />
        {!canEditFramework ? (
          <div className="px-5 pb-3">
            <Note>
              {tt(
                "Your role can see the framework but not change it — that needs “Manage competency framework”.",
                "บทบาทของคุณดูกรอบสมรรถนะได้แต่แก้ไขไม่ได้ ต้องมีสิทธิ์ “จัดการกรอบสมรรถนะ”",
              )}
            </Note>
          </div>
        ) : null}
        <TableWrap>
          <table className="w-full min-w-[820px] table-fixed border-collapse">
            <thead>
              <tr className="border-y border-line/70 bg-surface/60">
                <Th className="sticky left-0 z-10 w-[170px] bg-surface px-3 py-2">
                  {t("label.competency")}
                </Th>
                {jobRoles.map((r) => (
                  <Th key={r.id} className="whitespace-normal px-1 py-2 text-center text-[11px] leading-tight">
                    <span className="block">{r.name}</span>
                    <span className="block text-[10px] font-normal text-line-2">
                      {tt(`${r.employeeCount} people`, `${r.employeeCount} คน`)}
                    </span>
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {GROUPS.map((g) => {
                const inGroup = competencies.filter((c) => c.group === g);
                if (!inGroup.length) return null;
                return (
                  <Fragment key={g}>
                    <tr className="bg-brand-tint/60">
                      <Td
                        colSpan={jobRoles.length + 1}
                        className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-brand"
                      >
                        {t(GROUP_KEY[g])}
                      </Td>
                    </tr>
                    {inGroup.map((c) => (
                      <tr key={c.id} className="border-b border-line/60">
                        <Td className="sticky left-0 z-10 bg-white px-3 py-1.5 font-semibold leading-snug">
                          {competencyName(c)}
                          {c.group === "FUNCTIONAL" && !c.defaultFunctional ? (
                            <span className="block text-[10px] font-normal text-muted">
                              {tt("chosen per position", "เลือกตามตำแหน่ง")}
                            </span>
                          ) : null}
                        </Td>
                        {jobRoles.map((role) => {
                          const key = cellKey(role.id, c.id);
                          const value = matrix[key] ?? null;
                          return (
                            <Td key={role.id} className="px-1 py-1.5 text-center">
                              <div className="flex items-center justify-center">
                                <Select
                                  value={value === null ? "none" : String(value)}
                                  disabled={!canEditFramework || busy}
                                  onChange={(e) =>
                                    requestCellChange(
                                      role.id,
                                      role.name,
                                      // only the people this cell reaches: for a
                                      // functional competency, those whose position includes it
                                      affected[key] ?? 0,
                                      c,
                                      e.target.value,
                                    )
                                  }
                                  className={cn(
                                    "h-7 w-full max-w-[60px] px-1 py-0 text-center text-xs",
                                    value === null && "text-line-2",
                                  )}
                                  aria-label={`${c.nameEn} — ${role.name}`}
                                >
                                  <option value="none">
                                    {tt("–", "–")}
                                  </option>
                                  {[1, 2, 3, 4].map((n) => (
                                    <option key={n} value={n}>
                                      {n}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                            </Td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
        <div className="border-t border-line/70 p-5">
          <Note>
            {tt(
              "Each cell is saved as soon as you confirm it. – means that role is not assessed on that competency.",
              "แต่ละช่องจะบันทึกทันทีที่ยืนยัน เครื่องหมาย – หมายถึงบทบาทนั้นไม่ถูกประเมินสมรรถนะนี้",
            )}
          </Note>
        </div>
      </Card>
        </>
      ) : null}

      {/* -------------------------------------------- create a new cycle */}
      <Modal
        open={Boolean(newDraft)}
        onClose={() => setNewDraft(null)}
        title={tt("New cycle", "สร้างรอบการประเมินใหม่")}
        subtitle={tt(
          "Filled in with the next quarter and the last cycle's weighting. Everything can be changed until the start date.",
          "ระบบใส่ไตรมาสถัดไปและน้ำหนักของรอบล่าสุดไว้ให้ แก้ได้ทุกอย่างจนถึงวันเริ่ม",
        )}
        width="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setNewDraft(null)}>
              {t("action.cancel")}
            </Button>
            <Button
              disabled={busy || !newDraft || weightTotal(newDraft.weights) !== 100}
              onClick={() => newDraft && submitCycle(newDraft, () => setNewDraft(null))}
            >
              <Plus size={15} />
              {tt("Create cycle", "สร้างรอบ")}
            </Button>
          </>
        }
      >
        {newDraft ? <CycleForm draft={newDraft} onChange={setNewDraft} /> : null}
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

      {/* ---------------------------------------- confirm a matrix edit */}
      <Modal
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        title={tt("Change the framework?", "ยืนยันการแก้ไขกรอบสมรรถนะ")}
        width="max-w-lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setPending(null)}>
              {t("action.cancel")}
            </Button>
            <Button
              variant={pending?.to === null ? "danger" : "primary"}
              disabled={busy}
              onClick={applyCellChange}
            >
              {pending?.to === null
                ? tt("Stop assessing it", "ยืนยันไม่ประเมิน")
                : tt("Save expected level", "บันทึกระดับที่คาดหวัง")}
            </Button>
          </>
        }
      >
        {pending ? (
          <div className="space-y-3 text-sm">
            <p className="text-ink">
              <span className="font-bold">{pending.jobRoleName}</span>{" "}
              {tt("on", "ในสมรรถนะ")}{" "}
              <span className="font-bold">{competencyName(pending.competency)}</span>:{" "}
              <span className="font-medium">
                {pending.from === null
                  ? tt("Not assessed", "ไม่ประเมิน")
                  : tt(`Level ${pending.from}`, `ระดับ ${pending.from}`)}
              </span>{" "}
              →{" "}
              <span className="font-bold text-brand">
                {pending.to === null
                  ? tt("Not assessed", "ไม่ประเมิน")
                  : tt(`Level ${pending.to}`, `ระดับ ${pending.to}`)}
              </span>
            </p>

            <div className="flex items-start gap-3 rounded-xl border border-amber/40 bg-amber/10 p-4">
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber" />
              <div className="min-w-0 space-y-1.5 leading-relaxed text-ink">
                <p>
                  {pending.competency.group === "FUNCTIONAL"
                    ? tt(`${pending.employeeCount} ${pending.employeeCount === 1 ? "person in this career role has" : "people in this career role have"} a position whose functional set includes this competency. Their gap report, skill index and assessment progress are all recalculated from this cell.`,
                        `มีพนักงาน ${pending.employeeCount} คนในบทบาทนี้ที่ตำแหน่งของเขามีสมรรถนะนี้อยู่ในชุดสมรรถนะเฉพาะ รายงานส่วนต่าง ดัชนีสมรรถนะ และความคืบหน้าการประเมินของพวกเขาจะถูกคำนวณใหม่จากช่องนี้`,
                      )
                    : tt(`${pending.employeeCount} ${pending.employeeCount === 1 ? "person holds" : "people hold"} this career role. Their gap report, skill index and assessment progress are all recalculated from this cell.`,
                        `มีพนักงาน ${pending.employeeCount} คนอยู่ในบทบาทนี้ รายงานส่วนต่าง ดัชนีสมรรถนะ และความคืบหน้าการประเมินของพวกเขาจะถูกคำนวณใหม่จากช่องนี้`,
                      )}
                </p>
                {pending.to === null ? (
                  <p>
                    {pending.scoredCount > 0
                      ? tt(
                          `${pending.scoredCount} of them already have a score for it this cycle. The score is kept but stops being counted — the competency disappears from their report rather than showing as a zero.`,
                          `ในจำนวนนี้ ${pending.scoredCount} คนมีคะแนนในสมรรถนะนี้แล้วในรอบปัจจุบัน คะแนนจะยังถูกเก็บไว้แต่จะไม่ถูกนำมาคิด สมรรถนะนี้จะหายไปจากรายงานของเขา ไม่ใช่แสดงเป็นศูนย์`,
                        )
                      : tt(
                          "Nobody has been scored on it yet, so nothing is lost.",
                          "ยังไม่มีใครได้รับคะแนนในสมรรถนะนี้ จึงไม่มีข้อมูลใดสูญหาย",
                        )}
                  </p>
                ) : pending.from === null ? (
                  <p>
                    {tt(
                      "They are not measured on this competency today. After this they will be, and it counts as unscored until somebody rates it.",
                      "ปัจจุบันพวกเขายังไม่ถูกประเมินสมรรถนะนี้ หลังจากบันทึกจะถูกประเมิน และจะนับว่ายังไม่มีคะแนนจนกว่าจะมีผู้ให้คะแนน",
                    )}
                  </p>
                ) : (
                  <p>
                    {tt("Gap is the supervisor's score minus the expected level, so raising the bar can turn a “Competency Fit” into a “Development”.",
                      "ส่วนต่างคำนวณจากคะแนนของหัวหน้าลบด้วยระดับที่คาดหวัง การยกระดับที่คาดหวังขึ้นอาจทำให้ผลเปลี่ยนจาก “ตรงตามมาตรฐาน” เป็น “ควรพัฒนา”",
                    )}
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : null}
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

const weightTotal = (w: Weights) => w.core + w.functional + w.managerial;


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

/** The three weights as one bar, each part labelled. */
function WeightBar({ weights }: { weights: Weights }) {
  const { t } = useT();
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-full bg-surface">
        {WEIGHT_KEYS.map((k) => (
          <div key={k} className={WEIGHT_TONE[k].bar} style={{ width: `${weights[k]}%` }} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {WEIGHT_KEYS.map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", WEIGHT_TONE[k].bar)} />
            {t(`group.${k}`)} <b className="text-ink">{weights[k]}%</b>
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The three weights as one bar with two dividers — the pattern allocation and
 * budget-split tools use. Dragging a divider trades percent between the two
 * groups on either side of it and nothing else, so the total cannot leave 100.
 * Each divider is a keyboard slider too (arrows ±1, Page Up/Down ±5).
 */
function WeightSplitter({ weights, onChange }: { weights: Weights; onChange: (w: Weights) => void }) {
  const { t, tt } = useT();
  const track = useRef<HTMLDivElement>(null);
  // While dragging, the two divider positions live here as exact fractions so
  // the divider sits right under the pointer and the bar re-renders alone.
  // The form hears about it once, on release, rounded to whole percent.
  type Drag = { which: 0 | 1 | "tie"; x1: number; x2: number } | null;
  const [drag, setDragState] = useState<Drag>(null);
  // pointer events can arrive faster than React re-renders; read the latest
  // drag from a ref so no movement is dropped
  const dragRef = useRef<Drag>(null);
  const setDrag = (d: Drag) => {
    dragRef.current = d;
    setDragState(d);
  };

  const x1 = drag ? drag.x1 : weights.core;
  const x2 = drag ? drag.x2 : weights.core + weights.functional;
  // the numbers shown are always whole and always add up to 100
  const r1 = Math.round(x1);
  const r2 = Math.round(x2);
  const shown: Weights = { core: r1, functional: r2 - r1, managerial: 100 - r2 };

  const pctAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    return Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100));
  };
  const moved = (which: 0 | 1, pos: number, from: { x1: number; x2: number }) =>
    which === 0 ? { x1: Math.min(pos, from.x2), x2: from.x2 } : { x1: from.x1, x2: Math.max(pos, from.x1) };
  const commit = (b1: number, b2: number) => {
    const c1 = Math.round(b1);
    const c2 = Math.round(b2);
    onChange({ core: c1, functional: c2 - c1, managerial: 100 - c2 });
  };

  // the whole bar is the drag surface: press anywhere and the nearest divider
  // jumps there and follows the pointer
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = pctAt(e.clientX);
    const from = { x1, x2 };
    if (x1 === x2) return setDrag({ which: "tie", ...from });
    const which = Math.abs(pos - x1) <= Math.abs(pos - x2) ? 0 : 1;
    setDrag({ which, ...moved(which, pos, from) });
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pos = pctAt(e.clientX);
    // two dividers on one spot: the direction of the drag picks which one
    const which = drag.which === "tie" ? (pos < drag.x1 ? 0 : pos > drag.x2 ? 1 : null) : drag.which;
    if (which === null) return;
    setDrag({ which, ...moved(which, pos, drag) });
  };
  const onUp = () => {
    const drag = dragRef.current;
    if (drag) commit(drag.x1, drag.x2);
    setDrag(null);
  };

  // segments and dividers share one position source and one transition, so
  // they always move together — instant under the pointer, eased otherwise
  const motion = drag ? "" : "transition-[left,width] duration-200 ease-out";
  const segments: { k: WeightKey; left: number; width: number }[] = [
    { k: "core", left: 0, width: x1 },
    { k: "functional", left: x1, width: x2 - x1 },
    { k: "managerial", left: x2, width: 100 - x2 },
  ];

  const handle = (which: 0 | 1) => {
    const at = which === 0 ? x1 : x2;
    const left: WeightKey = which === 0 ? "core" : "functional";
    const right: WeightKey = which === 0 ? "functional" : "managerial";
    const active = drag?.which === which;
    const nudge = (step: number) =>
      which === 0 ? commit(Math.max(0, Math.min(r2, r1 + step)), r2) : commit(r1, Math.max(r1, Math.min(100, r2 + step)));
    return (
      <div
        key={which}
        role="slider"
        tabIndex={0}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={which === 0 ? r1 : r2}
        aria-label={`${t(`group.${left}`)} | ${t(`group.${right}`)}`}
        aria-valuetext={`${t(`group.${left}`)} ${shown[left]}%, ${t(`group.${right}`)} ${shown[right]}%`}
        className={cn(
          "absolute inset-y-0 z-10 flex w-5 -translate-x-1/2 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white/80",
          // when both dividers meet, the one that can still move sits on top
          x1 === x2 && (x2 === 100 ? which === 0 && "z-20" : which === 1 && "z-20"),
          motion,
        )}
        style={{ left: `${at}%` }}
        onKeyDown={(e) => {
          const step = e.key === "PageUp" || e.key === "PageDown" ? 5 : 1;
          if (e.key === "ArrowLeft" || e.key === "ArrowDown" || e.key === "PageDown") nudge(-step);
          else if (e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "PageUp") nudge(step);
          else return;
          e.preventDefault();
        }}
      >
        <span
          className={cn(
            "w-[3px] rounded-full bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,.08),0_1px_4px_rgba(0,0,0,.18)] transition-[height,width] duration-150 ease-out",
            active ? "h-8 w-1" : "h-6 group-hover:h-7",
          )}
        />
      </div>
    );
  };

  return (
    <div>
      <div
        ref={track}
        className={cn("group relative h-11 touch-none select-none", drag ? "cursor-grabbing" : "cursor-ew-resize")}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <div className="absolute inset-0 overflow-hidden rounded-xl">
          {segments.map(({ k, left, width }) => (
            <div
              key={k}
              className={cn(
                "absolute inset-y-0 grid place-items-center overflow-hidden text-sm font-bold tabular-nums text-white",
                WEIGHT_TONE[k].bar,
                motion,
              )}
              style={{ left: `${left}%`, width: `${width}%` }}
            >
              {shown[k] >= 8 ? `${shown[k]}%` : null}
            </div>
          ))}
        </div>
        {handle(0)}
        {handle(1)}
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {WEIGHT_KEYS.map((k) => (
          <div key={k} className="rounded-xl border border-line/70 px-3 py-2">
            <dt className="flex items-center gap-1.5 truncate text-xs text-muted">
              <span className={cn("size-2 shrink-0 rounded-full", WEIGHT_TONE[k].bar)} />
              {t(`group.${k}`)}
            </dt>
            <dd className="mt-0.5 text-xl font-bold tabular-nums text-ink">{shown[k]}%</dd>
          </div>
        ))}
      </dl>
      <p className="sr-only">{tt("Total 100%", "รวม 100%")}</p>
    </div>
  );
}

/**
 * Name, dates and weighting of a cycle that has not started. The weighting is
 * one bar split in three, so it cannot add up to anything but 100%.
 */
function CycleForm({ draft, onChange }: { draft: CycleDraft; onChange: (d: CycleDraft) => void }) {
  const { t, tt } = useT();
  const set = (patch: Partial<CycleDraft>) => onChange({ ...draft, ...patch });

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tt("Name (English)", "ชื่อรอบ (อังกฤษ)")}>
          <Input value={draft.nameEn} onChange={(e) => set({ nameEn: e.target.value })} placeholder="Q1 2027" />
        </Field>
        <Field label={tt("Name (Thai)", "ชื่อรอบ (ไทย)")}>
          <Input value={draft.nameTh} onChange={(e) => set({ nameTh: e.target.value })} placeholder="ไตรมาส 1 ปี 2570" />
        </Field>
        <Field label={t("label.startDate")}>
          <Input type="date" min={todayIso()} value={draft.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
        </Field>
        <Field label={t("label.dueDate")}>
          <Input type="date" min={draft.startsAt} value={draft.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
        </Field>
      </div>

      <div>
        <p className="mb-3 text-sm font-medium text-ink">{tt("Score weighting", "การถ่วงน้ำหนักคะแนน")}</p>
        <WeightSplitter weights={draft.weights} onChange={(weights) => set({ weights })} />
        <p className="mt-3 text-xs text-muted">
          {tt(
            "Drag a divider between two colours: only the two groups beside it change, so the total is always 100%. Arrow keys move a divider by 1. KPIs are run outside this system.",
            "ลากเส้นแบ่งระหว่างสองสี จะเปลี่ยนเฉพาะสองกลุ่มที่อยู่ติดเส้นนั้น ผลรวมจึงเป็น 100% เสมอ (กดลูกศรบนคีย์บอร์ดเพื่อขยับทีละ 1) KPI ประเมินนอกระบบนี้",
          )}
        </p>
      </div>
    </div>
  );
}
