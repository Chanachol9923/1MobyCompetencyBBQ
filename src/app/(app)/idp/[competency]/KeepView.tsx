"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Flag } from "lucide-react";
import { Coin } from "@/components/reward/Coin";
import { BIOMES, type Biome } from "@/components/idp/biomes";
import { GuardianArt } from "@/components/idp/KeepArt";
import { ConquestScene, conquestSeen } from "@/components/idp/ConquestScene";
import { KeepWalk } from "@/components/idp/KeepWalk";
import { ChestArt } from "@/components/learning/journey/ChestArt";
import { ChestScene } from "@/components/learning/journey/ChestScene";
import { useFresh } from "@/components/learning/journey/useFresh";
import { pick } from "@/components/learning/model";
import { BackLink } from "@/components/ui/BackLink";
import { useT } from "@/lib/i18n";
import { useUi } from "@/lib/ui-state";
import { cn } from "@/lib/utils";
import type { CertificateOption, IdpGoalView } from "@/server/learning";
import type { KeepInside, Quest } from "@/server/plan-world";
import { openPlanChestAction } from "../actions";
import { ACTIVITY_LABEL, GoalDetails, goalDate } from "../GoalDetails";
import { StatusPill } from "../GoalTimeline";
import { daysLeft, goalStatus } from "../status";

/**
 * Inside a landmark: the trail goes through the plan's courses up to the
 * summit at the far end (`KeepWalk`). Every stop finished is a step up; at the
 * top the big chest is the person's.
 */
export function KeepView({
  inside,
  shape,
  quest,
  certificates,
}: {
  inside: KeepInside;
  /** which building it is on the map, so the room inside belongs to it */
  shape: number;
  /** what comes after it, for the moment it falls */
  quest: Quest;
  certificates: CertificateOption[];
}) {
  const { tt, lang } = useT();
  const router = useRouter();
  const { notify } = useUi();
  const { keep, goals, steps, hoard, collected, ahead } = inside;
  /** each stop on the trail is one course (owner, 2026-12-19), so the way up counts courses */
  const coursesDone = steps.filter((s) => s.state === "complete").length;
  const biome = BIOMES[keep.group];
  const fresh = useFresh(`keep-${keep.competencyId}`, steps);
  const counter = useRef<HTMLDivElement>(null);
  const stripCounter = useRef<HTMLSpanElement>(null);
  /** a course's chest, or null for the big one */
  const [opening, setOpening] = useState<{ courseId: string | null; points: number } | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);

  // the last stop was finished somewhere else: the scene plays on the way in, once
  const [conquest, setConquest] = useState(false);
  /** the scene is about to play: the big chest is opened in it */
  const [awaited, setAwaited] = useState(false);
  useEffect(() => {
    if (quest.state !== "cleared" || conquestSeen(quest.id)) return;
    setAwaited(true);
    const id = window.setTimeout(() => {
      setConquest(true);
      setAwaited(false);
    }, 1500);
    return () => window.clearTimeout(id);
  }, [quest.id, quest.state]);
  const closeConquest = useCallback(() => setConquest(false), []);

  const name = pick(lang, keep.nameEn, keep.nameTh);
  const won = keep.state === "cleared";
  const chests = steps.filter((s) => s.chest).length + (hoard.points ? 1 : 0);
  const opened = steps.filter((s) => s.chest?.state === "opened").length + (hoard.points && hoard.state === "opened" ? 1 : 0);

  // the next thing to do, the same one the trail points at
  const waiting = steps.find((s) => s.chest?.state === "ready");
  const step = steps.find((s) => s.stops.some((n) => n.state === "current"));
  const stop = step?.stops.find((n) => n.state === "current");
  const blocked = stop ? undefined : steps.find((s) => s.missing.length && s.state === "locked")?.missing[0];
  const nextName = !stop
    ? null
    : stop.kind === "PRE"
      ? tt("Pre-test", "แบบทดสอบก่อนเรียน")
      : stop.kind === "POST"
        ? tt("Post-test", "แบบทดสอบหลังเรียน")
        : pick(lang, stop.titleEn ?? "", stop.titleTh);

  const openChest = useCallback(
    async (courseId: string | null) => {
      const res = await openPlanChestAction({ key: keep.key, courseId }).catch(() => null);
      if (!res?.ok) {
        notify(
          res?.error === "not_complete"
            ? tt("There is still something to finish before this.", "ยังมีบางอย่างต้องทำให้เสร็จก่อน")
            : res?.error === "not_authorised"
              ? tt("Your session ended. Sign in again.", "หมดเวลาใช้งานแล้ว เข้าสู่ระบบอีกครั้ง")
              : tt("Could not open it. Please try again.", "เปิดไม่สำเร็จ ลองใหม่อีกครั้ง"),
          "error",
        );
        return null;
      }
      router.refresh();
      return res.points;
    },
    [keep.key, notify, router, tt],
  );

  const back = <BackLink land={biome.id} href={`/idp?land=${keep.group.toLowerCase()}`} className="rounded-full bg-white/90 px-3.5 py-1.5 !text-ink shadow hover:bg-white" />;
  const big = "flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-left text-sm font-bold text-white transition-transform active:translate-y-0.5";

  return (
    <div className="relative isolate -mb-16 flex min-h-full flex-col pb-16 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:pb-0" style={{ background: biome.deep }}>
      {opening ? (
        <ChestScene
          home={() =>
            [counter.current, stripCounter.current].find((el) => {
              const box = el?.getBoundingClientRect();
              return box && box.height > 0 && box.bottom > 60 && box.top < window.innerHeight;
            }) ?? null
          }
          open={async () => {
            const points = await openChest(opening.courseId);
            return points === null ? null : points || opening.points;
          }}
          onClose={() => setOpening(null)}
        />
      ) : null}

          <aside className="relative z-10 space-y-4 px-4 pb-6 pt-4 lg:sticky lg:top-[76px] lg:col-start-2 lg:row-start-1 lg:mr-8 lg:max-h-[calc(100dvh-100px)] lg:self-start lg:overflow-y-auto lg:rounded-2xl lg:p-0">
            <div className="lg:hidden">{back}</div>
            <div className="overflow-hidden rounded-2xl bg-white shadow-[0_14px_36px_rgb(0_0_0/.3)]">
              <div className="relative flex items-end gap-3 overflow-hidden p-4 pb-3 text-white" style={{ background: `linear-gradient(150deg, ${biome.main}, ${biome.deep})` }}>
                <div className="relative w-24 shrink-0">
                  <div className={cn(fresh.length ? "animate-pop" : undefined)} key={fresh.length}>
                    <GuardianArt id={biome.id} asleep={won} className="w-full" />
                  </div>
                  {fresh.length ? (
                    <b aria-hidden className="animate-hit-points absolute -top-1 left-1/2 text-2xl text-[#ffe14d] [text-shadow:0_2px_0_rgb(0_0_0/.5)]">
                      +{fresh.length}
                    </b>
                  ) : null}
                </div>
                <div className="min-w-0 pb-1">
                  <p className="text-xs text-white/85">{pick(lang, biome.nameEn, biome.nameTh)}</p>
                  <h1 className="text-lg font-bold leading-snug">{name}</h1>
                </div>
              </div>

              <div className="space-y-4 p-4">
                <GuardianLife biome={biome} total={steps.length} left={steps.length - coursesDone} percent={keep.percent} struck={0} won={won} />

                <dl className="grid grid-cols-2 gap-2">
                  <div ref={counter} className="rounded-xl bg-[#fff6dc] px-3 py-2">
                    <dt className="flex items-center gap-1.5 text-xs text-[#8a5200]">
                      <Coin size={13} /> {tt("Points here", "คะแนนที่เก็บได้")}
                    </dt>
                    <dd className="text-xl font-bold tabular-nums leading-tight text-ink">{collected}</dd>
                    {ahead ? <dd className="text-xs tabular-nums text-muted">{tt(`${ahead} still ahead`, `รออยู่อีก ${ahead}`)}</dd> : null}
                  </div>
                  <div className="rounded-xl bg-surface px-3 py-2">
                    <dt className="flex items-center gap-1.5 text-xs text-muted">
                      <ChestArt className="w-4" /> {tt("Chests opened", "หีบที่เปิดแล้ว")}
                    </dt>
                    <dd className="text-xl font-bold tabular-nums leading-tight text-ink">
                      {opened}
                      <span className="text-sm text-muted">/{chests}</span>
                    </dd>
                  </div>
                </dl>

                {waiting || (hoard.state === "ready" && hoard.points) ? (
                  <button
                    type="button"
                    className={cn(big, "justify-center bg-[#ffb81f] !text-[#4a2c00]")}
                    onClick={() =>
                      setOpening(waiting ? { courseId: waiting.courseId, points: waiting.chest!.points } : { courseId: null, points: hoard.points })
                    }
                  >
                    {tt("Open the chest", "เปิดหีบ")} +{waiting ? waiting.chest!.points : hoard.points}
                  </button>
                ) : stop && step ? (
                  <Link
                    href={stop.kind === "PRE" ? `/lms/${step.slug}?test=pre` : stop.kind === "POST" ? `/lms/${step.slug}?test=1` : `/lms/${step.slug}?chapter=${stop.id}`}
                    data-travel={biome.id}
                    className={big}
                    style={{ background: biome.main }}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-normal text-white/85">
                        {tt("Next", "ต่อไป")} · {pick(lang, step.titleEn, step.titleTh)}
                      </span>
                      <span className="block truncate">{nextName}</span>
                    </span>
                    <ArrowRight size={18} className="shrink-0" />
                  </Link>
                ) : blocked ? (
                  <Link href={`/lms/${blocked.slug}`} data-travel={biome.id} className={big} style={{ background: biome.main }}>
                    <span className="min-w-0">
                      <span className="block text-xs font-normal text-white/85">{tt("First finish", "ต้องเรียนให้จบก่อน")}</span>
                      <span className="block truncate">{pick(lang, blocked.titleEn, blocked.titleTh)}</span>
                    </span>
                    <ArrowRight size={18} className="shrink-0" />
                  </Link>
                ) : null}
              </div>
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-[0_14px_36px_rgb(0_0_0/.3)]">
              <h2 className="text-sm font-bold text-ink">{tt("Goals on this trail", "เป้าหมายในเส้นทางนี้")}</h2>
              <ul className="mt-2 divide-y divide-line">
                {goals.map((g) => (
                  <Goal key={g.id} goal={g} onOpen={() => setDetailsId(g.id)} />
                ))}
              </ul>
            </div>
          </aside>

          <div className="min-w-0 lg:col-span-2 lg:col-start-1 lg:row-start-1">
            <KeepWalk
              inside={inside}
              biome={biome}
              shape={shape}
              fresh={fresh}
              back={back}
              held={opening !== null || conquest || awaited}
              strip={
                <div className="flex items-center gap-3 rounded-2xl bg-white/95 px-3.5 py-2 text-ink shadow">
                  <b className="min-w-0 flex-1 truncate text-sm">{name}</b>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums">
                    <Flag size={13} style={{ color: biome.main }} />
                    {coursesDone}/{steps.length}
                  </span>
                  <span ref={stripCounter} className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums">
                    <Coin size={13} /> {collected}
                  </span>
                </div>
              }
              onChest={(s) => setOpening({ courseId: s.courseId, points: s.chest!.points })}
              onHoard={() => setOpening({ courseId: null, points: hoard.points })}
            />
          </div>

      {conquest ? <ConquestScene quest={quest} onClose={closeConquest} /> : null}
      <GoalDetails goal={goals.find((g) => g.id === detailsId) ?? null} certificates={certificates} onClose={() => setDetailsId(null)} />
    </div>
  );
}

/** How far up the trail the person is, in courses; the bar also moves within a course. */
function GuardianLife({ biome, total, left, percent, struck, won }: { biome: Biome; total: number; left: number; percent: number; struck: number; won: boolean }) {
  const { tt } = useT();
  const before = Math.max(0, percent - (struck / Math.max(1, total)) * 100);
  const [up, setUp] = useState(before);
  useEffect(() => {
    setUp(before);
    const wait = window.setTimeout(() => setUp(percent), struck ? 800 : 0);
    return () => window.clearTimeout(wait);
  }, [before, percent, struck]);
  return (
    <div>
      <p className="flex items-center justify-between gap-3 text-sm">
        <span className="truncate font-medium text-ink">{tt("Way to the summit", "เส้นทางสู่ยอด")}</span>
        <b className="shrink-0 tabular-nums text-ink">
          {total - left}/{total}
        </b>
      </p>
      <div
        role="meter"
        aria-label={tt("Courses done on the way to the summit", "คอร์สที่เรียนจบแล้วบนเส้นทางนี้")}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={total - left}
        className="mt-1.5 h-3.5 overflow-hidden rounded-full bg-line"
      >
        <i className="block h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${up}%`, background: biome.main }} />
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {won
          ? tt("Completed. This competency is at the expected level.", "เรียนครบแล้ว สมรรถนะนี้ถึงระดับที่คาดหวังแล้ว")
          : tt(`${left} ${left === 1 ? "course" : "courses"} to the top.`, `อีก ${left} คอร์สถึงยอด`)}
      </p>
    </div>
  );
}

function Goal({ goal: g, onOpen }: { goal: IdpGoalView; onOpen: () => void }) {
  const { tt, lang } = useT();
  const status = goalStatus(g);
  const left = daysLeft(g);
  const course = g.courses.find((c) => c.inPlan);
  return (
    <li id={`goal-${g.id}`} className="rounded-lg py-3 last:pb-0">
      <p className="text-sm font-medium leading-snug text-ink">
        {course ? pick(lang, course.titleEn, course.titleTh) : tt(ACTIVITY_LABEL[g.activity].en, ACTIVITY_LABEL[g.activity].th)}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <StatusPill status={status} />
        <span className="tabular-nums">{tt(`Level ${g.fromLevel} → ${g.toLevel}`, `ระดับ ${g.fromLevel} → ${g.toLevel}`)}</span>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className={cn("flex items-center gap-1.5 text-xs", status === "overdue" ? "font-medium text-accent" : "text-muted")}>
          <CalendarDays size={13} className="shrink-0" />
          {tt(`Due ${goalDate(g.dueDate, lang)}`, `ครบกำหนด ${goalDate(g.dueDate, lang)}`)}
          {status === "complete"
            ? null
            : status === "overdue"
              ? tt(` · ${-left} days overdue`, ` · เลยกำหนด ${-left} วัน`)
              : tt(` · ${left} days left`, ` · เหลือ ${left} วัน`)}
        </span>
        <button type="button" onClick={onOpen} className="min-h-8 shrink-0 text-xs font-medium text-brand hover:underline max-lg:min-h-11">
          {course ? tt("Details", "รายละเอียด") : tt("Attach evidence", "แนบหลักฐาน")}
        </button>
      </div>
    </li>
  );
}
