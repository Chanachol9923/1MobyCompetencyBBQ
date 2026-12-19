"use client";

import { readDesign, randomDesign, type BadgeDesign } from "@/lib/badge-design";
import { BadgeArt } from "@/components/profile/BadgeArt";
import { BadgeDesigner } from "@/components/admin/BadgeDesigner";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  Flame,
  Infinity as InfinityIcon,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  Pill,
  Select,
  Textarea,
} from "@/components/ui";
import { Locked, Step } from "@/components/ui/steps";
import {
  IconAction,
  SearchInput,
  Toggle,
  formatDateTime,
} from "@/components/admin/shared";
import type {
  ActionResult,
  AdminBadgeRow,
  BadgeAdminData,
} from "@/components/admin/content-types";
import {
  createBadge,
  deleteBadge,
  grantBadge,
  revokeBadge,
  setBadgeActive,
  updateBadge,
} from "@/server/admin-content";
import { undoable, useUndo } from "@/lib/undo";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { twin } from "@/components/ui/TranslateOffer";
import { BADGE_ICONS, badgeIcon } from "@/components/profile/BadgeMedal";

const SOURCES = [
  { value: "manual", en: "Granted by hand", th: "มอบด้วยตนเอง" },
  { value: "courses", en: "Courses completed", th: "จำนวนหลักสูตรที่เรียนจบ" },
  { value: "certificates", en: "Certificates earned", th: "จำนวนใบรับรองที่ได้รับ" },
  { value: "assessments", en: "Self assessments submitted", th: "จำนวนการประเมินตนเองที่ส่ง" },
  { value: "paths", en: "Learning paths finished", th: "จำนวนเส้นทางการเรียนรู้ที่จบ" },
  { value: "streak", en: "Days in a row on the learning streak", th: "จำนวนวันที่เติมไฟต่อเนื่อง" },
] as const;

type SourceKey = (typeof SOURCES)[number]["value"];

const TONES = [
  { value: "from-[#2f6bff] to-[#0052cc]", en: "Blue", th: "น้ำเงิน" },
  { value: "from-[#00a35a] to-[#006bff]", en: "Sea", th: "ทะเล" },
  { value: "from-[#00a814] to-[#057a3c]", en: "Green", th: "เขียว" },
  { value: "from-[#e09400] to-[#b86a00]", en: "Gold", th: "ทอง" },
  { value: "from-[#f59300] to-[#e8410f]", en: "Orange", th: "ส้ม" },
  { value: "from-[#ff7a1a] to-[#d81f4a]", en: "Flame", th: "เปลวไฟ" },
  { value: "from-[#e8487f] to-[#a82a6b]", en: "Pink", th: "ชมพู" },
  { value: "from-[#7a5af8] to-[#4a2fc0]", en: "Violet", th: "ม่วง" },
  { value: "from-[#0a9aa8] to-[#0b5f8a]", en: "Teal", th: "เขียวน้ำทะเล" },
  { value: "from-[#0b1b3f] to-[#006bff]", en: "Night", th: "ราตรี" },
] as const;

type Draft = {
  nameEn: string;
  nameTh: string;
  requirementEn: string;
  requirementTh: string;
  points: string;
  source: SourceKey;
  target: string;
  tone: string;
  /** a name in BADGE_ICONS; "" is the badge's own picture */
  icon: string;
  /** put together from a base, a ribbon and an icon; null keeps the plain medal */
  design: BadgeDesign | null;
  perCycle: boolean;
};

const emptyDraft = (): Draft => ({
  nameEn: "",
  nameTh: "",
  requirementEn: "",
  requirementTh: "",
  points: "50",
  source: "manual",
  target: "1",
  tone: TONES[0].value,
  icon: "",
  design: null,
  perCycle: false,
});

/** people whose record names no department are listed under this */
const NO_DEPARTMENT = "-";

/**
 * Badges, as a part of managing rewards.
 *
 * A badge is either *granted by hand* or *measured*. A measured badge names a
 * counter and a target and unlocks itself the moment the person's real figures
 * reach it — this screen cannot grant one of those, because nothing here should
 * be able to fake a course somebody has not finished. Granting a badge that
 * carries points also moves the points, in the same transaction.
 */
export function BadgesPanel({
  data,
  paying,
  onResult: setResult,
}: {
  data: BadgeAdminData;
  /** whether badges pay their points at the moment */
  paying: { badge: boolean; selfAssessment: boolean };
  onResult: (r: ActionResult | null) => void;
}) {
  const { t, tt, lang } = useT();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AdminBadgeRow | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [holders, setHolders] = useState<AdminBadgeRow | null>(null);
  const [grantTo, setGrantTo] = useState("");
  const [grantFrom, setGrantFrom] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<AdminBadgeRow | null>(null);
  const [busy, startTransition] = useTransition();

  const { badges, employees, cycleKey } = data;

  const name = (b: { nameEn: string; nameTh: string | null }) =>
    lang === "th" ? (b.nameTh ?? b.nameEn) : b.nameEn;

  const requirement = (b: AdminBadgeRow) =>
    (lang === "th" ? (b.requirementTh ?? b.requirementEn) : b.requirementEn) ?? "";

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return badges;
    return badges.filter((b) =>
      `${b.nameEn} ${b.nameTh ?? ""} ${b.requirementEn ?? ""} ${b.key}`
        .toLowerCase()
        .includes(q),
    );
  }, [badges, query]);

  // the live badge row behind the holders modal, so it refreshes after a grant
  const holdersRow = holders
    ? (badges.find((b) => b.id === holders.id) ?? holders)
    : null;

  const grantable = useMemo(() => {
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
    if (!holdersRow) return [...employees].sort(byName);
    const taken = new Set(
      holdersRow.holders
        .filter((h) => !holdersRow.perCycle || h.cycleKey === cycleKey)
        .map((h) => h.employeeId),
    );
    return employees.filter((e) => !taken.has(e.id)).sort(byName);
  }, [employees, holdersRow, cycleKey]);

  const { hold, held } = useUndo();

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

  function openAdd() {
    setDraft(emptyDraft());
    setEditing(null);
    setOpen(true);
  }

  function openEdit(b: AdminBadgeRow) {
    setDraft({
      nameEn: b.nameEn,
      nameTh: b.nameTh ?? "",
      requirementEn: b.requirementEn ?? "",
      requirementTh: b.requirementTh ?? "",
      points: String(b.points),
      source: (SOURCES.find((s) => s.value === b.source)?.value ??
        "manual") as SourceKey,
      target: String(b.target ?? 1),
      tone: b.tone ?? TONES[0].value,
      icon: b.icon ?? "",
      design: readDesign(b.design),
      perCycle: b.perCycle,
    });
    setEditing(b);
    setOpen(true);
  }

  function save() {
    const payload = {
      nameEn: draft.nameEn,
      nameTh: draft.nameTh,
      requirementEn: draft.requirementEn,
      requirementTh: draft.requirementTh,
      points: draft.points,
      tone: draft.tone,
      icon: draft.icon,
      design: draft.design,
      source: draft.source,
      target: draft.source === "manual" ? undefined : draft.target,
      perCycle: draft.perCycle,
    };
    const target = editing;
    runForm(
      target
        ? undoable(
            () => updateBadge({ ...payload, badgeId: target.id }),
            () =>
              updateBadge({
                badgeId: target.id,
                nameEn: target.nameEn,
                nameTh: target.nameTh ?? "",
                requirementEn: target.requirementEn ?? "",
                requirementTh: target.requirementTh ?? "",
                points: target.points,
                tone: target.tone ?? "",
                icon: target.icon ?? "",
                design: target.design,
                source: target.source as SourceKey,
                target: target.target ?? undefined,
                perCycle: target.perCycle,
              }),
          )
        : undoable(() => createBadge(payload), (badgeId) => deleteBadge({ badgeId })),
    );
  }

  const sourceLabel = (value: string) => {
    const s = SOURCES.find((x) => x.value === value);
    return s ? tt(s.en, s.th) : value;
  };

  return (
    <div>
      <Card className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h3 className="text-2xl font-bold text-ink">
              {tt("All badges", "เหรียญตราทั้งหมด")}
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              {tt(
                "A measured badge unlocks itself from the employee's real figures. A manual badge is granted here.",
                "เหรียญแบบวัดผลจะปลดล็อกอัตโนมัติจากตัวเลขจริงของพนักงาน ส่วนเหรียญแบบมอบเองจะมอบจากหน้านี้",
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder={tt("Search badges...", "ค้นหาเหรียญตรา...")}
              className="w-full sm:w-56"
            />
            <Button size="sm" onClick={openAdd}>
              <Plus size={15} />
              {tt("Add badge", "เพิ่มเหรียญตรา")}
            </Button>
          </div>
        </div>

        <div className="grid gap-4 border-t border-line/70 p-5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.filter((b) => !held.has(b.id)).map((b) => {
            // the same picture the person sees (owner, 2026-12-19: an administrator picks it)
            const Icon = badgeIcon(b);
            return (
              <div
                key={b.id}
                className={cn(
                  "flex flex-col rounded-xl border border-line/70 p-4 transition-opacity",
                  !b.active && "opacity-60",
                )}
              >
                <div className="flex items-start gap-3">
                  {readDesign(b.design) ? (
                    <BadgeArt design={readDesign(b.design)!} size={44} className="shrink-0" />
                  ) : (
                    <span
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white",
                        b.tone ?? "from-[#e6e6e6] to-[#f2f2f2]",
                      )}
                    >
                      <Icon size={20} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-ink">{name(b)}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted">
                      {requirement(b)}
                    </p>
                  </div>
                  <Pill tone={b.active ? "success" : "neutral"}>
                    {b.active ? t("status.active") : t("status.inactive")}
                  </Pill>
                </div>

                <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-ink">
                  {b.perCycle ? (
                    <Repeat size={13} className="text-brand" />
                  ) : (
                    <InfinityIcon size={14} className="text-muted" />
                  )}
                  {b.perCycle
                    ? tt("Earned again every cycle", "รับใหม่ได้ทุกรอบ")
                    : tt("Earned once, kept for good", "ได้ครั้งเดียว เก็บถาวร")}
                </p>
                <p className="mt-2 rounded-lg bg-surface px-3 py-2 text-[11px] leading-relaxed text-muted">
                  {b.source === "manual"
                    ? tt(
                        "Granted by an administrator.",
                        "มอบโดยผู้ดูแลระบบ",
                      )
                    : tt(
                        `Unlocks at ${b.target} · ${sourceLabel(b.source)}`,
                        `ปลดล็อกเมื่อครบ ${b.target} · ${sourceLabel(b.source)}`,
                      )}
                </p>

                <div className="mt-3 flex items-center gap-4">
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted">
                      {t("label.points")}
                    </p>
                    {(b.source === "assessments" ? paying.selfAssessment : paying.badge) ? (
                      <p className="text-sm font-bold text-brand">+ {b.points}</p>
                    ) : (
                      <p
                        className="text-sm font-bold text-muted line-through"
                        title={tt("Switched off under How to earn points", "ปิดไว้ในแท็บแก้ไขวิธีได้คะแนน")}
                      >
                        + {b.points}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setHolders(b);
                      setGrantTo("");
                    }}
                    className="text-left transition-colors hover:text-brand"
                  >
                    <p className="text-[10px] uppercase tracking-wide text-muted">
                      {tt("Unlocked by", "ผู้ที่ปลดล็อกแล้ว")}
                    </p>
                    <p className="text-sm font-bold text-ink underline decoration-dotted underline-offset-2">
                      {b.holderCount}
                    </p>
                  </button>
                  <div className="ml-auto flex items-center gap-2">
                    <Toggle
                      checked={b.active}
                      disabled={busy}
                      label={`${tt("Toggle", "สลับ")} ${b.nameEn}`}
                      onChange={(next) =>
                        run(
                          undoable(
                            () => setBadgeActive({ badgeId: b.id, active: next }),
                            () => setBadgeActive({ badgeId: b.id, active: !next }),
                          ),
                        )
                      }
                    />
                    <IconAction
                      tone="brand"
                      aria-label={`${t("action.edit")} ${b.nameEn}`}
                      onClick={() => openEdit(b)}
                    >
                      <Pencil size={14} />
                    </IconAction>
                    <IconAction
                      tone="danger"
                      aria-label={`${t("action.delete")} ${b.nameEn}`}
                      onClick={() => setConfirmDelete(b)}
                    >
                      <Trash2 size={14} />
                    </IconAction>
                  </div>
                </div>
              </div>
            );
          })}
          {visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted sm:col-span-2 xl:col-span-3">
              {t("admin.noMatch")}
            </p>
          ) : null}
        </div>
      </Card>

      {/* ------------------------------------------------- create / edit */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={
          editing
            ? tt("Edit badge", "แก้ไขเหรียญตรา")
            : tt("Add badge", "เพิ่มเหรียญตรา")
        }
        width="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("action.cancel")}
            </Button>
            <Button onClick={save} disabled={busy}>
              {editing ? t("action.saveChanges") : t("action.save")}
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
        <fieldset className="mb-5">
          <legend className="mb-1.5 text-xs font-medium text-ink">
            {tt("How long it lasts", "ได้แล้วอยู่นานแค่ไหน")}
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  on: false,
                  icon: InfinityIcon,
                  title: tt("Permanent", "ถาวร"),
                  hint: tt("Earned once and kept for good.", "ได้ครั้งเดียว เก็บไว้ตลอด"),
                },
                {
                  on: true,
                  icon: Repeat,
                  title: tt("Every cycle", "ทุกรอบการประเมิน"),
                  hint: tt(
                    "Starts over each assessment cycle and pays its points again.",
                    "เริ่มนับใหม่ทุกรอบการประเมิน และได้คะแนนอีกครั้ง",
                  ),
                },
              ] as const
            ).map((o) => {
              const picked = draft.perCycle === o.on;
              return (
                <label
                  key={String(o.on)}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand",
                    picked ? "border-brand bg-brand-tint/40" : "border-line hover:border-brand/40",
                  )}
                >
                  <input
                    type="radio"
                    name="badge-recurrence"
                    className="sr-only"
                    checked={picked}
                    onChange={() => set("perCycle", o.on)}
                  />
                  <o.icon size={18} className={cn("mt-0.5 shrink-0", picked ? "text-brand" : "text-muted")} />
                  <span>
                    <span className="block text-sm font-bold text-ink">{o.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">{o.hint}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field twin={twin(draft.nameTh, draft.nameEn, "en", "badge name", (v) => set("nameEn", v))} label={`${tt("Title (English)", "ชื่อ (อังกฤษ)")} *`}>
            <Input
              value={draft.nameEn}
              placeholder={tt("Badge name", "ชื่อเหรียญตรา")}
              onChange={(e) => set("nameEn", e.target.value)}
            />
          </Field>
          <Field twin={twin(draft.nameEn, draft.nameTh, "th", "badge name", (v) => set("nameTh", v))} label={tt("Title (Thai)", "ชื่อ (ไทย)")}>
            <Input
              value={draft.nameTh}
              placeholder={tt("Optional", "ไม่บังคับ")}
              onChange={(e) => set("nameTh", e.target.value)}
            />
          </Field>
          <Field twin={twin(draft.requirementTh, draft.requirementEn, "en", "what earns the badge", (v) => set("requirementEn", v))} label={tt("What earns it (English)", "เงื่อนไขการได้รับ (อังกฤษ)")}>
            <Textarea
              value={draft.requirementEn}
              placeholder={tt("Complete 5 courses", "เรียนจบ 5 หลักสูตร")}
              onChange={(e) => set("requirementEn", e.target.value)}
            />
          </Field>
          <Field twin={twin(draft.requirementEn, draft.requirementTh, "th", "what earns the badge", (v) => set("requirementTh", v))} label={tt("What earns it (Thai)", "เงื่อนไขการได้รับ (ไทย)")}>
            <Textarea
              value={draft.requirementTh}
              placeholder={tt("Optional", "ไม่บังคับ")}
              onChange={(e) => set("requirementTh", e.target.value)}
            />
          </Field>
          <div className="grid gap-4 sm:col-span-2">
            <Step
              n={1}
              done
              label={tt("Measured from", "วัดผลจาก")}
              hint={tt(
                "A measured badge unlocks itself; it cannot be granted by hand.",
                "เหรียญแบบวัดผลจะปลดล็อกเอง ไม่สามารถมอบด้วยตนเองได้",
              )}
            >
            <Select
              value={draft.source}
              onChange={(e) => set("source", e.target.value as SourceKey)}
            >
              {SOURCES.map((s) => (
                <option key={s.value} value={s.value}>
                  {tt(s.en, s.th)}
                </option>
              ))}
            </Select>
            </Step>
            <Step n={2} done={draft.source === "manual" || Number(draft.target) > 0} label={tt("Target", "เป้าหมาย")}>
              {draft.source === "manual" ? (
                <Locked text={tt("Granted by hand, so there is no target", "มอบด้วยตนเอง จึงไม่มีเป้าหมาย")} />
              ) : (
                <Input
                  type="number"
                  min={1}
                  aria-label={tt("Target", "เป้าหมาย")}
                  value={draft.target}
                  onChange={(e) => set("target", e.target.value)}
                />
              )}
            </Step>
          </div>
          <Field
            label={t("label.points")}
            hint={tt(
              "Added to the person's points when they receive the badge.",
              "จะเพิ่มเข้าคะแนนของพนักงานเมื่อได้รับเหรียญ",
            )}
          >
            <Input
              type="number"
              min={0}
              value={draft.points}
              onChange={(e) => set("points", e.target.value)}
            />
          </Field>
          <Field label={tt("Colour", "สี")}>
            <Select value={draft.tone} onChange={(e) => set("tone", e.target.value)}>
              {/* a colour from before this list, kept until another is picked */}
              {TONES.some((x) => x.value === draft.tone) ? null : (
                <option value={draft.tone}>{tt("Current colour", "สีปัจจุบัน")}</option>
              )}
              {TONES.map((tone) => (
                <option key={tone.value} value={tone.value}>
                  {tt(tone.en, tone.th)}
                </option>
              ))}
            </Select>
          </Field>
          {/* the badge's look: put together from parts (owner, 2026-12-19), or the plain medal */}
          <div className="sm:col-span-2">
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-ink">{tt("Look", "หน้าตาเหรียญ")}</p>
              {draft.design ? (
                <button type="button" onClick={() => set("design", null)} className="text-xs font-bold text-muted hover:text-ink">
                  {tt("Use the plain medal", "ใช้เหรียญแบบเรียบ")}
                </button>
              ) : null}
            </div>
            {draft.design ? (
              <BadgeDesigner
                design={draft.design}
                title={lang === "th" ? draft.nameTh || draft.nameEn : draft.nameEn}
                taken={badges.filter((x) => x.id !== editing?.id).map((x) => readDesign(x.design)).filter((x): x is BadgeDesign => !!x)}
                onChange={(d) => set("design", d)}
              />
            ) : (
              <button
                type="button"
                onClick={() =>
                  set(
                    "design",
                    randomDesign(
                      Object.keys(BADGE_ICONS),
                      badges.map((x) => readDesign(x.design)).filter((x): x is BadgeDesign => !!x),
                    ),
                  )
                }
                className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-line p-3 text-left hover:bg-surface"
              >
                <span className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br text-white", draft.tone || "from-brand to-brand-dark")}>
                  {(() => {
                    const Pic = badgeIcon({ key: editing?.key ?? "", icon: draft.icon });
                    return <Pic size={20} aria-hidden />;
                  })()}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">{tt("Design this badge", "ออกแบบเหรียญนี้")}</span>
                  <span className="block text-xs text-muted">{tt("Put a base, a ribbon and an icon together. It starts from a look no other badge has.", "ประกอบฐาน ริบบิ้น และไอคอน เริ่มจากแบบที่ไม่ซ้ำเหรียญอื่น")}</span>
                </span>
              </button>
            )}
          </div>
        </div>
      </Modal>

      {/* ------------------------------------------------------- holders */}
      <Modal
        open={Boolean(holdersRow)}
        onClose={() => setHolders(null)}
        title={holdersRow ? name(holdersRow) : ""}
        subtitle={
          holdersRow
            ? tt(
                `${holdersRow.holderCount} holder(s) · ${sourceLabel(holdersRow.source)}`,
                `ผู้ถือครอง ${holdersRow.holderCount} คน · ${sourceLabel(holdersRow.source)}`,
              )
            : undefined
        }
        width="max-w-2xl"
        footer={
          <Button variant="outline" onClick={() => setHolders(null)}>
            {tt("Close", "ปิด")}
          </Button>
        }
      >
        {holdersRow ? (
          <div className="space-y-4">
            {holdersRow.source === "manual" ? (
              <div className="grid gap-4 rounded-xl bg-surface p-4">
                <Step n={1} done={Boolean(grantFrom)} label={t("label.department")}>
                  <Select
                    aria-label={t("label.department")}
                    value={grantFrom}
                    onChange={(e) => {
                      setGrantFrom(e.target.value);
                      setGrantTo("");
                    }}
                  >
                    <option value="">{tt("Select a department", "เลือกฝ่าย")}</option>
                    {[...new Set(grantable.map((e) => e.departmentName ?? NO_DEPARTMENT))].sort().map((d) => (
                      <option key={d} value={d}>
                        {d === NO_DEPARTMENT ? tt("No department", "ไม่ระบุฝ่าย") : d}
                      </option>
                    ))}
                  </Select>
                </Step>
                <Step n={2} done={Boolean(grantTo)} label={tt("Grant to", "มอบให้")}>
                  {grantFrom ? (
                    <Select
                      aria-label={tt("Grant to", "มอบให้")}
                      value={grantTo}
                      onChange={(e) => setGrantTo(e.target.value)}
                    >
                      <option value="">{tt("Select an employee", "เลือกพนักงาน")}</option>
                      {grantable
                        .filter((e) => (e.departmentName ?? NO_DEPARTMENT) === grantFrom)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name} · {e.employeeCode}
                          </option>
                        ))}
                    </Select>
                  ) : (
                    <Locked text={tt("Pick a department first", "เลือกฝ่ายก่อน")} />
                  )}
                </Step>
                <Button
                  size="sm"
                  className="justify-self-end"
                  disabled={!grantTo || busy}
                  onClick={() => {
                    const employeeId = grantTo;
                    setGrantTo("");
                    run(
                      undoable(
                        () => grantBadge({ badgeId: holdersRow.id, employeeId }),
                        () => revokeBadge({ badgeId: holdersRow.id, employeeId }),
                      ),
                    );
                  }}
                >
                  <UserPlus size={15} />
                  {tt("Grant badge", "มอบเหรียญ")}
                </Button>
              </div>
            ) : (
              <p className="rounded-xl bg-surface px-3 py-2 text-xs leading-relaxed text-muted">
                {tt(
                  `This badge is measured, not granted: it appears the moment someone reaches ${holdersRow.target} · ${sourceLabel(holdersRow.source).toLowerCase()}. Switch it to "granted by hand" if it should be awarded manually.`,
                  `เหรียญนี้เป็นแบบวัดผล ไม่ได้มอบด้วยตนเอง จะปรากฏทันทีที่พนักงานทำได้ครบ ${holdersRow.target} (${sourceLabel(holdersRow.source)}) หากต้องการมอบเอง ให้เปลี่ยนเป็นแบบ "มอบด้วยตนเอง"`,
                )}
              </p>
            )}

            {holdersRow.holders.length ? (
              <ul className="divide-y divide-line/60">
                {holdersRow.holders.map((h) => (
                  <li
                    key={`${h.employeeId}:${h.cycleKey}`}
                    className={cn(
                      "flex items-center gap-3 py-2.5 text-sm transition-opacity",
                      held.has(`${holdersRow.id}:${h.employeeId}`) && "pointer-events-none opacity-50",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">
                        {h.name}
                      </span>
                      <span className="block text-[11px] text-muted">
                        {h.employeeCode} · {formatDateTime(h.earnedAt)}
                        {h.cycleKey ? ` · ${tt("cycle", "รอบ")} ${h.cycleKey}` : ""}
                      </span>
                    </span>
                    <IconAction
                      tone="danger"
                      disabled={busy}
                      aria-label={tt(
                        `Withdraw from ${h.name}`,
                        `ถอนเหรียญจาก ${h.name}`,
                      )}
                      onClick={() =>
                        hold({
                          id: `${holdersRow.id}:${h.employeeId}`,
                          saying: {
                            en: `"${holdersRow.nameEn}" withdrawn from ${h.name}.`,
                            th: `ถอน "${holdersRow.nameTh ?? holdersRow.nameEn}" จาก ${h.name} แล้ว`,
                          },
                          commit: () => revokeBadge({ badgeId: holdersRow.id, employeeId: h.employeeId }),
                        })
                      }
                    >
                      <UserMinus size={14} />
                    </IconAction>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-muted">
                {tt("Nobody holds this badge yet.", "ยังไม่มีใครได้รับเหรียญนี้")}
              </p>
            )}
          </div>
        ) : null}
      </Modal>

      {/* -------------------------------------------------------- delete */}
      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title={tt("Delete badge", "ลบเหรียญตรา")}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>
              {t("action.cancel")}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                const target = confirmDelete;
                setConfirmDelete(null);
                if (target)
                  hold({
                    id: target.id,
                    saying: {
                      en: `"${target.nameEn}" deleted.`,
                      th: `ลบ "${target.nameTh ?? target.nameEn}" แล้ว`,
                    },
                    commit: () => deleteBadge({ badgeId: target.id }),
                  });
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
            {confirmDelete ? name(confirmDelete) : ""}
          </span>
          ?{" "}
          {tt(
            "A badge somebody already holds cannot be deleted — deactivate it instead and they keep what they earned.",
            "เหรียญที่มีผู้ถือครองอยู่แล้วจะลบไม่ได้ กรุณาปิดใช้งานแทน เพื่อให้พวกเขายังคงเหรียญที่ได้รับไว้",
          )}
        </p>
      </Modal>
    </div>
  );
}
