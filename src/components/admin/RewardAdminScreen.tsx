"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  Check,
  Coffee,
  CupSoda,
  Eye,
  EyeOff,
  Gem,
  Gift,
  Minus,
  Package,
  Pencil,
  Plus,
  Shirt,
  Trash2,
  TrendingUp,
  Undo2,
  Upload,
} from "lucide-react";
import {
  Button,
  Card,
  CardHeader,
  Field,
  IconSwap,
  Input,
  Modal,
  PageHeading,
  Pill,
  Select,
} from "@/components/ui";
import {
  CountTile,
  IconAction,
  SearchInput,
  TableWrap,
  Td,
  Th,
  coverStyle,
  formatDateTime,
} from "@/components/admin/shared";
import { checkFile, uploadMedia } from "@/components/admin/media-upload";
import { isUploadedPicture, rewardPicture } from "@/lib/reward-picture";
import { BadgesPanel } from "@/components/admin/BadgesPanel";
import { CertificatesPanel } from "@/components/admin/CertificatesPanel";
import type { RewardTab } from "@/components/admin/reward-tabs";
import { ResultBanner } from "@/components/admin/rbac-shared";
import type {
  ActionResult,
  AdminRewardRow,
  RewardAdminData,
  AdminCertificateRow,
  BadgeAdminData,
} from "@/components/admin/content-types";
import {
  adjustRewardStock,
  createReward,
  deleteReward,
  setRedemptionStatus,
  setRewardActive,
  updateReward,
} from "@/server/admin-content";
import { PointRulesPanel, type PointDraft } from "@/components/admin/PointRulesPanel";
import { cn } from "@/lib/utils";
import { undoable, useUndo } from "@/lib/undo";
import { useT } from "@/lib/i18n";
import { formatNumber } from "@/lib/utils";
import { SmoothPanel } from "@/components/ui/SmoothPanel";
import { twin } from "@/components/ui/TranslateOffer";

/**
 * The four presets carry the gradient and the icon slug together, because the
 * employee-facing catalogue reads `image` for the icon and `tone` for the card
 * header. Picking "Voucher" here is what makes a coffee cup show up there.
 */
const PRESETS = [
  {
    key: "voucher",
    en: "Voucher",
    th: "บัตรกำนัล",
    tone: "from-[#0b6b3a] to-[#00b916]",
    icon: Coffee,
  },
  {
    key: "gold",
    en: "Premium",
    th: "ของรางวัลพิเศษ",
    tone: "from-[#faa21b] to-[#f7d488]",
    icon: Gem,
  },
  {
    key: "tshirt",
    en: "Merchandise",
    th: "ของที่ระลึก",
    tone: "from-[#006bff] to-[#0061c8]",
    icon: Shirt,
  },
  {
    key: "tumbler",
    en: "Experience",
    th: "ประสบการณ์",
    tone: "from-[#9fd8dd] to-[#dff2f4]",
    icon: CupSoda,
  },
] as const;

type PresetKey = (typeof PRESETS)[number]["key"];

const presetFor = (image: string | null): (typeof PRESETS)[number] =>
  PRESETS.find((p) => p.key === image) ?? PRESETS[0];

type Draft = {
  nameEn: string;
  nameTh: string;
  points: string;
  stock: string;
  preset: PresetKey;
  /** a picture the administrator uploaded; empty uses our photo for the kind */
  photo: string;
};

const emptyDraft = (): Draft => ({
  nameEn: "",
  nameTh: "",
  points: "500",
  stock: "10",
  preset: "voucher",
  photo: "",
});

/** The tabs of managing rewards, in labelled groups split by a thin line. */
function RewardNav({
  value,
  onChange,
  groups,
}: {
  value: RewardTab;
  onChange: (v: RewardTab) => void;
  groups: { label: string; items: { value: RewardTab; label: string; count?: number }[] }[];
}) {
  return (
    <div role="tablist" className="mt-2 flex flex-wrap gap-x-6 gap-y-3 border-b border-line">
      {groups.map((g, gi) => (
        <div key={g.label} className={cn("min-w-0", gi > 0 && "sm:border-l sm:border-line sm:pl-6")}>
          <p className="text-[11px] font-bold text-muted">{g.label}</p>
          <div className="flex gap-4">
            {g.items.map((o) => {
              const on = value === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => onChange(o.value)}
                  className={cn(
                    "-mb-px flex min-h-11 items-center gap-1.5 whitespace-nowrap border-b-2 text-sm font-bold transition-colors",
                    on ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink",
                  )}
                >
                  <span>{o.label}</span>
                  {o.count ? (
                    <span className="grid min-w-5 place-items-center rounded-full bg-[#ffc21a] px-1.5 text-[11px] leading-5 text-ink tabular-nums">{o.count}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Shrink a photo to at most 1200 px wide, as a JPEG, before it is uploaded. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1200 / bmp.width);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/jpeg", 0.86));
}

/**
 * The reward's picture in the form: what the card will show, with a button to
 * upload one's own (owner, 2026-12-19) and one to go back to our photo.
 */
function RewardPhoto({ photo, kind, onPhoto }: { photo: string; kind: PresetKey; onPhoto: (url: string) => void }) {
  const { tt } = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ en: string; th: string } | null>(null);
  async function pick(file: File | undefined) {
    if (!file) return;
    const wrong = checkFile(file, "image");
    if (wrong) return setError(wrong);
    setError(null);
    setBusy(true);
    try {
      onPhoto(await uploadMedia(await shrink(file), "image", "pictures", undefined, "reward.jpg"));
    } catch {
      setError({ en: "That picture did not upload. Please try again.", th: "อัปโหลดรูปไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <p className="mb-1.5 text-sm font-bold text-ink">{tt("Picture", "รูปภาพ")}</p>
      <div className="relative h-40 overflow-hidden rounded-xl bg-surface">
        <img src={rewardPicture(photo || kind)} alt="" className={cn("size-full object-cover transition-opacity", busy && "opacity-50")} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <label className={cn("inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line px-3 font-bold text-ink hover:bg-surface", busy && "pointer-events-none opacity-60")}>
          <Upload size={15} />
          {busy ? tt("Uploading…", "กำลังอัปโหลด…") : photo ? tt("Upload another", "อัปโหลดรูปอื่น") : tt("Upload a picture", "อัปโหลดรูป")}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {photo ? (
          <button type="button" onClick={() => onPhoto("")} className="min-h-9 font-bold text-muted hover:text-ink">
            {tt("Use our photo", "ใช้รูปของระบบ")}
          </button>
        ) : (
          <span className="text-xs text-muted">{tt("Or keep our photo for this kind. JPG, PNG or WebP.", "หรือใช้รูปของระบบตามประเภท รองรับ JPG, PNG, WebP")}</span>
        )}
      </div>
      {error ? <p role="alert" className="mt-1 text-xs font-bold text-accent">{tt(error.en, error.th)}</p> : null}
    </div>
  );
}

function stockTone(stock: number, active: boolean) {
  if (!active) return { key: "off", tone: "neutral" as const };
  if (stock <= 0) return { key: "out", tone: "danger" as const };
  if (stock <= 5) return { key: "low", tone: "warn" as const };
  return { key: "in", tone: "success" as const };
}

/**
 * Everything a person gets for their work in one place: the reward catalogue
 * and its fulfilment queue, badges, certificates, and what earns points.
 *
 * Stock is a column, not a number this screen holds: every +/- is a guarded
 * server action that re-reads the row, and a decrement is refused rather than
 * allowed to go negative. Cancelling a redemption is a refund — points back on
 * the ledger, item back in stock — so it says so before it is clicked.
 */
export function RewardAdminScreen({
  data,
  badges,
  certificates,
  tab: asked,
}: {
  data: RewardAdminData;
  badges: BadgeAdminData;
  certificates: AdminCertificateRow[];
  tab: RewardTab;
}) {
  const { t, tt, lang } = useT();
  const [tab, setTabState] = useState<RewardTab>(asked);
  const setTab = (next: RewardTab) => {
    setTabState(next);
    window.history.replaceState(null, "", next === "catalogue" ? "/admin/reward" : `/admin/reward?tab=${next}`);
  };
  const [pointDraft, setPointDraft] = useState<PointDraft>({});
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AdminRewardRow | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [confirmDelete, setConfirmDelete] = useState<AdminRewardRow | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const { rewards, queue, counts } = data;

  const name = (r: { nameEn: string; nameTh: string | null }) =>
    lang === "th" ? (r.nameTh ?? r.nameEn) : r.nameEn;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rewards;
    return rewards.filter((r) =>
      `${r.nameEn} ${r.nameTh ?? ""} ${r.key}`.toLowerCase().includes(q),
    );
  }, [rewards, query]);

  const pendingQueue = queue.filter((r) => r.status === "PREPARING");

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

  function openEdit(r: AdminRewardRow) {
    setDraft({
      nameEn: r.nameEn,
      nameTh: r.nameTh ?? "",
      points: String(r.points),
      stock: String(r.stock),
      preset: (isUploadedPicture(r.image) ? PRESETS.find((p) => p.tone === r.tone) ?? PRESETS[0] : presetFor(r.image)).key,
      photo: isUploadedPicture(r.image) ? r.image : "",
    });
    setEditing(r);
    setOpen(true);
  }

  function save() {
    const preset = PRESETS.find((p) => p.key === draft.preset) ?? PRESETS[0];
    const payload = {
      nameEn: draft.nameEn,
      nameTh: draft.nameTh,
      points: draft.points,
      stock: draft.stock,
      tone: preset.tone,
      image: draft.photo || preset.key,
    };
    const target = editing;
    runForm(
      target
        ? undoable(
            () => updateReward({ ...payload, rewardId: target.id }),
            () =>
              updateReward({
                rewardId: target.id,
                nameEn: target.nameEn,
                nameTh: target.nameTh ?? "",
                points: target.points,
                stock: target.stock,
                tone: target.tone ?? "",
                image: target.image ?? "",
              }),
          )
        : undoable(() => createReward(payload), (rewardId) => deleteReward({ rewardId })),
    );
  }

  const cancelTarget = queue.find((r) => r.id === confirmCancel) ?? null;
  const draftPreset = PRESETS.find((p) => p.key === draft.preset) ?? PRESETS[0];

  return (
    <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
      <PageHeading
        title={tt("Manage rewards", "จัดการของรางวัล")}
        subtitle={tt(
          "What people redeem, the badges and certificates they earn, and what pays points.",
          "ของรางวัลที่ใช้คะแนนแลก เหรียญตราและใบรับรองที่พนักงานได้รับ และวิธีได้คะแนน",
        )}
      />

      <ResultBanner result={result} onDismiss={() => setResult(null)} />

      {/* the parts in three plain groups, so the queue to hand out is not lost among the rest (owner, 2026-12-19) */}
      <RewardNav
        value={tab}
        onChange={setTab}
        groups={[
          {
            label: tt("Redeem", "การแลกของรางวัล"),
            items: [
              { value: "catalogue", label: tt("Rewards", "ของรางวัล") },
              { value: "queue", label: tt("Redemption queue", "คิวรอส่งมอบ"), count: counts.preparing },
            ],
          },
          {
            label: tt("Awards", "รางวัลที่ได้รับ"),
            items: [
              { value: "badges", label: tt("Badges", "เหรียญตรา") },
              { value: "certificates", label: tt("Certificates", "ใบรับรอง") },
            ],
          },
          {
            label: tt("Points", "คะแนน"),
            items: [{ value: "earning", label: tt("How to earn points", "วิธีได้คะแนน") }],
          },
        ]}
      />

      <SmoothPanel swapKey={tab}>
        {tab === "catalogue" ? (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <CountTile
              value={counts.total}
              label={tt("Total rewards", "ของรางวัลทั้งหมด")}
              icon={<Gift size={20} />}
            />
            <CountTile
              value={counts.inStock}
              label={tt("Listed and in stock", "เปิดขายและมีของ")}
              tone="success"
              icon={<Package size={20} />}
            />
            <CountTile
              value={counts.redeemed}
              label={tt("Redeemed", "แลกไปแล้ว")}
              tone="amber"
              icon={<TrendingUp size={20} />}
            />
            <CountTile
              value={formatNumber(counts.pointsSpent)}
              label={tt("Points spent by staff", "คะแนนที่พนักงานใช้ไป")}
              tone="ink"
              icon={<Gem size={20} />}
            />
          </div>
        ) : null}
        {tab === "earning" ? (
          <PointRulesPanel
            data={data.earning}
            draft={pointDraft}
            onDraft={setPointDraft}
            onResult={setResult}
            onBadges={() => setTab("badges")}
          />
        ) : tab === "badges" ? (
          <BadgesPanel data={badges} paying={data.earning.on} onResult={setResult} />
        ) : tab === "certificates" ? (
          <CertificatesPanel certificates={certificates} />
        ) : tab === "catalogue" ? (
          <Card className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
              <h3 className="text-lg font-bold text-ink">
                {tt("Reward catalogue", "รายการของรางวัล")}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <SearchInput
                  value={query}
                  onChange={setQuery}
                  placeholder={tt("Search rewards", "ค้นหาของรางวัล")}
                  className="w-full sm:w-56"
                />
                <Button size="sm" onClick={openAdd}>
                  <Plus size={15} />
                  {tt("Add reward", "เพิ่มของรางวัล")}
                </Button>
              </div>
            </div>

            <TableWrap>
              <table className="w-full min-w-[880px] xl:min-w-0 border-collapse">
                <thead>
                  <tr className="border-y border-line/70 bg-surface/60">
                    <Th>{tt("Reward", "ของรางวัล")}</Th>
                    <Th>{t("label.points")}</Th>
                    <Th className="w-44">{tt("Rewards", "คงเหลือ")}</Th>
                    <Th>{tt("Redeemed", "แลกไปแล้ว")}</Th>
                    <Th>{t("label.status")}</Th>
                    <Th className="text-right">{t("label.actions")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {visible.filter((r) => !held.has(r.id)).map((r) => {
                    const status = stockTone(r.stock, r.active);
                    return (
                      <tr key={r.id} className="border-b border-line/60 last:border-0">
                        <Td>
                          <div className="flex items-center gap-3">
                            <img src={rewardPicture(r.image)} alt="" aria-hidden className="size-9 shrink-0 rounded-lg object-cover" />
                            <span className="min-w-0">
                              <span className="block font-bold">{name(r)}</span>
                            </span>
                          </div>
                        </Td>
                        <Td className="font-bold text-brand">
                          {tt(
                            `${formatNumber(r.points)} pts`,
                            `${formatNumber(r.points)} คะแนน`,
                          )}
                        </Td>
                        <Td>
                          <div className="flex items-center gap-2">
                            <IconAction
                              disabled={busy || r.stock === 0}
                              aria-label={tt(
                                `Decrease ${r.nameEn} stock`,
                                `ลดคงเหลือ ${r.nameEn}`,
                              )}
                              onClick={() =>
                                run(
                                  undoable(
                                    () => adjustRewardStock({ rewardId: r.id, delta: -1 }),
                                    () => adjustRewardStock({ rewardId: r.id, delta: 1 }),
                                  ),
                                )
                              }
                            >
                              <Minus size={14} />
                            </IconAction>
                            <span className="w-10 text-center font-bold">{r.stock}</span>
                            <IconAction
                              disabled={busy}
                              aria-label={tt(
                                `Increase ${r.nameEn} stock`,
                                `เพิ่มคงเหลือ ${r.nameEn}`,
                              )}
                              onClick={() =>
                                run(
                                  undoable(
                                    () => adjustRewardStock({ rewardId: r.id, delta: 1 }),
                                    () => adjustRewardStock({ rewardId: r.id, delta: -1 }),
                                  ),
                                )
                              }
                            >
                              <Plus size={14} />
                            </IconAction>
                          </div>
                        </Td>
                        <Td className="text-muted">
                          {r.redeemedCount}
                          {r.preparingCount ? (
                            <span className="ml-1 text-[10px] text-amber">
                              {tt(
                                `(${r.preparingCount} waiting)`,
                                `(รอส่ง ${r.preparingCount})`,
                              )}
                            </span>
                          ) : null}
                        </Td>
                        <Td>
                          <Pill tone={status.tone}>
                            {status.key === "off"
                              ? tt("Delisted", "ซ่อนอยู่")
                              : status.key === "out"
                                ? tt("Out of stock", "หมด")
                                : status.key === "low"
                                  ? tt("Low stock", "เหลือน้อย")
                                  : tt("In stock", "มีสินค้า")}
                          </Pill>
                        </Td>
                        <Td>
                          <div className="flex justify-end gap-2">
                            <IconAction
                              disabled={busy}
                              aria-label={
                                r.active
                                  ? tt(`Delist ${r.nameEn}`, `ซ่อน ${r.nameEn}`)
                                  : tt(`List ${r.nameEn}`, `แสดง ${r.nameEn}`)
                              }
                              onClick={() =>
                                run(
                                  undoable(
                                    () => setRewardActive({ rewardId: r.id, active: !r.active }),
                                    () => setRewardActive({ rewardId: r.id, active: r.active }),
                                  ),
                                )
                              }
                            >
                              <IconSwap on={r.active} whenOn={<EyeOff size={14} />} whenOff={<Eye size={14} />} />
                            </IconAction>
                            <IconAction
                              tone="brand"
                              aria-label={`${t("action.edit")} ${r.nameEn}`}
                              onClick={() => openEdit(r)}
                            >
                              <Pencil size={14} />
                            </IconAction>
                            <IconAction
                              tone="danger"
                              aria-label={`${t("action.delete")} ${r.nameEn}`}
                              onClick={() => setConfirmDelete(r)}
                            >
                              <Trash2 size={14} />
                            </IconAction>
                          </div>
                        </Td>
                      </tr>
                    );
                  })}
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
          </Card>
        ) : (
          <Card className="mt-5">
            <CardHeader
              title={tt("Redemption requests", "คำขอแลกของรางวัล")}
              subtitle={tt(
                "Preparing orders need to be handed over and marked delivered. Cancelling refunds the points and returns the item to stock.",
                "รายการที่กำลังเตรียมต้องส่งมอบและบันทึกว่าส่งแล้ว การยกเลิกจะคืนคะแนนและนำของกลับเข้าสต๊อก",
              )}
              right={
                <Pill tone={pendingQueue.length ? "warn" : "success"}>
                  {tt(
                    `${pendingQueue.length} waiting`,
                    `รอดำเนินการ ${pendingQueue.length} รายการ`,
                  )}
                </Pill>
              }
            />
            <TableWrap>
              <table className="w-full min-w-[860px] xl:min-w-0 border-collapse">
                <thead>
                  <tr className="border-y border-line/70 bg-surface/60">
                    <Th>{t("label.employee")}</Th>
                    <Th>{tt("Reward", "ของรางวัล")}</Th>
                    <Th>{t("label.points")}</Th>
                    <Th>{t("label.date")}</Th>
                    <Th>{t("label.status")}</Th>
                    <Th className="text-right">{t("label.actions")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {queue.map((r) => (
                    <tr
                      key={r.id}
                      className={cn(
                        "border-b border-line/60 transition-opacity last:border-0",
                        held.has(r.id) && "pointer-events-none opacity-50",
                      )}
                    >
                      <Td>
                        <span className="block font-bold">{r.employeeName}</span>
                        <span className="block text-[10px] text-muted">
                          {r.employeeCode}
                        </span>
                      </Td>
                      <Td className="font-bold">{name({ nameEn: r.rewardNameEn, nameTh: r.rewardNameTh })}</Td>
                      <Td className="text-muted">
                        {tt(
                          `${formatNumber(r.points)} pts`,
                          `${formatNumber(r.points)} คะแนน`,
                        )}
                      </Td>
                      <Td className="text-muted">{formatDateTime(r.createdAt)}</Td>
                      <Td>
                        <Pill
                          tone={
                            r.status === "DELIVERED"
                              ? "success"
                              : r.status === "CANCELLED"
                                ? "danger"
                                : "warn"
                          }
                        >
                          {r.status === "DELIVERED"
                            ? t("status.delivered")
                            : r.status === "CANCELLED"
                              ? tt("Cancelled", "ยกเลิกแล้ว")
                              : t("status.preparing")}
                        </Pill>
                      </Td>
                      <Td>
                        <div className="flex flex-wrap justify-end gap-2">
                          {r.status === "PREPARING" ? (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                  run(
                                    undoable(
                                      () => setRedemptionStatus({ redemptionId: r.id, status: "DELIVERED" }),
                                      () => setRedemptionStatus({ redemptionId: r.id, status: "PREPARING" }),
                                    ),
                                  )
                                }
                              >
                                <Check size={13} className="text-success" />
                                {tt("Mark delivered", "ทำเครื่องหมายว่าส่งแล้ว")}
                              </Button>
                              <IconAction
                                tone="danger"
                                disabled={busy}
                                aria-label={tt(
                                  `Cancel and refund ${r.employeeName}`,
                                  `ยกเลิกและคืนคะแนนให้ ${r.employeeName}`,
                                )}
                                onClick={() => setConfirmCancel(r.id)}
                              >
                                <Undo2 size={14} />
                              </IconAction>
                            </>
                          ) : (
                            <span className="text-xs text-muted">
                              {r.status === "DELIVERED"
                                ? tt("Fulfilled", "จัดส่งแล้ว")
                                : tt("Refunded", "คืนคะแนนแล้ว")}
                            </span>
                          )}
                        </div>
                      </Td>
                    </tr>
                  ))}
                  {queue.length === 0 ? (
                    <tr>
                      <Td colSpan={6} className="py-10 text-center text-muted">
                        {tt("No redemption requests yet.", "ยังไม่มีคำขอแลกของรางวัล")}
                      </Td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </TableWrap>
          </Card>
        )}
      </SmoothPanel>

      {/* ------------------------------------------------- create / edit */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={
          editing
            ? tt("Edit reward", "แก้ไขของรางวัล")
            : tt("Add reward", "เพิ่มของรางวัล")
        }
        subtitle={tt("Staff see the name in the language they use.",
          "พนักงานจะเห็นชื่อตามภาษาที่ใช้งาน",
        )}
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
        <div className="grid gap-4">
          <RewardPhoto photo={draft.photo} kind={draft.preset} onPhoto={(url) => set("photo", url)} />
          <Field twin={twin(draft.nameTh, draft.nameEn, "en", "name of a reward", (v) => set("nameEn", v))} label={`${tt("Reward title (English)", "ชื่อของรางวัล (อังกฤษ)")} *`}>
            <Input
              value={draft.nameEn}
              placeholder={tt("Reward name", "ชื่อของรางวัล")}
              onChange={(e) => set("nameEn", e.target.value)}
            />
          </Field>
          <Field twin={twin(draft.nameEn, draft.nameTh, "th", "name of a reward", (v) => set("nameTh", v))} label={tt("Reward title (Thai)", "ชื่อของรางวัล (ไทย)")}>
            <Input
              value={draft.nameTh}
              placeholder={tt("Optional", "ไม่บังคับ")}
              onChange={(e) => set("nameTh", e.target.value)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={tt("Points cost", "คะแนนที่ใช้แลก")}>
              <Input
                type="number"
                min={0}
                value={draft.points}
                onChange={(e) => set("points", e.target.value)}
              />
            </Field>
            <Field label={tt("Rewards", "คงเหลือ")}>
              <Input
                type="number"
                min={0}
                value={draft.stock}
                onChange={(e) => set("stock", e.target.value)}
              />
            </Field>
            <Field label={t("label.category")}>
              <Select
                value={draft.preset}
                onChange={(e) => set("preset", e.target.value as PresetKey)}
              >
                {PRESETS.map((p) => (
                  <option key={p.key} value={p.key}>
                    {tt(p.en, p.th)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-surface p-3">
            <img src={rewardPicture(draft.photo || draftPreset.key)} alt="" aria-hidden className="size-10 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">
                {(lang === "th" ? draft.nameTh || draft.nameEn : draft.nameEn) ||
                  tt("Reward title", "ชื่อของรางวัล")}
              </p>
              <p className="truncate text-xs text-muted">
                {tt(
                  `${formatNumber(Number(draft.points) || 0)} points · ${Number(draft.stock) || 0} items in stock`,
                  `${formatNumber(Number(draft.points) || 0)} คะแนน · คงเหลือ ${Number(draft.stock) || 0} ชิ้น`,
                )}
              </p>
            </div>
          </div>
        </div>
      </Modal>

      {/* ------------------------------------------------------- delete */}
      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title={tt("Delete reward", "ลบของรางวัล")}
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
                    commit: () => deleteReward({ rewardId: target.id }),
                  });
              }}
            >
              {t("action.delete")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          {tt("Remove", "ลบ")}{" "}
          <span className="font-medium text-ink">
            {confirmDelete ? name(confirmDelete) : ""}
          </span>{" "}
          {tt(
            "from the catalogue? A reward anybody has redeemed cannot be deleted — delist it instead and the history stays intact.",
            "ออกจากรายการหรือไม่? ของรางวัลที่มีคนแลกไปแล้วจะลบไม่ได้ กรุณาใช้การซ่อนแทน เพื่อให้ประวัติยังคงอยู่",
          )}
        </p>
      </Modal>

      {/* ---------------------------------------------- cancel + refund */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setConfirmCancel(null)}
        title={tt("Cancel and refund", "ยกเลิกและคืนคะแนน")}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmCancel(null)}>
              {t("action.back")}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                const id = confirmCancel;
                setConfirmCancel(null);
                const name = cancelTarget?.employeeName ?? "";
                // held: the refund goes on a ledger that is never rewritten
                if (id)
                  hold({
                    id,
                    saying: {
                      en: `Cancelled. ${name} gets the points back.`,
                      th: `ยกเลิกแล้ว ${name} จะได้รับคะแนนคืน`,
                    },
                    commit: () => setRedemptionStatus({ redemptionId: id, status: "CANCELLED" }),
                  });
              }}
            >
              {tt("Cancel and refund", "ยกเลิกและคืนคะแนน")}
            </Button>
          </>
        }
      >
        {cancelTarget ? (
          <p className="text-sm leading-relaxed text-muted">
            {tt(
              `${cancelTarget.employeeName} gets ${formatNumber(cancelTarget.points)} points back and "${cancelTarget.rewardNameEn}" returns to stock.`,
              `${cancelTarget.employeeName} จะได้รับ ${formatNumber(cancelTarget.points)} คะแนนคืน และ "${cancelTarget.rewardNameTh ?? cancelTarget.rewardNameEn}" จะกลับเข้าสต๊อก`,
            )}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}
