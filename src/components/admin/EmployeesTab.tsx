"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Check, ChevronDown, Download, FileDown, KeyRound, Lock, Pencil, Power, PowerOff, Plus, Upload } from "lucide-react";
import { Avatar, Button, Field, Input, Modal, Pill, Select, Textarea } from "@/components/ui";
import {
  IconAction,
  SearchInput,
  TableWrap,
  Td,
  Th,
} from "@/components/admin/shared";
import { EmployeeImport, downloadTemplate, exportEmployeesXlsx } from "@/components/admin/EmployeeImport";
import type {
  ActionResult,
  AdminEmployeeRow,
  EmployeeAdminData,
} from "@/components/admin/content-types";
import {
  createEmployee,
  setEmployeeActive,
  updateEmployee,
} from "@/server/admin-content";
import { useT } from "@/lib/i18n";
import { canSupervise } from "@/lib/org-rules";
import { cn } from "@/lib/utils";

type Draft = {
  employeeCode: string;
  name: string;
  nickname: string;
  email: string;
  businessUnit: string;
  remark: string;
  jobRoleId: string;
  departmentId: string;
  /** at least one; the first is the primary one */
  divisionIds: string[];
  positionId: string;
  managerId: string;
};

const emptyDraft = (jobRoleId: string): Draft => ({
  employeeCode: "",
  name: "",
  nickname: "",
  email: "",
  businessUnit: "",
  remark: "",
  jobRoleId,
  departmentId: "",
  divisionIds: [],
  positionId: "",
  managerId: "",
});

/** Everything below the position hangs on it, so clearing it clears them too. */
const NO_POSITION = { positionId: "", jobRoleId: "", managerId: "" } as const;

const fromRow = (p: AdminEmployeeRow): Draft => ({
  employeeCode: p.employeeCode,
  name: p.name,
  nickname: p.nickname ?? "",
  email: p.email,
  businessUnit: p.businessUnit ?? "",
  remark: p.remark ?? "",
  jobRoleId: p.jobRoleId,
  departmentId: p.departmentId ?? "",
  divisionIds: p.divisions.map((d) => d.id),
  positionId: p.positionId ?? "",
  managerId: p.managerId ?? "",
});

/**
 * The staff data set from the requirement pack — Employee_ID, Level, Role,
 * Business Unit, Department, Division, Report to and Remark — with create, edit
 * and deactivate against the `Employee` table.
 *
 * Level is not a field here: it comes from the career role, because the career
 * role is what the expected-level matrix is keyed on. Letting the two drift
 * apart is what makes a competency framework stop meaning anything.
 */
export function EmployeesTab({
  data,
  onResult,
}: {
  data: EmployeeAdminData;
  onResult: (result: ActionResult) => void;
}) {
  const { t, tt, lv } = useT();
  const { employees, departments, divisions, positions, jobRoles, counts } = data;
  const [query, setQuery] = useState("");
  const [importing, setImporting] = useState(false);
  const [filter, setFilter] = useState("all");
  const [showInactive, setShowInactive] = useState(false);
  const [mode, setMode] = useState<"closed" | "add" | "edit">("closed");
  const [editing, setEditing] = useState<AdminEmployeeRow | null>(null);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(jobRoles[0]?.id ?? ""));
  const [confirm, setConfirm] = useState<AdminEmployeeRow | null>(null);
  const [busy, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees.filter((p) => {
      if (!showInactive && !p.active) return false;
      if (filter !== "all" && p.departmentId !== filter) return false;
      if (!q) return true;
      return [
        p.name,
        p.nickname ?? "",
        p.employeeCode,
        p.email,
        p.positionName ?? "",
        p.jobRoleName,
        p.level,
        p.businessUnit ?? "",
        p.departmentName ?? "",
        ...p.divisions.map((d) => d.name),
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [employees, query, filter, showInactive]);

  /** Only the divisions of the department currently picked in the form. */
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  const sortedDepartments = useMemo(() => [...departments].sort(byName), [departments]);
  const positionsById = useMemo(() => new Map(positions.map((p) => [p.id, p])), [positions]);

  /** Positions belong to a department; only that department's are offered. */
  const draftPositions = useMemo(
    () =>
      positions
        .filter((p) => p.parentId === draft.departmentId)
        // lowest career level first, so the list reads like the career path
        .sort(
          (a, b) =>
            (jobRoles.find((r) => r.id === a.jobRoleId)?.levelRank ?? 99) -
              (jobRoles.find((r) => r.id === b.jobRoleId)?.levelRank ?? 99) || byName(a, b),
        ),
    [positions, draft.departmentId, jobRoles],
  );

  /** Reports-to, grouped by department so two people with one title stay distinct. */
  const roleById = useMemo(() => new Map(jobRoles.map((r) => [r.id, r])), [jobRoles]);
  const draftRole = roleById.get(draft.jobRoleId);
  /** only people on a higher career level can be picked as the supervisor */
  const canLead = (p: { jobRoleId: string }) => {
    const boss = roleById.get(p.jobRoleId);
    return Boolean(boss && draftRole && canSupervise(boss, draftRole));
  };
  /** the career role the picked position sits on, if it has one */
  const positionRoleId = positionsById.get(draft.positionId)?.jobRoleId ?? null;
  const sortedRoles = useMemo(
    () => [...jobRoles].sort((a, b) => a.levelRank - b.levelRank || a.name.localeCompare(b.name)),
    [jobRoles],
  );
  /** the department's positions, one group per career role, lowest level first */
  const positionGroups = useMemo(() => {
    const groups = new Map<string, typeof draftPositions>();
    for (const p of draftPositions) {
      const key = p.jobRoleId && roleById.has(p.jobRoleId) ? p.jobRoleId : "";
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    return [...groups.entries()].map(([id, list]) => [roleById.get(id), list] as const);
  }, [draftPositions, roleById]);

  /** A new career role, with the supervisor kept only if they still fit it. */
  function withRole(d: Draft, jobRoleId: string): Draft {
    const role = roleById.get(jobRoleId);
    const boss = employees.find((p) => p.id === d.managerId);
    const bossRole = boss ? roleById.get(boss.jobRoleId) : undefined;
    return {
      ...d,
      jobRoleId,
      managerId: bossRole && role && canSupervise(bossRole, role) ? d.managerId : "",
    };
  }

  const managerGroups = useMemo(() => {
    const groups = new Map<string, typeof employees>();
    for (const p of employees) {
      if (!p.active || p.id === editing?.id || !canLead(p)) continue;
      const key = p.departmentName ?? tt("No department", "ไม่มีฝ่าย");
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    // the person's own department first: that is where their supervisor usually is
    const own = departments.find((d) => d.id === draft.departmentId)?.name;
    return [...groups.entries()]
      .sort(([a], [b]) => Number(b === own) - Number(a === own) || a.localeCompare(b))
      .map(([dept, people]) => [dept, people.sort(byName)] as const);
    // tt only changes with the language
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employees, editing, draft.jobRoleId, draft.departmentId, departments, roleById]);

  const draftDivisions = useMemo(
    () => divisions.filter((d) => d.parentId === draft.departmentId).sort(byName),
    [divisions, draft.departmentId],
  );

  function run(fn: () => Promise<ActionResult>) {
    startTransition(async () => onResult(await fn()));
  }

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  function openAdd() {
    setFormError(null);
    // the career role comes from the position, so nothing is picked until that is
    setDraft(emptyDraft(""));
    setEditing(null);
    setMode("add");
  }

  function openEdit(p: AdminEmployeeRow) {
    setFormError(null);
    const d = fromRow(p);
    // a record saved before positions carried a role is brought in line, with a note in the form
    const roleOfPosition = positionsById.get(d.positionId)?.jobRoleId;
    setDraft(roleOfPosition && roleOfPosition !== d.jobRoleId ? withRole(d, roleOfPosition) : d);
    setEditing(p);
    setMode("edit");
  }

  // the dialog stays open until the save succeeds, so a refusal never costs
  // the administrator what they typed
  function save() {
    // the business unit is the department; the form no longer asks for it twice
    const department = departments.find((d) => d.id === draft.departmentId);
    const payload = { ...draft, businessUnit: department?.name ?? draft.businessUnit };
    const target = editing;
    setFormError(null);
    startTransition(async () => {
      const res = target
        ? await updateEmployee({ ...payload, employeeId: target.id })
        : await createEmployee(payload);
      if (res.ok) {
        setMode("closed");
        onResult(res);
      } else {
        setFormError(tt(res.error.en, res.error.th));
      }
    });
  }

  // the brief's data-set columns, as a real Excel file that imports back as is
  function exportList() {
    void exportEmployeesXlsx(visible, employees);
  }


  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 p-5">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={t("admin.searchEmployee")}
          className="w-full sm:w-64"
        />
        <Select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-full sm:w-56"
          aria-label={t("label.department")}
        >
          <option value="all">{t("label.all")}</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-xs text-muted max-lg:min-h-11">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="size-4 accent-[#006bff]"
          />
          {tt(
            `Show deactivated (${counts.inactive})`,
            `แสดงที่ปิดใช้งาน (${counts.inactive})`,
          )}
        </label>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void downloadTemplate(data)}>
            <FileDown size={14} className="text-muted" />
            {tt("Template", "แม่แบบ")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setImporting(true)}>
            <Upload size={14} className="text-brand" />
            {tt("Import (Excel / Google Sheet)", "นำเข้า (Excel / Google Sheet)")}
          </Button>
          <Button variant="outline" size="sm" onClick={exportList}>
            <Download size={14} className="text-brand" />
            {tt("Export Excel", "ส่งออก Excel")}
          </Button>
          <Button size="sm" onClick={openAdd} disabled={jobRoles.length === 0}>
            <Plus size={15} />
            {tt("Add employee", "เพิ่มพนักงาน")}
          </Button>
        </div>
      </div>

      <EmployeeImport open={importing} onClose={() => setImporting(false)} />

      <TableWrap scroll>
        {/* six columns that fit a laptop screen; business unit and remarks
            live in each person's details and in the Excel export */}
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-y border-line/70 bg-surface/60">
              <Th>{t("label.employee")}</Th>
              <Th>{t("label.position")}</Th>
              <Th>{t("label.department")}</Th>
              <Th>{t("label.reportTo")}</Th>
              <Th>{t("label.status")}</Th>
              <Th className="w-24 text-right">{t("label.actions")}</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr
                key={p.id}
                className={cn(
                  "border-b border-line/60 transition-colors last:border-0 hover:bg-surface/40",
                  !p.active && "opacity-60",
                )}
              >
                <Td>
                  <div className="flex items-center gap-3">
                    <Avatar name={p.name} size={32} />
                    <span className="min-w-0">
                      <span className="block font-bold text-ink">{p.name}</span>
                      <span className="block text-[11px] text-muted">
                        <span className="font-mono">{p.employeeCode}</span>
                        {p.nickname ? ` · ${p.nickname}` : ""}
                      </span>
                    </span>
                  </div>
                </Td>
                <Td>
                  <span className="block font-medium text-ink">
                    {p.positionName ?? p.jobRoleName}
                  </span>
                  <span className="block text-[11px] text-muted">
                    {p.jobRoleName} · {lv(p.level)}
                  </span>
                </Td>
                <Td>
                  <span className="block font-medium text-ink">{p.departmentName ?? "—"}</span>
                  {/* one line per division: a name can hold a comma itself */}
                  {[...p.divisions].sort(byName).map((d) => (
                    <span key={d.id} className="block text-[11px] text-muted">
                      {d.name}
                    </span>
                  ))}
                </Td>
                <Td>
                  <span className="block text-ink">{p.managerName ?? "—"}</span>
                  {p.reportCount ? (
                    <span className="block text-[11px] text-brand">
                      {tt(
                        `Manages ${p.reportCount}`,
                        `ดูแล ${p.reportCount} คน`,
                      )}
                    </span>
                  ) : null}
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.active ? (
                      <Pill tone="success">{tt("Active", "ทำงานอยู่")}</Pill>
                    ) : (
                      <Pill tone="neutral">{tt("Deactivated", "ปิดใช้งาน")}</Pill>
                    )}
                    {p.hasLogin ? (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] text-muted"
                        title={tt("Has a login account", "มีบัญชีเข้าสู่ระบบ")}
                      >
                        <KeyRound size={11} className="text-brand" />
                        {tt("Login", "มีบัญชี")}
                      </span>
                    ) : null}
                  </div>
                </Td>
                <Td>
                  <div className="flex justify-end gap-2">
                    <IconAction
                      tone="brand"
                      title={t("action.edit")}
                      aria-label={`${t("action.edit")} ${p.name}`}
                      onClick={() => openEdit(p)}
                    >
                      <Pencil size={14} />
                    </IconAction>
                    <IconAction
                      tone={p.active ? "danger" : "muted"}
                      disabled={busy}
                      title={
                        p.active
                          ? tt("Deactivate", "ปิดใช้งาน")
                          : tt("Reactivate", "เปิดใช้งานอีกครั้ง")
                      }
                      aria-label={
                        p.active
                          ? tt(`Deactivate ${p.name}`, `ปิดใช้งาน ${p.name}`)
                          : tt(`Reactivate ${p.name}`, `เปิดใช้งาน ${p.name}`)
                      }
                      onClick={() =>
                        p.active
                          ? setConfirm(p)
                          : run(() => setEmployeeActive({ employeeId: p.id, active: true }))
                      }
                    >
                      {p.active ? <PowerOff size={14} /> : <Power size={14} />}
                    </IconAction>
                  </div>
                </Td>
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr>
                <Td colSpan={6} className="py-10 text-center text-muted">
                  {t("admin.noMatch")}
                </Td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </TableWrap>

      <div className="border-t border-line/70 px-5 py-4">
        <p className="text-xs text-muted">
          {tt(
            `Showing ${visible.length} of ${counts.active} active employees · ${counts.withLogin} have a login account. Business unit and remarks are in each person's details and the Excel export.`,
            `แสดง ${visible.length} จาก ${counts.active} คนที่ทำงานอยู่ · มีบัญชีเข้าสู่ระบบ ${counts.withLogin} คน หน่วยธุรกิจและหมายเหตุ ดูได้ในรายละเอียดของแต่ละคนและไฟล์ Excel`,
          )}
        </p>
      </div>

      {/* ------------------------------------------------- create / edit */}
      <Modal
        open={mode !== "closed"}
        onClose={() => setMode("closed")}
        title={
          mode === "edit"
            ? tt("Edit employee", "แก้ไขข้อมูลพนักงาน")
            : tt("Add employee", "เพิ่มพนักงาน")
        }
        subtitle={tt(
          "Fields marked * are required.",
          "ช่องที่มีเครื่องหมาย * จำเป็นต้องกรอก",
        )}
        width="max-w-3xl"
        fixedHeight
        footer={
          <>
            <Button variant="outline" onClick={() => setMode("closed")}>
              {t("action.cancel")}
            </Button>
            <Button onClick={save} disabled={busy}>
              {mode === "edit" ? t("action.saveChanges") : t("action.add")}
            </Button>
          </>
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
        <FormSection title={tt("Personal details", "ข้อมูลส่วนตัว")}>
          <Field label={`${t("label.name")} *`}>
            <Input
              value={draft.name}
              placeholder={tt("First and last name", "ชื่อและนามสกุล")}
              onChange={(e) => set("name", e.target.value)}
            />
          </Field>
          <Field label={t("label.nickname")}>
            <Input
              value={draft.nickname}
              placeholder={tt("Optional", "ไม่บังคับ")}
              onChange={(e) => set("nickname", e.target.value)}
            />
          </Field>
          <Field
            label={`${t("label.employeeId")} *`}
            hint={tt("3–4 digits", "ตัวเลข 3–4 หลักเท่านั้น")}
          >
            <Input
              maxLength={4}
              inputMode="numeric"
              value={draft.employeeCode}
              placeholder={tt("e.g. 8534", "เช่น 8534")}
              onChange={(e) => set("employeeCode", e.target.value.replace(/\D/g, ""))}
            />
          </Field>
          <Field
            label={`${t("label.email")} *`}
            hint={
              editing?.hasLogin
                ? tt(
                    "This is their login ID — change it under Accounts.",
                    "อีเมลนี้คือไอดีเข้าสู่ระบบ เปลี่ยนได้ที่หน้าบัญชีผู้ใช้",
                  )
                : tt(
                    "Becomes their login ID when an account is created.",
                    "จะใช้เป็นไอดีเข้าสู่ระบบเมื่อสร้างบัญชี",
                  )
            }
          >
            <Input
              type="email"
              disabled={Boolean(editing?.hasLogin)}
              value={draft.email}
              placeholder="name.sur@1moby.com"
              onChange={(e) => set("email", e.target.value)}
            />
          </Field>
        </FormSection>

        <FormSection
          title={tt("Job", "งาน")}
          hint={tt(
            "Four steps, top to bottom. A grey box opens once the step above it is done.",
            "กรอก 4 ขั้นจากบนลงล่าง ช่องสีเทาจะเปิดให้เลือกเมื่อทำขั้นก่อนหน้าเสร็จ",
          )}
          className="mt-6"
          single
        >
          <Step n={1} done={Boolean(draft.departmentId)} label={`${t("label.department")} *`}>
            <Select
              value={draft.departmentId}
              onChange={(e) => {
                const departmentId = e.target.value;
                // a department with one division needs no choice: it is picked for you
                const only = divisions.filter((v) => v.parentId === departmentId);
                const divisionIds = only.length === 1 ? [only[0].id] : [];
                setDraft((d) => {
                  // divisions and positions belong to one department
                  const keepsPosition = positionsById.get(d.positionId)?.parentId === departmentId;
                  return keepsPosition
                    ? { ...d, departmentId, divisionIds }
                    : { ...d, departmentId, divisionIds, ...NO_POSITION };
                });
              }}
            >
              <option value="">{tt("Select a department", "เลือกฝ่าย")}</option>
              {sortedDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </Step>

          <Step
            n={2}
            done={draft.divisionIds.length > 0}
            label={`${t("label.division")} *`}
            aside={
              draft.departmentId && draftDivisions.length
                ? tt(`${draft.divisionIds.length} picked`, `เลือกแล้ว ${draft.divisionIds.length} แผนก`)
                : undefined
            }
            hint={
              draft.departmentId && draftDivisions.length
                ? tt(
                    "Pick every division they work in, at least one.",
                    "เลือกทุกแผนกที่ทำงานอยู่ได้หลายแผนก อย่างน้อย 1 แผนก",
                  )
                : undefined
            }
          >
            {!draft.departmentId ? (
              <Locked text={tt("Pick a department first", "เลือกฝ่ายก่อน")} />
            ) : !draftDivisions.length ? (
              <Locked
                text={tt(
                  "This department has no divisions yet — add one in the Divisions tab.",
                  "ฝ่ายนี้ยังไม่มีแผนก เพิ่มได้ที่แท็บแผนก",
                )}
              />
            ) : (
              <MultiSelect
                label={t("label.division")}
                options={draftDivisions}
                value={draft.divisionIds}
                onChange={(divisionIds) => setDraft((d) => ({ ...d, divisionIds }))}
                placeholder={tt("Select divisions", "เลือกแผนก")}
              />
            )}
          </Step>

          <Step n={3} done={Boolean(draft.positionId && draftRole)} label={`${t("label.position")} *`}>
            <Select
              value={draft.positionId}
              disabled={!draft.divisionIds.length}
              onChange={(e) => {
                const positionId = e.target.value;
                const roleOfPosition = positionsById.get(positionId)?.jobRoleId;
                // the position carries its career role: pick it, and the supervisor follows
                setDraft((d) =>
                  !positionId
                    ? { ...d, ...NO_POSITION }
                    : roleOfPosition
                      ? withRole({ ...d, positionId }, roleOfPosition)
                      : { ...d, positionId },
                );
              }}
            >
              <option value="">
                {!draft.departmentId
                  ? tt("Pick a department first", "เลือกฝ่ายก่อน")
                  : !draft.divisionIds.length
                    ? tt("Pick a division first", "เลือกแผนกก่อน")
                    : tt("Select a position", "เลือกตำแหน่ง")}
              </option>
              {positionGroups.map(([role, list]) => (
                <optgroup
                  key={role?.id ?? "none"}
                  label={role ? `${role.name} · ${role.level}` : tt("No career role set", "ยังไม่กำหนดบทบาท")}
                >
                  {list.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>

            {/* the career role follows the position; it is only asked for when the position has none */}
            {draft.positionId && !positionRoleId ? (
              <div className="mt-3">
                <p className="mb-1.5 text-xs text-muted">
                  {tt(
                    "This position has no career role yet. Pick one here, or set it once for everyone in the Positions tab.",
                    "ตำแหน่งนี้ยังไม่ได้กำหนดบทบาท เลือกที่นี่ หรือกำหนดครั้งเดียวให้ทุกคนที่แท็บตำแหน่ง",
                  )}
                </p>
                <Select value={draft.jobRoleId} onChange={(e) => setDraft((d) => withRole(d, e.target.value))}>
                  {!draftRole && <option value="">{tt("Select a career role", "เลือกบทบาทสายอาชีพ")}</option>}
                  {sortedRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} · {r.level}
                    </option>
                  ))}
                </Select>
              </div>
            ) : draftRole && draft.positionId ? (
              <p className="mt-2 text-xs text-muted">
                {tt("Career role", "บทบาทสายอาชีพ")}:{" "}
                <span className="font-medium text-ink">{draftRole.name}</span> · {draftRole.level}
                {editing && editing.jobRoleId !== draft.jobRoleId ? (
                  <span className="mt-1 block font-medium text-accent">
                    {tt(
                      `⚠ Saved as ${editing.jobRoleName} — saving changes it to ${draftRole.name} to match the position.`,
                      `⚠ เดิมบันทึกเป็น ${editing.jobRoleName} — เมื่อบันทึกจะเปลี่ยนเป็น ${draftRole.name} ให้ตรงกับตำแหน่ง`,
                    )}
                  </span>
                ) : null}
              </p>
            ) : null}
          </Step>

          <Step
            n={4}
            done={Boolean(draft.managerId)}
            optional
            label={t("label.reportTo")}
            hint={draftRole ? tt("Only people on a higher career level are listed.", "แสดงเฉพาะคนที่อยู่ระดับสายอาชีพสูงกว่า") : undefined}
          >
            <Select
              value={draft.managerId}
              disabled={!draftRole}
              onChange={(e) => set("managerId", e.target.value)}
            >
              <option value="">{draftRole ? tt("Nobody", "ไม่มี") : tt("Pick a position first", "เลือกตำแหน่งก่อน")}</option>
              {/* a reporting line saved before this rule existed stays visible, marked */}
              {draft.managerId && !managerGroups.some(([, people]) => people.some((p) => p.id === draft.managerId)) && (
                <option value={draft.managerId}>
                  {(employees.find((p) => p.id === draft.managerId)?.name ?? "—") +
                    tt(" — not on a higher level, pick another", " — ไม่ได้อยู่ระดับสูงกว่า กรุณาเลือกใหม่")}
                </option>
              )}
              {managerGroups.map(([dept, people]) => (
                <optgroup key={dept} label={dept}>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.positionName ?? p.jobRoleName}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Step>

          <Field label={t("label.remark")} hint={tt("Optional", "ไม่บังคับ")}>
            <Textarea
              rows={2}
              value={draft.remark}
              placeholder={tt(
                "Anything HR should know (secondment, probation, ...)",
                "ข้อมูลเพิ่มเติมสำหรับฝ่ายบุคคล (การยืมตัว ทดลองงาน ฯลฯ)",
              )}
              onChange={(e) => set("remark", e.target.value)}
            />
          </Field>
        </FormSection>
      </Modal>

      {/* --------------------------------------------------- deactivate */}
      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={tt("Deactivate employee", "ปิดใช้งานพนักงาน")}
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
                if (target)
                  run(() => setEmployeeActive({ employeeId: target.id, active: false }));
              }}
            >
              {tt("Deactivate", "ปิดใช้งาน")}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          {tt("Deactivate", "ปิดใช้งาน")}{" "}
          <span className="font-medium text-ink">{confirm?.name}</span>?{" "}
          {tt(
            "They drop out of the roster, the leaderboard and the cycle counts. Nothing is deleted — their scores, certificates and points all stay, and their login is suspended. Reactivating brings the record straight back.",
            "พนักงานจะหายจากรายชื่อ ตารางอันดับ และการนับในรอบประเมิน แต่ไม่มีข้อมูลใดถูกลบ คะแนน ใบรับรอง และแต้มสะสมยังอยู่ครบ และบัญชีเข้าสู่ระบบจะถูกระงับ เปิดใช้งานข้อมูลใหม่ได้ทันที",
          )}
        </p>
      </Modal>
    </div>
  );
}

/** A titled group of fields in a form, two columns from the small breakpoint. */
function FormSection({
  title,
  hint,
  className,
  single,
  children,
}: {
  title: string;
  hint?: string;
  className?: string;
  /** one field per row, for a step-by-step flow */
  single?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={className}>
      <h4 className={cn("text-xs font-bold uppercase tracking-wide text-muted", hint ? "mb-1" : "mb-3")}>
        {title}
      </h4>
      {hint ? <p className="mb-3 text-xs text-muted">{hint}</p> : null}
      <div className={cn("grid gap-4", !single && "sm:grid-cols-2")}>{children}</div>
    </section>
  );
}

/** One numbered step of the job flow: the number turns into a tick once it is done. */
function Step({
  n,
  label,
  done,
  optional,
  hint,
  aside,
  children,
}: {
  n: number;
  label: string;
  done: boolean;
  optional?: boolean;
  hint?: string;
  aside?: string;
  children: React.ReactNode;
}) {
  const { tt } = useT();
  return (
    <div className="flex gap-3">
      <span
        aria-hidden
        className={cn(
          "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors",
          done ? "bg-[#1f9d55] text-white" : "border border-line-2 bg-white text-muted",
        )}
      >
        {done ? <Check size={14} strokeWidth={3} /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-sm font-medium text-ink">
            {label}
            {optional ? <span className="ml-1.5 text-xs font-normal text-muted">{tt("Optional", "ไม่บังคับ")}</span> : null}
          </span>
          {aside ? <span className="text-xs tabular-nums text-muted">{aside}</span> : null}
        </div>
        {children}
        {hint ? <p className="mt-1.5 text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

/** a step that cannot be used yet: a grey box that says what to do first */
function Locked({ text }: { text: string }) {
  return (
    <div className="flex min-h-10 cursor-not-allowed items-center gap-2 rounded-lg border border-line bg-[#f1f3f5] px-3 text-sm text-muted">
      <Lock size={14} className="shrink-0" />
      {text}
    </div>
  );
}

/**
 * A dropdown that looks like the other selects but takes several picks: the
 * closed box shows each pick as its own grey box (names can hold commas), the
 * open list has a checkbox per option. Picks are kept in the list's order, so
 * the first one (the main division) is stable and nothing looks reshuffled.
 */
function MultiSelect({
  label,
  options,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  options: { id: string; name: string }[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);
  const picked = options.filter((o) => value.includes(o.id));
  const toggle = (id: string) => {
    const next = value.includes(id) ? value.filter((x) => x !== id) : [...value, id];
    onChange(options.map((o) => o.id).filter((x) => next.includes(x)));
  };

  return (
    <div
      ref={ref}
      className="relative"
      onKeyDown={(e) => {
        // Esc closes the list, not the whole dialog
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg border bg-white px-2 py-1.5 text-left text-sm outline-none transition-colors max-lg:min-h-11",
          "focus:border-brand focus:ring-2 focus:ring-brand/20",
          open ? "border-brand ring-2 ring-brand/20" : "border-line",
        )}
      >
        {picked.length ? (
          <span className="flex min-w-0 flex-wrap gap-1.5">
            {picked.map((o) => (
              <span key={o.id} className="rounded-md bg-surface px-2 py-0.5 text-[13px] text-ink">
                {o.name}
              </span>
            ))}
          </span>
        ) : (
          <span className="px-1 text-muted">{placeholder}</span>
        )}
        <ChevronDown size={16} className={cn("shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div
          role="listbox"
          aria-multiselectable="true"
          aria-label={label}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-lg"
        >
          {options.map((o) => {
            const on = value.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => toggle(o.id)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-ink hover:bg-brand/5 focus:bg-brand/5 focus:outline-none"
              >
                <span
                  className={cn(
                    "grid size-4 shrink-0 place-items-center rounded border transition-colors",
                    on ? "border-brand bg-brand text-white" : "border-line-2 bg-white",
                  )}
                >
                  {on ? <Check size={12} strokeWidth={3} /> : null}
                </span>
                <span className="flex-1">{o.name}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
