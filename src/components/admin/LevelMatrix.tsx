"use client";

import { Fragment } from "react";
import { Select } from "@/components/ui";
import { TableWrap, Td, Th } from "@/components/admin/shared";
import type { CompetencyGroupValue, MatrixCompetency, MatrixJobRole } from "@/components/admin/content-types";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const GROUP_KEY: Record<CompetencyGroupValue, string> = {
  CORE: "group.core",
  FUNCTIONAL: "group.functional",
  MANAGERIAL: "group.managerial",
};
const GROUPS: CompetencyGroupValue[] = ["CORE", "FUNCTIONAL", "MANAGERIAL"];

export const cellKey = (jobRoleId: string, competencyId: string) => `${jobRoleId}:${competencyId}`;

/** Cells that differ from the cycle's own levels: key → the level wanted. */
export type LevelChanges = Record<string, number | null>;

/** The changes as the server takes them; `matrix` given, the levels to go back to. */
export const toLevels = (changes: LevelChanges, matrix?: Record<string, number | null>) =>
  Object.entries(changes).map(([key, level]) => {
    const [jobRoleId, competencyId] = key.split(":") as [string, string];
    return { jobRoleId, competencyId, level: matrix ? (matrix[key] ?? null) : level };
  });

/**
 * The expected levels of one cycle: competency by career role. Without
 * `onChange` it is a record to read. A changed cell is tinted and says what
 * it was, until the cycle is saved.
 */
export function LevelMatrix({
  jobRoles,
  competencies,
  matrix,
  changes = {},
  onChange,
  disabled = false,
}: {
  jobRoles: MatrixJobRole[];
  competencies: MatrixCompetency[];
  matrix: Record<string, number | null>;
  changes?: LevelChanges;
  onChange?: (next: LevelChanges) => void;
  disabled?: boolean;
}) {
  const { t, tt, lang } = useT();

  const set = (key: string, level: number | null) => {
    const next = { ...changes };
    if (level === (matrix[key] ?? null)) delete next[key];
    else next[key] = level;
    onChange?.(next);
  };

  return (
    <TableWrap>
      <table className="w-full min-w-[640px] table-fixed border-collapse">
        <thead>
          <tr className="border-y border-line/70 bg-surface/60">
            <Th className="sticky left-0 z-10 w-[168px] bg-surface px-3 py-2">{t("label.competency")}</Th>
            {jobRoles.map((r) => (
              <Th key={r.id} className="whitespace-normal px-0.5 py-2 text-center text-[10px] leading-tight">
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
                  <Td colSpan={jobRoles.length + 1} className="px-3 py-1.5 text-[11px] font-bold text-brand">
                    {t(GROUP_KEY[g])}
                  </Td>
                </tr>
                {inGroup.map((c) => (
                  <tr key={c.id} className="border-b border-line/60 last:border-0">
                    <Td className="sticky left-0 z-10 bg-white px-3 py-1.5 font-semibold leading-snug">
                      {lang === "th" ? (c.nameTh ?? c.nameEn) : c.nameEn}
                      {c.group === "FUNCTIONAL" && !c.defaultFunctional ? (
                        <span className="block text-[10px] font-normal text-muted">
                          {tt("chosen per position", "เลือกตามตำแหน่ง")}
                        </span>
                      ) : null}
                    </Td>
                    {jobRoles.map((role) => {
                      const key = cellKey(role.id, c.id);
                      const was = matrix[key] ?? null;
                      const changed = key in changes;
                      const value = changed ? changes[key]! : was;
                      const wasText = was === null ? "–" : String(was);
                      return (
                        <Td key={role.id} className="px-0.5 py-1.5 text-center">
                          {onChange ? (
                            <Select
                              value={value === null ? "none" : String(value)}
                              disabled={disabled}
                              onChange={(e) => set(key, e.target.value === "none" ? null : Number(e.target.value))}
                              title={changed ? tt(`Was ${wasText}`, `เดิม ${wasText}`) : undefined}
                              className={cn(
                                "mx-auto h-8 w-full max-w-[52px] px-0.5 py-0 text-center text-xs",
                                value === null && "text-line-2",
                                changed && "border-brand bg-brand-tint font-bold text-brand",
                              )}
                              aria-label={`${c.nameEn} — ${role.name}${changed ? `, ${tt(`was ${wasText}`, `เดิม ${wasText}`)}` : ""}`}
                            >
                              <option value="none">–</option>
                              {[1, 2, 3, 4].map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                            </Select>
                          ) : (
                            <span className={cn("tabular-nums", value === null ? "text-line-2" : "font-semibold")}>
                              {value ?? "–"}
                            </span>
                          )}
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
  );
}
