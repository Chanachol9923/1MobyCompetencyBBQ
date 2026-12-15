"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Coffee,
  CupSoda,
  FileText,
  Flame,
  Gem,
  Gift,
  Lightbulb,
  Search,
  Shirt,
  ShoppingCart,
  Star,
  Target,
  UserCheck,
} from "lucide-react";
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
import { LMS_POINTS } from "@/components/learning/model";
import { STREAK_DAY_POINTS } from "@/lib/streak";
import { useT } from "@/lib/i18n";
import { cn, formatNumber } from "@/lib/utils";
import type {
  ActionResult,
  RedeemResult,
  RewardCard,
  RewardScreenData,
} from "./types";
import { SmoothPanel } from "@/components/ui/SmoothPanel";

/** What earns points. The amounts are the ones the server pays. */
function pointRules(badge: RewardScreenData["badgePoints"]) {
  const range = badge.min < badge.max ? `${badge.min}–${badge.max}` : String(badge.max);
  return [
    { icon: BookOpen, points: LMS_POINTS.chapter, en: "Finish a course chapter", th: "เรียนจบ 1 บทในคอร์ส" },
    { icon: ClipboardList, points: LMS_POINTS.preTest, en: "Take a pre-test", th: "ทำแบบทดสอบก่อนเรียน" },
    { icon: CheckCircle2, points: LMS_POINTS.postTest, en: "Pass a post-test", th: "ผ่านแบบทดสอบหลังเรียน" },
    { icon: Flame, points: STREAK_DAY_POINTS, en: "Feed the fire each day, and more at every milestone", th: "เติมไฟทุกวัน และรับก้อนใหญ่เมื่อถึงหมุดหมาย" },
    { icon: UserCheck, points: badge.selfAssessment, en: "Submit your self assessment, every cycle", th: "ส่งแบบประเมินตนเอง ได้ทุกรอบ" },
    { icon: Award, points: range, en: "Receive a badge, depending on the badge", th: "ได้รับเหรียญตรา ตามแต่ละเหรียญ" },
    { icon: FileText, points: LMS_POINTS.document, en: "Read a document to the last page", th: "อ่านเอกสารจนจบ" },
    { icon: Target, points: LMS_POINTS.idpGoal, en: "Complete a development goal (IDP)", th: "ทำเป้าหมายในแผนพัฒนาสำเร็จ" },
  ].filter((r) => r.points && r.points !== "0");
}

const REWARD_ICON: Record<string, typeof Coffee> = {
  voucher: Coffee,
  gold: Gem,
  tshirt: Shirt,
  tumbler: CupSoda,
};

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
      <div className="rounded-xl bg-gradient-to-r from-ink to-brand px-6 py-6 text-white shadow-[0_2px_10px_rgba(16,24,40,.12)]">
        <p className="text-xl font-medium sm:text-2xl">
          {tt("Points remaining", "คะแนนคงเหลือ")}
        </p>
        {/* after a redemption the balance counts down to its new value, so
            spending points is seen, not just stated */}
        <p className="mt-1 text-4xl font-bold tabular-nums sm:text-5xl">
          <AnimatedNumber value={balance} duration={600} format={(n) => formatNumber(Math.round(n))} />
        </p>
        <p className="mt-2 text-xs text-white/75">
          {tt(
            "Earn points by finishing courses, assessments and your development plan, then spend them below.",
            "สะสมคะแนนจากการเรียนจบหลักสูตร การทำแบบประเมิน และแผนพัฒนา แล้วนำมาแลกของรางวัลด้านล่าง",
          )}
        </p>
      </div>

      {/* ------------------------------------------------------------ stats */}
      <div className="mt-5 grid gap-5 sm:grid-cols-3">
        <StatTile
          icon={<Star size={20} />}
          label={tt("Total points", "คะแนนสะสมทั้งหมด")}
          value={formatNumber(totalEarned)}
          hint={tt("Everything you have earned", "คะแนนทั้งหมดที่เคยได้รับ")}
        />
        <StatTile
          icon={<ShoppingCart size={20} />}
          label={tt("Points spent", "คะแนนที่ใช้ไป")}
          value={formatNumber(spent)}
          hint={tt("Used on rewards", "ใช้แลกของรางวัลไปแล้ว")}
        />
        <StatTile
          icon={<Gift size={20} />}
          label={tt("Rewards redeemed", "ของรางวัลที่แลกแล้ว")}
          value={String(redeemedCount)}
        />
      </div>

      {/* ------------------------------------------------------- point rules */}
      <div className="mt-5 rounded-xl bg-brand-tint/60 p-5">
        <p className="flex items-center gap-2 text-base font-medium text-ink">
          <Lightbulb size={18} className="shrink-0 text-amber" />
          {tt("How to earn points", "วิธีสะสมคะแนน")}
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {pointRules(data.badgePoints).map((rule) => {
            const Icon = rule.icon;
            return (
              <div
                key={rule.en}
                className="flex items-center gap-3 rounded-lg border border-line/70 bg-white px-4 py-3"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-tint text-brand">
                  <Icon size={18} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">+{rule.points}</p>
                  <p className="text-xs text-muted">
                    {tt(rule.en, rule.th)}
                  </p>
                </div>
              </div>
            );
          })}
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
              const Icon = REWARD_ICON[r.image ?? ""] ?? Gift;
              return (
                <Card key={r.id} className="flex flex-col overflow-hidden">
                  <div
                    className={cn(
                      "grid h-36 place-items-center bg-gradient-to-br text-white",
                      r.tone ?? "from-[#006bff] to-[#0b1b3f]",
                    )}
                  >
                    <Icon size={52} strokeWidth={1.2} />
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <p className="text-sm font-medium text-ink">{name(r)}</p>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-base font-medium text-ink">{points(r.points)}</p>
                        <p className="text-xs text-muted">
                          {tt(`${r.stock} ${r.stock === 1 ? "item" : "items"} in stock`,
                            `คงเหลือ ${r.stock} ชิ้น`,
                          )}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        disabled={disabled}
                        onClick={() => setPending(r)}
                        className="shrink-0 whitespace-nowrap"
                      >
                        {t("action.redeem")}
                      </Button>
                    </div>
                    {!affordable || r.stock === 0 ? (
                      <p className="mt-2 text-xs text-accent">
                        {r.stock === 0
                          ? t("status.outOfStock")
                          : tt(
                              `Need ${formatNumber(r.points - balance)} more points`,
                              `ต้องการอีก ${formatNumber(r.points - balance)} คะแนน`,
                            )}
                      </p>
                    ) : null}
                  </div>
                </Card>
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
                  `${visibleHistory.length} records`,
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
                          {row.createdAt.slice(0, 10).split("-").reverse().join(" / ")}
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

function StatTile({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card className="flex items-center gap-4 p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-brand-tint text-brand">
        {icon}
      </span>
      <div className="min-w-0">
        {/* no truncate — Thai labels run longer and must be allowed to wrap */}
        <p className="text-sm text-muted">{label}</p>
        <p className="text-2xl font-bold text-ink">{value}</p>
        {hint ? <p className="text-[11px] text-line-2">{hint}</p> : null}
      </div>
    </Card>
  );
}
