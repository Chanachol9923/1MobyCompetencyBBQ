"use client";

import { Fragment, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarClock,
  BellRing,
  Check,
  ChevronRight,
  ClipboardList,
  Info,
  Loader2,
  Download,
  Gift,
  Megaphone,
  ScrollText,
  UserCog,
  Users,
} from "lucide-react";
import { Card, CardHeader, Modal, PageHeading, Pill, Progress } from "@/components/ui";
import { Donut, DonutLegend, type DonutSlice } from "@/components/charts";
import {
  IconAction,
  InfoTip,
  SearchInput,
  TableWrap,
  Td,
  Th,
  formatDate,
  saveCsv,
} from "@/components/admin/shared";
import { ResultBanner } from "@/components/admin/rbac-shared";
import type {
  ActionResult,
  AdminOverviewData,
  OverviewEmployeeRow,
} from "@/components/admin/content-types";
import { exportOrgSkillsCsv, remindEmployee } from "@/server/admin-content";
import { groupDictKey, type GroupTally } from "@/components/profile/gap";
import { PERMISSIONS } from "@/lib/permissions";
import { usePermission } from "@/lib/viewer";
import { useT } from "@/lib/i18n";
import { actionLabel, actorLabel } from "@/lib/activity-labels";
import { cn, formatNumber } from "@/lib/utils";

const DONUT_COLORS = ["#faa21b", "#006bff", "#f05123", "#00b916", "#7a5af8", "#0b1b3f"];

/**
 * The administrator's overview.
 *
 * Every figure here is derived on the server in a handful of queries: the
 * submission counts are `Assessment` rows in the open cycle, the donut is a real
 * headcount per department, and each person's results and phase come from
 * their career role's expected levels crossed with this cycle's scores — which
 * is why somebody whose role is assessed on nine competencies and has six scored
 * reads 67%, not "6".
 */
export function AdminOverviewScreen({ data }: { data: AdminOverviewData }) {
  const { t, tt, lang, lv } = useT();
  const { can } = usePermission();
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<OverviewEmployeeRow | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [busy, startTransition] = useTransition();
  /** the row whose reminder is on its way, and the rows reminded since the page opened */
  const [sending, setSending] = useState<string | null>(null);
  const [reminded, setReminded] = useState<Set<string>>(() => new Set());

  const { cycle, counts, departments, employees, activity } = data;

  const canExport = can(PERMISSIONS.EXPORT_EMPLOYEE_LIST);
  const canRemind = can(PERMISSIONS.MANAGE_CYCLE);

  const MANAGEMENT_TILES = [
    {
      href: "/admin/employee",
      label: t("nav.staffRecords"),
      hint: tt("People, org chart, career roles", "พนักงาน ผังองค์กร บทบาทสายอาชีพ"),
      icon: Users,
      requires: PERMISSIONS.MANAGE_USERS,
    },
    {
      href: "/admin/employee/accounts",
      label: t("nav.accounts"),
      hint: tt("Logins, activation links, roles", "บัญชีเข้าใช้ ลิงก์เปิดใช้งาน บทบาท"),
      icon: UserCog,
      requires: PERMISSIONS.MANAGE_USERS,
    },
    {
      href: "/admin/assessment",
      label: t("nav.assessment"),
      hint: tt("Cycles, expected levels", "รอบประเมิน ระดับที่คาดหวัง"),
      icon: ClipboardList,
      requires: PERMISSIONS.MANAGE_CYCLE,
    },
    {
      href: "/admin/lms",
      label: t("nav.lms"),
      hint: tt("Courses and chapters", "หลักสูตรและบทเรียน"),
      icon: BookOpen,
      requires: PERMISSIONS.MANAGE_LMS,
    },
    {
      href: "/admin/reward",
      label: t("nav.reward"),
      hint: tt("Rewards, badges and certificates", "ของรางวัล เหรียญตรา และใบรับรอง"),
      icon: Gift,
      requires: PERMISSIONS.MANAGE_REWARDS,
    },
    {
      href: "/admin/announcement",
      label: t("nav.announcements"),
      hint: tt("Write, schedule, publish", "เขียน ตั้งเวลา เผยแพร่"),
      icon: Megaphone,
      requires: PERMISSIONS.SEND_ANNOUNCEMENTS,
    },
    {
      href: "/admin/audit",
      label: t("nav.auditLog"),
      hint: tt("Every change, who and when", "ทุกการเปลี่ยนแปลง ใครทำ เมื่อไร"),
      icon: ScrollText,
      requires: PERMISSIONS.VIEW_AUDIT_LOG,
    },
  ].filter((tile) => can(tile.requires));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((p) =>
      [
        p.name,
        p.positionName ?? "",
        p.jobRoleName,
        p.departmentName ?? "",
        p.employeeCode,
      ].some((v) => v.toLowerCase().includes(q)),
    );
  }, [employees, query]);

  const slices: DonutSlice[] = departments.map((d, i) => ({
    name: d.name,
    value: d.headcount,
    color: DONUT_COLORS[i % DONUT_COLORS.length]!,
  }));

  /** How far through the cycle window today is, 0-100. */
  const elapsed = useMemo(() => {
    if (!cycle) return 0;
    const start = new Date(`${cycle.startsAt}T00:00:00`).getTime();
    const end = new Date(`${cycle.endsAt}T00:00:00`).getTime();
    if (end <= start) return 100;
    return Math.max(0, Math.min(100, ((Date.now() - start) / (end - start)) * 100));
  }, [cycle]);

  const statusLabel = (s: "complete" | "on-track" | "follow-up") =>
    s === "complete"
      ? t("label.complete")
      : s === "on-track"
        ? t("status.onTrack")
        : t("status.needsFollowUp");

  function exportOrg() {
    startTransition(async () => {
      const res = await exportOrgSkillsCsv();
      if (!res.ok) {
        setResult({ ok: false, error: res.error });
        return;
      }
      saveCsv(
        `1moby-org-skills-${new Date().toISOString().slice(0, 10)}.csv`,
        res.csv,
      );
      setResult({
        ok: true,
        message: {
          en: `Exported ${res.rows} employees as CSV.`,
          th: `ส่งออกข้อมูลพนักงาน ${res.rows} คนเป็น CSV แล้ว`,
        },
      });
    });
  }

  function remind(p: OverviewEmployeeRow) {
    setSending(p.id);
    startTransition(async () => {
      const res = await remindEmployee({ employeeId: p.id });
      setSending(null);
      if (res.ok) setReminded((had) => new Set(had).add(p.id));
      setResult(res);
    });
  }

  return (
    <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
      <PageHeading
        title={tt("Admin overview", "ภาพรวมผู้ดูแลระบบ")}
        subtitle={tt(
          "How the assessment cycle is going, and where everyone stands.",
          "ความคืบหน้าของรอบประเมิน และสถานะของพนักงานทุกคน",
        )}
      />

      <ResultBanner result={result} onDismiss={() => setResult(null)} />

      {/* -------------------------------------------- cycle + org chart */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand">
                <CalendarClock size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold tracking-tight text-ink">
                  {cycle
                    ? tt(
                        `${cycle.nameEn} — assessment cycle monitoring`,
                        `การติดตามรอบการประเมิน ${cycle.nameTh}`,
                      )
                    : tt("No assessment cycle yet", "ยังไม่มีรอบการประเมิน")}
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  {cycle
                    ? `${formatDate(cycle.startsAt)} → ${formatDate(cycle.endsAt)}`
                    : tt(
                        "Create one on the Assessment screen.",
                        "สร้างได้ที่หน้าจัดการการประเมิน",
                      )}
                </p>
              </div>
            </div>
            {cycle ? (
              <div className="text-right">
                <p className="text-sm font-bold text-ink">
                  {tt("Time remaining", "เวลาที่เหลือ")}
                </p>
                <p className="text-xl font-bold text-brand">
                  {tt(`${cycle.daysRemaining} Days`, `${cycle.daysRemaining} วัน`)}
                </p>
              </div>
            ) : null}
          </div>

          {cycle ? (
            <div className="mt-6">
              <Progress value={elapsed} tone={elapsed >= 90 ? "amber" : "brand"} />
              <div className="mt-2 flex justify-between text-[11px] font-medium text-muted">
                <span>{tt("Opened", "เปิดรอบ")} {formatDate(cycle.startsAt)}</span>
                <span className="text-brand">
                  {tt(`${Math.round(elapsed)}% elapsed`, `ผ่านไป ${Math.round(elapsed)}%`)}
                </span>
                <span>{tt("Closes", "ปิดรอบ")} {formatDate(cycle.endsAt)}</span>
              </div>
            </div>
          ) : null}

          {/* mini stats */}
          <div className="mt-7 grid gap-4 sm:grid-cols-3">
            {[
              {
                label: tt("Self assessments in", "ประเมินตนเองที่ส่งแล้ว"),
                value: `${counts.selfSubmitted} / ${counts.assessable}`,
                tone: "text-brand",
              },
              {
                label: tt("Supervisor reviews in", "หัวหน้าประเมินที่ส่งแล้ว"),
                value: `${counts.supervisorSubmitted} / ${counts.assessable}`,
                tone: "text-amber",
              },
              {
                label: tt("LMS certificates issued", "ใบรับรองที่ออกแล้ว"),
                value: formatNumber(counts.certificates),
                tone: "text-success",
              },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-line/70 px-4 py-3 text-center"
              >
                <p className="text-sm font-bold text-ink">{s.label}</p>
                <p className={cn("mt-1 text-lg font-bold", s.tone)}>{s.value}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-center text-base font-bold text-ink">
            {tt("Organization structure", "โครงสร้างองค์กร")}
          </h3>
          <div className="mt-3 grid place-items-center">
            <Donut
              data={slices}
              total={counts.headcount}
              totalLabel={tt("Total staff", "พนักงานทั้งหมด")}
              size={190}
            />
          </div>
          <div className="mt-5">
            <DonutLegend data={slices} />
          </div>
        </Card>
      </div>

      {/* --------------------------------------------- management center */}
      {MANAGEMENT_TILES.length ? (
        <div
          className="mt-5 rounded-xl p-6"
          style={{
            backgroundImage:
              "linear-gradient(100deg, #006bff 0%, #6f9ede 48%, #f2bd6e 100%)",
          }}
        >
          <h3 className="text-base font-bold text-white">
            {tt("Management center", "ศูนย์จัดการระบบ")}
          </h3>
          <p className="mt-1 text-xs text-white/80">
            {tt(
              "Only the sections your role can actually administer are shown.",
              "แสดงเฉพาะส่วนที่บทบาทของคุณมีสิทธิ์จัดการเท่านั้น",
            )}
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {MANAGEMENT_TILES.map((tile) => {
              const Icon = tile.icon;
              return (
                <Link
                  key={tile.href}
                  href={tile.href}
                  className="flex items-center gap-3 rounded-xl border border-white/30 bg-white/15 px-4 py-4 text-left backdrop-blur-sm transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white max-lg:min-h-11"
                >
                  <Icon size={20} className="shrink-0 text-white" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-white">
                      {tile.label}
                    </span>
                    <span className="block text-xs text-white/80">
                      {tile.hint}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* ---------------------------------------------- users + activity */}
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <h3 className="text-2xl font-bold text-ink">
              {tt("All staff", "พนักงานทั้งหมด")}{" "}
              <span className="text-base font-medium text-muted">
                ({counts.headcount})
              </span>
            </h3>
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder={t("admin.searchEmployee")}
              className="w-full sm:w-64"
            />
          </div>
          <TableWrap scroll>
            {/* fixed columns, so a long name or department shortens instead of pushing the table sideways */}
            <table className="w-full table-fixed border-collapse">
              <thead>
                <tr className="border-y border-line/70 bg-white">
                  <Th>{t("label.employee")}</Th>
                  <Th className="w-[19%]">
                    {tt("Progress", "ความคืบหน้า")}
                    <InfoTip
                      align="left"
                      text={tt(
                        "How much of this person's supervisor review is done in the current cycle: the share of the competencies they are assessed on that the supervisor has scored. Self-assessment scores are not counted here.",
                        "หัวหน้าประเมินคนนี้ในรอบปัจจุบันไปแล้วกี่เปอร์เซ็นต์ คิดจากสมรรถนะที่ต้องประเมินทั้งหมด ว่าหัวหน้าให้คะแนนแล้วกี่ข้อ ไม่นับคะแนนประเมินตนเอง",
                      )}
                    />
                  </Th>
                  <Th className="w-[176px]">
                    {tt("On target", "ถึงเป้า")}
                    <InfoTip
                      text={tt(
                        "How many competencies the supervisor scored at or above the expected level, counted separately for Core, Functional and Managerial. Self-assessment scores are not counted; a category shows — until the supervisor has scored it.",
                        "จำนวนสมรรถนะที่หัวหน้าให้คะแนนถึงระดับที่คาดหวังหรือสูงกว่า นับแยกเป็นด้านหลัก ด้านสายงาน และด้านการบริหาร ไม่นับคะแนนประเมินตนเอง ด้านที่หัวหน้ายังไม่ประเมินจะแสดง —",
                      )}
                    />
                  </Th>
                  <Th className="w-[96px] text-right">{t("label.actions")}</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="border-b border-line/60 last:border-0">
                    <Td>
                      <div className="flex items-center gap-3">
                        <span className="size-8 shrink-0 rounded-full bg-line-2/60" />
                        <span className="min-w-0">
                          <span className="block truncate font-bold" title={p.name}>{p.name}</span>
                          <span className="block truncate text-[10px] text-muted">
                            {p.jobRoleName}
                            {p.positionName ? ` · ${p.positionName}` : ""}
                          </span>
                          {p.departmentName ? (
                            <span className="block truncate text-[10px] text-muted">{p.departmentName}</span>
                          ) : null}
                        </span>
                      </div>
                    </Td>
                    <Td>
                      <Progress
                        value={p.phase}
                        showLabel
                        tone={p.phase >= 100 ? "success" : "brand"}
                      />
                    </Td>
                    <Td>
                      <GroupCounts groups={p.groups} />
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1.5">
                        <IconAction
                          title={tt("View details", "ดูรายละเอียด")}
                          aria-label={`${tt("View details of", "ดูรายละเอียดของ")} ${p.name}`}
                          onClick={() => setDetail(p)}
                        >
                          <Info size={16} />
                        </IconAction>
                        {canRemind ? (
                          p.selfSubmitted ? (
                            // nothing to remind: say so instead of a dead button
                            <span
                              title={tt("Self assessment already submitted", "ส่งการประเมินตนเองแล้ว")}
                              aria-label={`${p.name}: ${tt("self assessment already submitted", "ส่งการประเมินตนเองแล้ว")}`}
                              className="grid size-8 place-items-center rounded-lg text-success max-lg:size-11"
                            >
                              <Check size={16} strokeWidth={2.5} />
                            </span>
                          ) : (
                            <IconAction
                              tone="brand"
                              disabled={busy}
                              title={
                                reminded.has(p.id)
                                  ? tt("Reminder sent. Press to send again", "ส่งการเตือนแล้ว กดเพื่อส่งอีกครั้ง")
                                  : tt("Remind them to do their self assessment (in the app's bell)", "เตือนให้ทำการประเมินตนเอง (ส่งเข้ากระดิ่งในระบบ)")
                              }
                              aria-label={`${t("action.sendReminder")}: ${p.name}`}
                              onClick={() => remind(p)}
                              className={cn(
                                "disabled:cursor-wait disabled:opacity-60",
                                reminded.has(p.id) && "border-success/40 bg-success/10 text-success hover:bg-success/15",
                              )}
                            >
                              {sending === p.id ? (
                                <Loader2 size={16} className="animate-spin" />
                              ) : reminded.has(p.id) ? (
                                <Check size={16} strokeWidth={2.5} />
                              ) : (
                                <BellRing size={16} />
                              )}
                            </IconAction>
                          )
                        ) : null}
                      </div>
                    </Td>
                  </tr>
                ))}
                {filtered.length === 0 ? (
                  <tr>
                    <Td colSpan={4} className="py-8 text-center text-muted">
                      {t("admin.noMatch")}
                    </Td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </TableWrap>
          {canExport ? (
            <div className="flex justify-center border-t border-line/70 p-5">
              <button
                type="button"
                onClick={exportOrg}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-xs font-bold text-ink transition-colors hover:bg-surface disabled:opacity-45 max-lg:min-h-11"
              >
                <Download size={14} className="text-brand" />
                {tt("Export organisation skills (CSV)",
                  "ส่งออกข้อมูลสมรรถนะทั้งองค์กร (CSV)",
                )}
              </button>
            </div>
          ) : null}
        </Card>

        {/* as tall as the staff list beside it; the feed scrolls inside */}
        <div className="relative min-h-[420px]">
          <Card className="flex flex-col p-5 max-lg:max-h-[520px] lg:absolute lg:inset-0">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className="relative grid size-2.5 place-items-center">
                  <span className="absolute size-2.5 animate-ping rounded-full bg-brand/40" />
                  <span className="relative size-2 rounded-full bg-brand" />
                </span>
                <h3 className="text-base font-bold text-ink">{tt("Live activity", "กิจกรรมล่าสุด")}</h3>
              </span>
              <Link
                href="/admin/audit"
                className="inline-flex items-center gap-0.5 text-xs font-bold text-brand hover:underline"
              >
                {t("action.seeAll")}
                <ChevronRight size={13} />
              </Link>
            </div>
            <ol className="scroll-thin -mx-5 mt-3 min-h-0 flex-1 overflow-y-auto px-5">
              {activity.map((entry, i) => {
                const day = dayHeading(entry.createdAt, lang);
                const showDay = i === 0 || dayHeading(activity[i - 1].createdAt, lang) !== day;
                return (
                  <Fragment key={entry.id}>
                    {showDay ? (
                      <li className="sticky top-0 z-10 bg-white pb-1.5 pt-2 text-[11px] font-bold uppercase tracking-wide text-muted">
                        {day}
                      </li>
                    ) : null}
                    <li className="relative flex gap-3 pb-3 pl-1">
                      <span className="relative mt-1 grid size-6 shrink-0 place-items-center rounded-full bg-brand-tint text-brand">
                        <ClipboardList size={12} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-ink">
                          <b>{actorLabel(entry.actorLabel, lang)}</b>{" "}
                          <span className="text-muted">{actionLabel(entry.action, lang)}</span>
                        </span>
                        {entry.targetLabel ? (
                          <span className="block truncate text-[11px] text-ink/80">{entry.targetLabel}</span>
                        ) : null}
                        <span suppressHydrationWarning className="block text-[10px] text-line-2">{timeAgo(entry.createdAt, lang)}</span>
                      </span>
                    </li>
                  </Fragment>
                );
              })}
              {activity.length === 0 ? (
                <li className="py-6 text-center text-xs text-muted">{tt("No activity yet", "ยังไม่มีกิจกรรม")}</li>
              ) : null}
            </ol>
          </Card>
        </div>
      </div>

      {/* --------------------------------------------- department details */}
      <Card className="mt-5">
        <CardHeader
          title={
            <span className="text-2xl">
              {tt("Department details", "รายละเอียดฝ่าย")}
            </span>
          }
          subtitle={tt(
            "“Assessed” counts people whose whole competency set has a score this cycle.",
            "“ประเมินแล้ว” นับพนักงานที่มีคะแนนครบทุกสมรรถนะในรอบนี้",
          )}
        />
        <TableWrap>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-y border-line/70">
                <Th>{t("label.department")}</Th>
                <Th>{t("label.employee")}</Th>
                <Th>{tt("Assessed", "ประเมินแล้ว")}</Th>
                <Th className="w-[30%]">{t("label.progress")} (%)</Th>
                <Th className="text-right">{t("label.status")}</Th>
              </tr>
            </thead>
            <tbody>
              {departments.map((d) => (
                <tr key={d.id} className="border-b border-line/60 last:border-0">
                  <Td className="font-bold">{d.name}</Td>
                  <Td className="font-bold">{formatNumber(d.headcount)}</Td>
                  <Td className="font-bold">
                    {d.assessed}/{d.assessable}
                  </Td>
                  <Td>
                    <Progress
                      value={d.progress}
                      showLabel
                      tone={d.progress >= 100 ? "success" : "brand"}
                    />
                  </Td>
                  <Td>
                    <div className="flex justify-end">
                      <Pill
                        tone={
                          d.status === "complete"
                            ? "success"
                            : d.status === "on-track"
                              ? "brand"
                              : "danger"
                        }
                      >
                        {statusLabel(d.status)}
                      </Pill>
                    </div>
                  </Td>
                </tr>
              ))}
              {departments.length === 0 ? (
                <tr>
                  <Td colSpan={5} className="py-8 text-center text-muted">
                    {tt("No departments yet.", "ยังไม่มีฝ่ายในระบบ")}
                  </Td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      {/* --------------------------------------------------------- modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.name ?? ""}
        subtitle={
          detail
            ? `${detail.positionName ?? detail.jobRoleName} · ${lv(detail.level)}`
            : undefined
        }
      >
        {detail ? (
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {(
              [
                [t("label.employeeId"), detail.employeeCode],
                [t("label.email"), detail.email],
                [t("label.role"), detail.jobRoleName],
                [t("label.businessUnit"), detail.businessUnit ?? "—"],
                [t("label.department"), detail.departmentName ?? "—"],
                [t("label.division"), detail.divisionName ?? "—"],
                [t("label.reportTo"), detail.managerName ?? "—"],
                ...detail.groups.map((g) => [
                  tt(`${t(groupDictKey(g.group))} on target`, `สมรรถนะ${t(groupDictKey(g.group))}ที่ถึงเป้า`),
                  g.scored
                    ? tt(`${g.met} of ${g.total}`, `${g.met} จาก ${g.total} ข้อ`)
                    : "—",
                ]),
                [
                  tt("Assessment phase", "ความคืบหน้าการประเมิน"),
                  tt(
                    `${detail.phase}% of ${detail.assessedCount} competencies`,
                    `${detail.phase}% จาก ${detail.assessedCount} สมรรถนะ`,
                  ),
                ],
                [t("label.points"), formatNumber(detail.points)],
                [
                  tt("Submitted", "การส่ง"),
                  [
                    detail.selfSubmitted ? t("mode.self") : null,
                    detail.supervisorSubmitted ? t("mode.supervisor") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || tt("Nothing yet", "ยังไม่ส่ง"),
                ],
                [t("label.remark"), detail.remark || "—"],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k}>
                <p className="text-[11px] uppercase tracking-wide text-muted">{k}</p>
                <p className="text-sm font-medium text-ink">{v}</p>
              </div>
            ))}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------ feed times */

const BANGKOK = "Asia/Bangkok";

/** "Today", "Yesterday", else the date — the feed's group headings. */
function dayHeading(iso: string, lang: string) {
  const key = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: BANGKOK });
  const at = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (key(at) === key(today)) return lang === "th" ? "วันนี้" : "Today";
  if (key(at) === key(yesterday)) return lang === "th" ? "เมื่อวาน" : "Yesterday";
  return at.toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: BANGKOK,
  });
}

/** "5 min ago" for recent rows, the clock time for older ones. */
function timeAgo(iso: string, lang: string) {
  const mins = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  const th = lang === "th";
  if (mins < 1) return th ? "เมื่อสักครู่" : "just now";
  if (mins < 60) return th ? `${mins} นาทีที่แล้ว` : `${mins} min ago`;
  if (mins < 12 * 60) {
    const h = Math.floor(mins / 60);
    return th ? `${h} ชั่วโมงที่แล้ว` : `${h} h ago`;
  }
  return new Date(iso).toLocaleTimeString(th ? "th-TH" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: BANGKOK });
}

const GROUP_SHORT: Record<GroupTally["group"], { en: string; th: string }> = {
  CORE: { en: "Core", th: "หลัก" },
  FUNCTIONAL: { en: "Functional", th: "สายงาน" },
  MANAGERIAL: { en: "Managerial", th: "บริหาร" },
};

/** On-target counts, one line per competency group. */
function GroupCounts({ groups }: { groups: GroupTally[] }) {
  const { tt } = useT();
  if (!groups.length) return <span className="text-muted">—</span>;
  // one grid for the three lines, so the names and the counts each line up
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 text-[11px] leading-[1.35]">
      {groups.map((g) => (
        <Fragment key={g.group}>
          <dt className="truncate text-muted">{tt(GROUP_SHORT[g.group].en, GROUP_SHORT[g.group].th)}</dt>
          <dd
            className={cn(
              "min-w-[2.4rem] text-right font-bold tabular-nums",
              !g.scored ? "text-muted" : g.met === g.scored ? "text-success" : "text-ink",
            )}
          >
            {g.scored ? `${g.met}/${g.total}` : "—"}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}
