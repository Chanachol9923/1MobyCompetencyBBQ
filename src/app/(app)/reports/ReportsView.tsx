"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Download, Users } from "lucide-react";
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeading,
  Pill,
  ResponsiveTable,
  Select,
  Tabs,
} from "@/components/ui";
import { VerdictPill, useVerdictLabel } from "@/components/profile/VerdictPill";
import { GroupResults } from "@/components/profile/GroupResults";
import {
  COMPETENCY_GROUPS,
  formatGap,
  groupDictKey,
  nameOf,
  pick,
  verdictFor,
  type AggRow,
  type ScopePerson,
} from "@/components/profile/gap";
import { useT } from "@/lib/i18n";
import { cn, initials } from "@/lib/utils";
import { PeopleBars } from "./PeopleBars";
import { downloadCsv } from "./csv";
import { recordExportAction } from "./actions";

export type Scope = "me" | "team" | "company";

type SortKey = "competency" | "expected" | "result";

const ALL = "__all__";

/**
 * How far a competency sits from target, for ranking only — never shown. One
 * person: their gap in levels. Several people: the share of them below target,
 * then the share above it.
 */
function standing(r: AggRow): number | null {
  if (r.score !== null) return r.score - r.expectedMin;
  if (!r.scoredCount) return null;
  return r.aboveCount / r.scoredCount / 100 - r.belowCount / r.scoredCount;
}

/** "3", or "2–4" when the people in scope have different career roles. */
const expectedText = (r: AggRow) =>
  r.expectedMin === r.expectedMax ? String(r.expectedMin) : `${r.expectedMin}–${r.expectedMax}`;

export function ReportsView({
  scope,
  scopes,
  departments,
  divisions,
  departmentId,
  divisionId,
  headcount,
  rows,
  people,
  peopleTruncated,
  peopleLimit,
  canSeeTeam,
  canWorkIdp,
  inTeamProfile,
}: {
  /** the Team Profile page supplies the heading and the tabs around it */
  inTeamProfile: boolean;
  scope: Scope;
  scopes: Scope[];
  departments: { id: string; name: string; employees: number }[];
  divisions: { id: string; name: string; departmentId: string }[];
  departmentId: string | null;
  divisionId: string | null;
  headcount: number;
  rows: AggRow[];
  people: ScopePerson[];
  peopleTruncated: boolean;
  peopleLimit: number;
  canSeeTeam: boolean;
  canWorkIdp: boolean;
}) {
  const { t, tt, lang } = useT();
  const router = useRouter();
  const verdictLabel = useVerdictLabel();

  const [sortKey, setSortKey] = useState<SortKey>("result");
  const [sortAsc, setSortAsc] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  /** The scope and the filters live in the URL, so the server re-queries. */
  const go = (next: Partial<{ scope: Scope; dept: string; div: string }>) => {
    const query = new URLSearchParams();
    const s = next.scope ?? scope;
    query.set("scope", s);
    const dept = next.dept !== undefined ? next.dept : (departmentId ?? "");
    const div = next.div !== undefined ? next.div : (divisionId ?? "");
    if (s === "company" && dept) query.set("dept", dept);
    if (s === "company" && div) query.set("div", div);
    router.push(`${inTeamProfile ? "/team-profile/reports" : "/reports"}?${query.toString()}`);
  };

  const divisionChoices = divisions.filter(
    (d) => !departmentId || d.departmentId === departmentId,
  );

  /** one person: show their scores. Several: count people, never average them. */
  const single = headcount === 1;

  const sorted = useMemo(() => {
    const dir = sortAsc ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (sortKey === "competency") {
        return nameOf(a, lang).localeCompare(nameOf(b, lang)) * dir;
      }
      if (sortKey === "expected") return (a.expectedMax - b.expectedMax) * dir;
      // a competency nobody has scored has no standing and goes last either way
      const x = standing(a);
      const y = standing(b);
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
      return (x - y) * dir;
    });
  }, [rows, sortKey, sortAsc, lang]);

  const ranked = useMemo(
    () =>
      rows
        .filter((r) => standing(r) !== null)
        .sort((a, b) => standing(b)! - standing(a)!),
    [rows],
  );
  const strongest = ranked.filter((r) => r.belowCount < r.scoredCount).slice(0, 3);
  const weakest = ranked.filter((r) => r.belowCount > 0).reverse().slice(0, 3);

  const groupTiles = COMPETENCY_GROUPS.flatMap((group) => {
    const own = rows.filter((r) => r.group === group);
    if (!own.length) return [];
    const scored = own.reduce((a, r) => a + r.scoredCount, 0);
    const below = own.reduce((a, r) => a + r.belowCount, 0);
    return [{ group, scored, below, met: scored - below }];
  });

  const departmentName =
    departments.find((d) => d.id === departmentId)?.name ?? null;
  const divisionName = divisions.find((d) => d.id === divisionId)?.name ?? null;

  const scopeLabel = (s: Scope) =>
    s === "me"
      ? tt("Me", "ของฉัน")
      : s === "team"
        ? tt("My team", "ทีมของฉัน")
        : tt("Company", "ทั้งบริษัท");

  const scopeCaption =
    scope === "company" && (departmentName || divisionName)
      ? [departmentName, divisionName].filter(Boolean).join(" · ")
      : scopeLabel(scope);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortAsc((v) => !v);
      return;
    }
    setSortKey(key);
    setSortAsc(key !== "expected");
  };

  /* ------------------------------------------------------------- export */
  const exportCsv = () => {
    if (!rows.length) {
      setNotice(
        tt("Nothing to export in this scope", "ไม่มีข้อมูลให้ส่งออกในขอบเขตนี้"),
      );
      return;
    }
    const data: (string | number)[][] = [
      [tt("Gap analysis report", "รายงานวิเคราะห์ช่องว่างสมรรถนะ")],
      [tt("Scope", "ขอบเขต"), scopeCaption],
      [tt("Headcount", "จำนวนพนักงาน"), headcount],
      [tt("Generated", "สร้างเมื่อ"), new Date().toISOString().slice(0, 10)],
      [],
      [
        tt("Competency", "สมรรถนะ"),
        tt("Group", "กลุ่ม"),
        ...(single
          ? [t("mode.self"), tt("Score", "คะแนน"), t("label.expected"), t("label.gap"), tt("Verdict", "ผลการวิเคราะห์")]
          : [
              tt("Scored 1 (people)", "ได้ 1 (คน)"),
              tt("Scored 2 (people)", "ได้ 2 (คน)"),
              tt("Scored 3 (people)", "ได้ 3 (คน)"),
              tt("Scored 4 (people)", "ได้ 4 (คน)"),
              tt("Expected from", "คาดหวังต่ำสุด"),
              tt("Expected to", "คาดหวังสูงสุด"),
              tt("Below target (people)", "ต่ำกว่าเป้า (คน)"),
              tt("On target (people)", "ถึงเป้า (คน)"),
              tt("Above target (people)", "เกินเป้า (คน)"),
              tt("Assessed (people)", "จำนวนที่ต้องประเมิน (คน)"),
            ]),
      ],
      ...sorted.map((r) => [
        nameOf(r, lang),
        t(groupDictKey(r.group)),
        ...(single
          ? [
              r.self ?? "-",
              r.score ?? "-",
              r.expectedMin,
              r.score === null ? "-" : formatGap(r.score - r.expectedMin),
              r.score === null ? "-" : verdictLabel(verdictFor(r.score - r.expectedMin)),
            ]
          : [
              ...r.levels,
              r.expectedMin,
              r.expectedMax,
              r.belowCount,
              r.metCount,
              r.aboveCount,
              r.assessedCount,
            ]),
      ]),
    ];

    if (people.length > 1) {
      data.push([], [tt("Per employee", "รายบุคคล")]);
      if (peopleTruncated) {
        data.push([
          tt(
            `Showing the ${peopleLimit} people with the most competencies below target.`,
            `แสดง ${peopleLimit} คนที่มีสมรรถนะต่ำกว่าเป้ามากที่สุด`,
          ),
        ]);
      }
      data.push([
        tt("Employee", "พนักงาน"),
        t("label.position"),
        tt("Career role", "บทบาทสายอาชีพ"),
        t("label.department"),
        tt("Competencies below target", "จำนวนสมรรถนะที่ต่ำกว่าเป้า"),
        tt("Weakest", "จุดอ่อนที่สุด"),
      ]);
      people.forEach((p) =>
        data.push([
          p.name,
          p.position ?? "-",
          p.jobRole,
          p.department ?? "-",
          p.belowCount,
          p.worstNameEn
            ? `${pick(lang, p.worstNameEn, p.worstNameTh)} (${formatGap(p.worstGap ?? 0)})`
            : "-",
        ]),
      );
    }

    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(`gap-analysis-${scope}-${stamp}.csv`, data);
    setNotice(tt("CSV downloaded", "ดาวน์โหลดไฟล์ CSV แล้ว"));
    void recordExportAction({
      scope,
      caption: scopeCaption,
      detail: `${rows.length} competencies · ${headcount} people`,
    });
  };

  const exportButton = (
    <Button onClick={exportCsv}>
      <Download size={16} /> {t("action.export")}
    </Button>
  );

  return (
    <div className={inTeamProfile ? undefined : "mx-auto max-w-[1200px] p-6 lg:p-10"}>
      {inTeamProfile ? null : (
        <PageHeading
          title={tt("Gap analysis report", "รายงานวิเคราะห์ช่องว่างสมรรถนะ")}
          subtitle={tt(
            "Manager score against the expected level from the competency map",
            "คะแนนจากหัวหน้าเทียบกับระดับที่คาดหวังตามผังสมรรถนะ",
          )}
          right={exportButton}
        />
      )}

      {/* --------------------------------------------------- scope switcher */}
      <div className="flex flex-wrap items-center gap-3">
        {scopes.length > 1 ? (
          <Tabs
            value={scope}
            onChange={(v: Scope) => go({ scope: v })}
            options={scopes.map((s) => ({ value: s, label: scopeLabel(s) }))}
          />
        ) : (
          <Pill tone="brand">{scopeLabel(scope)}</Pill>
        )}

        <Pill tone="neutral">
          <Users size={13} className="mr-1.5" />
          {headcount}{" "}
          {headcount === 1 ? tt("person", "คน") : tt("people", "คน")}
        </Pill>

        {scope === "company" ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select
              className="h-9 w-auto py-1.5 text-xs"
              value={departmentId ?? ALL}
              aria-label={t("label.department")}
              onChange={(e) =>
                go({
                  dept: e.target.value === ALL ? "" : e.target.value,
                  div: "",
                })
              }
            >
              <option value={ALL}>{tt("All departments", "ทุกฝ่าย")}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.employees})
                </option>
              ))}
            </Select>
            <Select
              className="h-9 w-auto py-1.5 text-xs"
              value={divisionId ?? ALL}
              aria-label={t("label.division")}
              onChange={(e) =>
                go({ div: e.target.value === ALL ? "" : e.target.value })
              }
            >
              <option value={ALL}>{tt("All divisions", "ทุกแผนก")}</option>
              {divisionChoices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
            {departmentId || divisionId ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => go({ dept: "", div: "" })}
              >
                {tt("Clear filter", "ล้างตัวกรอง")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {inTeamProfile ? <span className="ml-auto">{exportButton}</span> : null}
      </div>

      {notice ? (
        <p className="mt-3 text-xs font-medium text-brand" role="status">
          {notice}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <Card className="mt-6">
          <EmptyState
            title={tt(
              "No assessed competencies in scope",
              "ไม่มีสมรรถนะที่ประเมินในขอบเขตนี้",
            )}
            hint={tt(
              "Change the filter or pick another scope.",
              "เปลี่ยนตัวกรองหรือเลือกขอบเขตอื่น",
            )}
          />
        </Card>
      ) : (
        <>
          {/* ------------------------------- one tile per competency group */}
          <div
            className={cn(
              "mt-6 grid gap-4 sm:grid-cols-2",
              groupTiles.length >= 3 && "lg:grid-cols-3",
            )}
          >
            {groupTiles.map((g) => (
              <Card key={g.group} className="p-5">
                <p className="text-sm font-bold text-ink">{t(groupDictKey(g.group))}</p>
                {g.scored ? (
                  <>
                    <p className="mt-2 text-xs text-muted">{tt("On target", "ถึงเป้า")}</p>
                    <p className="text-3xl font-bold tabular-nums text-success">
                      {g.met}
                      <span className="text-sm font-medium text-muted">
                        {" "}
                        {single
                          ? tt(`of ${g.scored} competencies`, `จาก ${g.scored} ข้อ`)
                          : tt(`of ${g.scored} ratings`, `จาก ${g.scored} รายการ`)}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {tt("Below target", "ต่ำกว่าเป้า")}{" "}
                      <b className={g.below ? "text-accent" : "text-ink"}>{g.below}</b>
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-muted">{tt("Not rated yet", "ยังไม่มีคะแนน")}</p>
                )}
              </Card>
            ))}
          </div>

          {/* ------------------------------------------- score / people chart */}
          <Card className="mt-6">
            <CardHeader
              title={
                single
                  ? tt("Score in each competency", "คะแนนของแต่ละสมรรถนะ")
                  : tt("People against their expected level", "จำนวนคนเทียบกับระดับที่คาดหวัง")
              }
              subtitle={scopeCaption}
            />
            <div className="px-5 pb-5">
              {single ? (
                <GroupResults
                  rows={rows.map((r) => ({
                    id: r.competencyId,
                    name: nameOf(r, lang),
                    group: r.group,
                    expected: r.expectedMin,
                    score: r.score,
                  }))}
                />
              ) : (
                <PeopleBars rows={rows} />
              )}
            </div>
          </Card>

          {/* ------------------------------------------- strengths / shortfalls */}
          <Card className="mt-6">
            <CardHeader
              title={tt(
                "Team strengths and shortfalls",
                "จุดแข็งและจุดที่ต้องพัฒนาของทีม",
              )}
              subtitle={tt(
                "Generated from the manager scores in this scope",
                "สรุปจากคะแนนที่หัวหน้าประเมินในขอบเขตนี้",
              )}
            />
            <div className="px-5 pb-5">
              <p className="rounded-lg bg-brand-tint px-4 py-3 text-sm leading-relaxed text-ink">
                <Narrative
                  strongest={strongest}
                  weakest={weakest}
                  single={single}
                  scope={scope}
                />
              </p>

              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <ReadPanel
                  title={tt("Strongest at", "ทำได้ดีที่สุด")}
                  rows={strongest}
                  tone="success"
                  single={single}
                  emptyText={tt("No data", "ไม่มีข้อมูล")}
                  renderMeta={(r) =>
                    r.topName && !single
                      ? `${tt("top", "สูงสุด")}: ${r.topName} (${r.topScore})`
                      : ""
                  }
                />
                <ReadPanel
                  title={tt("Short on", "ยังขาดมากที่สุด")}
                  rows={weakest}
                  tone="danger"
                  single={single}
                  emptyText={tt("Nothing is below target", "ไม่มีข้อที่ต่ำกว่าเป้า")}
                  renderMeta={(r) => `${t("label.expected")} ${expectedText(r)}`}
                />
              </div>

              {people.length > 1 ? (
                <div className="mt-5">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
                    {tt("Who needs attention first", "ใครควรได้รับการดูแลก่อน")}
                  </p>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {people.slice(0, 4).map((p) => (
                      <li
                        key={p.employeeId}
                        className="flex items-center gap-2 rounded-lg border border-line/70 px-3 py-2"
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-line-2/60 text-[11px] font-bold text-white">
                          {initials(p.name)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-bold text-ink">
                            {p.name}
                          </span>
                          <span className="block truncate text-[11px] text-muted">
                            {p.worstNameEn
                              ? `${tt("weakest", "จุดอ่อน")}: ${pick(lang, p.worstNameEn, p.worstNameTh)} ${formatGap(p.worstGap ?? 0)}`
                              : (p.position ?? p.jobRole)}
                          </span>
                        </span>
                        <span
                          className={`shrink-0 text-xs font-bold tabular-nums ${
                            p.belowCount ? "text-accent" : "text-success"
                          }`}
                        >
                          {tt(`${p.belowCount} below target`, `ต่ำกว่าเป้า ${p.belowCount} ข้อ`)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {peopleTruncated ? (
                    <p className="mt-2 text-[11px] text-muted">
                      {tt(
                        `Ranked across all ${headcount} people in scope; the ${peopleLimit} with the most competencies below target are listed.`,
                        `จัดอันดับจากพนักงานทั้ง ${headcount} คนในขอบเขตนี้ และแสดง ${peopleLimit} รายที่มีข้อต่ำกว่าเป้ามากที่สุด`,
                      )}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Card>

          {/* ------------------------------------------------------ gap table */}
          <Card className="mt-6">
            <CardHeader
              title={tt("Gap table", "ตารางวิเคราะห์ช่องว่าง")}
              subtitle={tt("Click a column heading to sort — furthest below target first by default",
                "คลิกหัวตารางเพื่อจัดเรียง — ค่าเริ่มต้นเรียงข้อที่ต่ำกว่าเป้ามากที่สุดก่อน",
              )}
            />
            <ResponsiveTable className="px-4 pb-5" cardClassName="border-line">
              <table className="w-full min-w-[820px] xl:min-w-0 text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <SortTh
                      label={tt("Competency", "สมรรถนะ")}
                      active={sortKey === "competency"}
                      asc={sortAsc}
                      onClick={() => toggleSort("competency")}
                    />
                    {single ? (
                      <>
                        <th className="px-3 py-3 text-center font-normal">{t("mode.self")}</th>
                        <th className="px-3 py-3 text-center font-normal">{tt("Score", "คะแนน")}</th>
                      </>
                    ) : (
                      [1, 2, 3, 4].map((n) => (
                        <th key={n} className="px-2 py-3 text-center font-normal">
                          {tt(`Scored ${n}`, `ได้ ${n}`)}
                        </th>
                      ))
                    )}
                    <SortTh
                      label={t("label.expected")}
                      active={sortKey === "expected"}
                      asc={sortAsc}
                      align="center"
                      onClick={() => toggleSort("expected")}
                    />
                    <SortTh
                      label={single ? t("label.gap") : tt("Below target", "ต่ำกว่าเป้า")}
                      active={sortKey === "result"}
                      asc={sortAsc}
                      align="center"
                      onClick={() => toggleSort("result")}
                    />
                    {single ? (
                      <th className="px-3 py-3 font-normal">{tt("Verdict", "ผลการวิเคราะห์")}</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((r) => (
                    <tr key={r.competencyId} className="border-b border-line/60">
                      <td className="px-3 py-3">
                        <span className="block text-[13px] font-bold text-ink">
                          {nameOf(r, lang)}
                        </span>
                        <span className="block text-[11px] text-muted">
                          {t(groupDictKey(r.group))}
                        </span>
                      </td>
                      {single ? (
                        <>
                          <td className="px-3 py-3 text-center tabular-nums text-muted">{r.self ?? "—"}</td>
                          <td className="px-3 py-3 text-center font-bold tabular-nums text-ink">
                            {r.score ?? "—"}
                          </td>
                        </>
                      ) : (
                        r.levels.map((n, i) => (
                          <td
                            key={i}
                            className={cn(
                              "px-2 py-3 text-center tabular-nums",
                              n ? "font-bold text-ink" : "text-line-2",
                            )}
                          >
                            {n}
                          </td>
                        ))
                      )}
                      <td className="px-3 py-3 text-center text-muted tabular-nums">{expectedText(r)}</td>
                      {single ? (
                        <>
                          <td
                            className={cn(
                              "px-3 py-3 text-center font-bold tabular-nums",
                              r.score === null
                                ? "text-muted"
                                : r.score < r.expectedMin
                                  ? "text-accent"
                                  : "text-success",
                            )}
                          >
                            {r.score === null ? "—" : formatGap(r.score - r.expectedMin)}
                          </td>
                          <td className="px-3 py-3">
                            {r.score === null ? (
                              <span className="text-muted">—</span>
                            ) : (
                              <VerdictPill verdict={verdictFor(r.score - r.expectedMin)} />
                            )}
                          </td>
                        </>
                      ) : (
                        <td className="px-3 py-3 text-center tabular-nums text-ink">
                          {r.scoredCount ? (
                            <>
                              <b className={r.belowCount ? "text-accent" : "text-success"}>{r.belowCount}</b>
                              <span className="text-muted">
                                {" "}
                                {tt(`of ${r.scoredCount}`, `จาก ${r.scoredCount} คน`)}
                              </span>
                            </>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTable>
          </Card>
        </>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        {scopes.includes("me") ? (
          <Button variant="outline" onClick={() => router.push("/dashboard")}>
            {tt("Back to dashboard", "กลับสู่แดชบอร์ด")}
          </Button>
        ) : null}
        {canSeeTeam && !inTeamProfile ? (
          <Button variant="outline" onClick={() => router.push("/team-profile")}>
            {t("nav.teamProfile")}
          </Button>
        ) : null}
        {canWorkIdp ? (
          <Button variant="outline" onClick={() => router.push("/idp")}>
            {tt("Open development plan", "เปิดแผนพัฒนา")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- pieces */

function SortTh({
  label,
  active,
  asc,
  align = "left",
  onClick,
}: {
  label: string;
  active: boolean;
  asc: boolean;
  align?: "left" | "center";
  onClick: () => void;
}) {
  return (
    <th className={`px-3 py-3 font-normal ${align === "center" ? "text-center" : ""}`}>
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1 transition-colors hover:text-ink ${
          active ? "font-bold text-ink" : ""
        }`}
      >
        {label}
        {active ? (
          asc ? (
            <ArrowUp size={12} />
          ) : (
            <ArrowDown size={12} />
          )
        ) : null}
      </button>
    </th>
  );
}

function ReadPanel({
  title,
  rows,
  tone,
  single,
  emptyText,
  renderMeta,
}: {
  title: string;
  rows: AggRow[];
  tone: "success" | "danger";
  single: boolean;
  emptyText: string;
  renderMeta: (r: AggRow) => string;
}) {
  const { tt, lang } = useT();
  return (
    <div className="rounded-lg border border-line/70 p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-muted">
        {title}
      </p>
      <ul className="space-y-2.5">
        {rows.map((r) => (
          <li key={r.competencyId} className="flex items-center gap-2">
            <span
              className={`size-2 shrink-0 rounded-full ${
                tone === "success" ? "bg-success" : "bg-accent"
              }`}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-ink">
                {nameOf(r, lang)}
              </span>
              <span className="block truncate text-[11px] text-muted">
                {renderMeta(r)}
              </span>
            </span>
            <span
              className={`shrink-0 text-xs font-bold tabular-nums ${
                tone === "success" ? "text-success" : "text-accent"
              }`}
            >
              {single
                ? formatGap((r.score ?? 0) - r.expectedMin)
                : tone === "success"
                  ? tt(
                      `${r.scoredCount - r.belowCount} of ${r.scoredCount} on target`,
                      `ถึงเป้า ${r.scoredCount - r.belowCount} จาก ${r.scoredCount} คน`,
                    )
                  : tt(
                      `${r.belowCount} of ${r.scoredCount} below`,
                      `ต่ำกว่าเป้า ${r.belowCount} จาก ${r.scoredCount} คน`,
                    )}
            </span>
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="py-4 text-center text-xs text-muted">{emptyText}</li>
        ) : null}
      </ul>
    </div>
  );
}

/** The short generated read the requirement pack asks for. */
function Narrative({
  strongest,
  weakest,
  single,
  scope,
}: {
  strongest: AggRow[];
  weakest: AggRow[];
  single: boolean;
  scope: Scope;
}) {
  const { tt, lang } = useT();
  const best = strongest[0];
  const worst = weakest[0];
  if (!best && !worst) {
    return <>{tt("Not enough data yet.", "ข้อมูลยังไม่เพียงพอ")}</>;
  }

  const who =
    scope === "me"
      ? tt("You are", "คุณ")
      : scope === "team"
        ? tt("The team is", "ทีมนี้")
        : tt("The company is", "ทั้งบริษัท");

  const detailEn = (r: AggRow, good: boolean) =>
    single
      ? `scored ${r.score}, expected ${r.expectedMin}`
      : good
        ? `${r.scoredCount - r.belowCount} of ${r.scoredCount} people on target`
        : `${r.belowCount} of ${r.scoredCount} people below target`;
  const detailTh = (r: AggRow, good: boolean) =>
    single
      ? `ได้ ${r.score} คาดหวัง ${r.expectedMin}`
      : good
        ? `ถึงเป้า ${r.scoredCount - r.belowCount} จาก ${r.scoredCount} คน`
        : `ต่ำกว่าเป้า ${r.belowCount} จาก ${r.scoredCount} คน`;

  const en = [
    best ? `${who} strongest at ${nameOf(best, lang)} (${detailEn(best, true)}).` : "",
    worst
      ? `The one to develop first is ${nameOf(worst, lang)} (${detailEn(worst, false)}).`
      : "Nothing is below target.",
  ];
  const th = [
    best ? `${who}ทำได้ดีที่สุดในสมรรถนะ ${nameOf(best, lang)} (${detailTh(best, true)})` : "",
    worst
      ? `สมรรถนะที่ควรพัฒนาก่อนคือ ${nameOf(worst, lang)} (${detailTh(worst, false)})`
      : "ไม่มีข้อที่ต่ำกว่าเป้า",
  ];

  return <>{tt(en.filter(Boolean).join(" "), th.filter(Boolean).join(" "))}</>;
}
