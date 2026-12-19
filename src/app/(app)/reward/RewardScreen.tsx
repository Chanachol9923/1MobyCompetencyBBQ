"use client";

import { rewardPicture } from "@/lib/reward-picture";
import { useMemo, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { RewardScene } from "@/components/reward/RewardScene";
import {
  AnimatedNumber,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  PageHeading,
  Pill,
  Tabs,
} from "@/components/ui";
import { ResultBanner } from "@/components/admin/rbac-shared";
import { redeemReward } from "@/server/engagement";
import { EarnPoints } from "@/components/reward/EarnPoints";
import { useT } from "@/lib/i18n";
import { cn, formatNumber } from "@/lib/utils";
import { formatDateLocale } from "@/lib/datetime";
import type {
  ActionResult,
  RedeemResult,
  RewardCard,
  RewardScreenData,
} from "./types";
import { SmoothPanel } from "@/components/ui/SmoothPanel";

const pictureOf = rewardPicture;

/**
 * The reward catalogue and the viewer's own redemption history.
 *
 * Nothing on this screen decides anything. The balance is the ledger's sum, the
 * stock figure is the catalogue row, and the Redeem button only *offers* — the
 * server action re-reads price, balance and stock inside a transaction and is
 * free to refuse. Disabling the button is a courtesy to the person, not a
 * control: a refusal comes back as a sentence in their language.
 */
export function RewardScreen({ data }: { data: RewardScreenData }) {
  const { t, tt, lang } = useT();
  const [tab, setTab] = useState<"stock" | "history">("stock");
  const [pending, setPending] = useState<RewardCard | null>(null);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [busy, startTransition] = useTransition();

  const { balance, spent, totalEarned, redeemedCount, rewards, history } = data;

  /** "500 points" / "500 คะแนน" — the same phrase appears in four places. */
  const points = (n: number) =>
    tt(`${formatNumber(n)} points`, `${formatNumber(n)} คะแนน`);

  const name = (r: { nameEn: string; nameTh: string | null }) =>
    lang === "th" ? (r.nameTh ?? r.nameEn) : r.nameEn;

  const visibleHistory = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter((r) =>
      `${r.nameEn} ${r.nameTh ?? ""}`.toLowerCase().includes(q),
    );
  }, [history, query]);

  function confirmRedeem() {
    const reward = pending;
    if (!reward) return;
    setPending(null);
    startTransition(async () => {
      const res: RedeemResult = await redeemReward({ rewardId: reward.id });
      setResult(res);
      if (res.ok) setTab("history");
    });
  }

  return (
    <div className="mx-auto max-w-[1200px] p-6 lg:p-10">
      <PageHeading title={t("nav.reward")} />

      <ResultBanner result={result} onDismiss={() => setResult(null)} />

      {/* ----------------------------------------------------------- banner */}
      {/* the same art as the course overview's banner (owner, 2026-12-20): the
          picture, its way ending at a vector treasure chest, washed only lightly from the left, so it still stands apart from the page (owner, 2026-12-20) */}
      <div className="keep-light relative isolate overflow-hidden rounded-3xl px-6 py-8 text-ink ring-1 ring-[#b9d8e8] sm:px-10 sm:py-10">
        <RewardScene className="absolute inset-0 -z-10 size-full" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-white/55 via-white/20 to-white/0 max-md:from-white/65 max-md:via-white/40" />
        <p className="text-sm font-bold text-muted">{tt("Points remaining", "คะแนนคงเหลือ")}</p>
        {/* after a redemption the balance counts down to its new value, so
            spending points is seen, not just stated */}
        <p className="mt-0.5 text-5xl font-bold tabular-nums tracking-tight sm:text-6xl">
          <AnimatedNumber value={balance} duration={600} format={(n) => formatNumber(Math.round(n))} />
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-full bg-white/90 px-3 py-1.5 tabular-nums shadow-[0_1px_3px_rgb(16_24_40/.08)]">
            {tt("Earned", "ได้รับทั้งหมด")} {formatNumber(totalEarned)}
          </span>
          <span className="rounded-full bg-white/90 px-3 py-1.5 tabular-nums shadow-[0_1px_3px_rgb(16_24_40/.08)]">
            {tt("Spent", "ใช้ไป")} {formatNumber(spent)}
          </span>
          <span className="rounded-full bg-white/90 px-3 py-1.5 tabular-nums shadow-[0_1px_3px_rgb(16_24_40/.08)]">
            {tt(`${redeemedCount} redeemed`, `แลกแล้ว ${redeemedCount} ชิ้น`)}
          </span>
        </div>
      </div>


      {/* ------------------------------------------------------------- tabs */}
      <div className="mt-6">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: "stock", label: tt("Rewards", "รายการของรางวัล") },
            { value: "history", label: tt("History", "ประวัติการแลก") },
          ]}
        />
      </div>

      <SmoothPanel swapKey={tab}>
        {tab === "stock" ? (
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rewards.map((r) => {
              const affordable = balance >= r.points;
              const disabled = !affordable || r.stock === 0 || busy;
              return (
                <div key={r.id} className="reward-card group flex flex-col overflow-hidden rounded-[22px] border border-line bg-[var(--color-card)]">
                  {/* a real photo of the reward, edge to edge (owner, 2026-12-19) */}
                  <div className="aspect-[16/9] overflow-hidden bg-surface">
                    <img src={pictureOf(r.image)} alt="" aria-hidden loading="lazy" className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <p className="text-base font-bold leading-snug text-ink">{name(r)}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {r.stock === 0
                        ? t("status.outOfStock")
                        : tt(`${r.stock} left`, `เหลือ ${r.stock} ชิ้น`)}
                    </p>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                      <span className="text-lg font-bold tabular-nums text-ink">{points(r.points)}</span>
                      <Button
                        size="sm"
                        disabled={disabled}
                        onClick={() => setPending(r)}
                        className="shrink-0 whitespace-nowrap"
                      >
                        {t("action.redeem")}
                      </Button>
                    </div>
                    {!affordable && r.stock !== 0 ? (
                      <p className="mt-2 text-xs font-medium text-muted">
                        {tt(
                          `${formatNumber(r.points - balance)} more points to go`,
                          `ขาดอีก ${formatNumber(r.points - balance)} คะแนน`,
                        )}
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {rewards.length === 0 ? (
              <Card className="sm:col-span-2 lg:col-span-3">
                <EmptyState
                  title={tt("The catalogue is empty", "ยังไม่มีของรางวัลในรายการ")}
                  hint={tt(
                    "An administrator has not published any rewards yet.",
                    "ผู้ดูแลระบบยังไม่ได้เพิ่มของรางวัล",
                  )}
                />
              </Card>
            ) : null}
          </div>
        ) : (
          <Card className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div className="relative min-w-[220px] flex-1">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tt("Search redemption details", "ค้นหารายการที่แลก")}
                  aria-label={tt(
                    "Search redemption history",
                    "ค้นหาประวัติการแลกของรางวัล",
                  )}
                  className="pl-9"
                />
              </div>
              <Pill tone="brand">
                {tt(
                  `${visibleHistory.length} ${visibleHistory.length === 1 ? "record" : "records"}`,
                  `${visibleHistory.length} รายการ`,
                )}
              </Pill>
            </div>

            {visibleHistory.length ? (
              <div className="overflow-x-auto px-5 pb-5">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className="py-2 font-medium">{t("label.date")}</th>
                      <th className="py-2 font-medium">
                        {tt("Redemption details", "รายการที่แลก")}
                      </th>
                      <th className="py-2 font-medium">{tt("Points", "คะแนนที่ใช้")}</th>
                      <th className="py-2 text-right font-medium">{t("label.status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleHistory.map((row) => (
                      <tr key={row.id} className="border-b border-line/60 last:border-0">
                        <td className="py-3 text-muted">
                          {/* the day in Bangkok: the UTC date was a day behind before 7 in the morning */}
                          {formatDateLocale(row.createdAt, lang === "th" ? "th-TH" : "en-GB")}
                        </td>
                        <td className="py-3 font-medium text-ink">{name(row)}</td>
                        <td className="py-3 text-muted">{points(row.points)}</td>
                        <td className="py-3 text-right">
                          <Pill
                            tone={
                              row.status === "DELIVERED"
                                ? "success"
                                : row.status === "CANCELLED"
                                  ? "danger"
                                  : "warn"
                            }
                          >
                            {row.status === "DELIVERED"
                              ? t("status.delivered")
                              : row.status === "CANCELLED"
                                ? tt("Cancelled — refunded", "ยกเลิก — คืนคะแนนแล้ว")
                                : t("status.preparing")}
                          </Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title={tt("No redemptions yet", "ยังไม่มีการแลกของรางวัล")}
                hint={tt("Redeem something from the Rewards tab and it will show up here.",
                  "เลือกแลกของรางวัลจากแท็บรายการของรางวัล แล้วรายการจะแสดงที่นี่",
                )}
              />
            )}
          </Card>
        )}
      </SmoothPanel>

      {/* ------------------------------------------------------- point rules: after what they buy */}
      <div className="mt-8">
        <EarnPoints data={data.earn} />
      </div>

      <Modal
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        title={tt("Confirm redemption", "ยืนยันการแลกของรางวัล")}
        subtitle={tt(
          "The points are deducted as soon as you confirm. HROD will arrange delivery.",
          "คะแนนจะถูกหักทันทีที่ยืนยัน และฝ่าย HROD จะดำเนินการส่งของรางวัลให้",
        )}
        footer={
          <>
            <Button variant="outline" onClick={() => setPending(null)}>
              {t("action.cancel")}
            </Button>
            <Button onClick={confirmRedeem} disabled={busy}>
              {tt("Confirm redeem", "ยืนยันการแลก")}
            </Button>
          </>
        }
      >
        {pending ? (
          <div className="space-y-3 text-sm">
            <p className="text-ink">
              {tt("Redeem", "แลก")}{" "}
              <span className="font-bold">{name(pending)}</span> {tt("for", "ด้วย")}{" "}
              <span className="font-bold">{points(pending.points)}</span>
              {tt("?", " ใช่หรือไม่?")}
            </p>
            <div className="rounded-lg bg-surface px-4 py-3 text-muted">
              <div className="flex justify-between gap-3">
                <span>{tt("Current balance", "คะแนนคงเหลือปัจจุบัน")}</span>
                <span className="font-medium text-ink">{formatNumber(balance)}</span>
              </div>
              <div className="mt-1 flex justify-between gap-3">
                <span>{tt("Balance after", "คงเหลือหลังแลก")}</span>
                <span className="font-medium text-brand">
                  {formatNumber(balance - pending.points)}
                </span>
              </div>
              <div className="mt-1 flex justify-between gap-3">
                <span>{tt("Stock left after", "คงเหลือในสต๊อกหลังแลก")}</span>
                <span className="font-medium text-ink">
                  {Math.max(0, pending.stock - 1)}
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
