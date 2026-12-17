"use client";

import { useState } from "react";
import Link from "next/link";
import { Award, BookOpen, CheckCircle2, Clapperboard, Route } from "lucide-react";
import { Button, Card, EmptyState, Progress, Tabs } from "@/components/ui";
import { coverClass, coverPicture, isPicture, PASS_MARK, pick } from "@/components/learning/model";
import type { HistoryItem } from "@/components/learning/history-types";
import { formatDateLocale } from "@/lib/datetime";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Filter = "all" | HistoryItem["type"];

const ICON = { course: BookOpen, short: Clapperboard, path: Route } as const;

/** Rows shown before "see all". */
const FIRST = 10;

/** the heading line and every row share these columns */
const COLUMNS = "xl:grid xl:grid-cols-[minmax(0,1fr)_150px_72px_72px_100px_100px_100px] xl:items-center xl:gap-4";

/**
 * The History tab: what this person has studied, latest first. A table on a
 * wide screen; on a narrower one each row is a card that names its own values.
 */
export function HistoryView({ items }: { items: HistoryItem[] }) {
  const { tt } = useT();
  const [filter, setFilter] = useState<Filter>("all");
  const [all, setAll] = useState(false);

  if (!items.length) {
    return (
      <Card>
        <EmptyState
          title={tt("Nothing studied yet", "ยังไม่มีประวัติการเรียน")}
          hint={tt(
            "Finish a chapter or watch a short to the end and it is kept here.",
            "เมื่อเรียนจบบทแรกหรือดู Shorts จนจบ รายการจะแสดงที่นี่",
          )}
        />
      </Card>
    );
  }

  const count = (type: HistoryItem["type"]) => items.filter((i) => i.type === type).length;
  const matching = filter === "all" ? items : items.filter((i) => i.type === filter);
  const shown = all ? matching : matching.slice(0, FIRST);

  return (
    <>
      <Tabs
        className="mb-5 max-w-full overflow-x-auto whitespace-nowrap [scrollbar-width:none]"
        value={filter}
        onChange={(next) => {
          setFilter(next);
          setAll(false);
        }}
        options={[
          { value: "all" as const, label: `${tt("All", "ทั้งหมด")} (${items.length})` },
          { value: "course" as const, label: `${tt("Courses", "หลักสูตร")} (${count("course")})` },
          { value: "short" as const, label: `Shorts (${count("short")})` },
          { value: "path" as const, label: `${tt("Journeys", "เส้นทาง")} (${count("path")})` },
        ]}
      />

      {matching.length ? (
        <Card className="overflow-hidden">
          <div className={cn("border-b border-line bg-surface/60 px-5 py-3 text-xs font-semibold text-muted max-xl:hidden", COLUMNS)}>
            <span>{tt("What you studied", "รายการที่เรียน")}</span>
            <span>{tt("Progress", "ความคืบหน้า")}</span>
            <span>Pre-test</span>
            <span>Post-test</span>
            <span>{tt("Started", "เริ่มเรียน")}</span>
            <span>{tt("Finished", "เรียนจบ")}</span>
            <span>{tt("Certificate", "ใบรับรอง")}</span>
          </div>
          <ul className="divide-y divide-line">
            {shown.map((item) => (
              <HistoryRow key={item.id} item={item} />
            ))}
          </ul>
        </Card>
      ) : (
        <Card>
          <EmptyState title={tt("Nothing here yet", "ยังไม่มีรายการประเภทนี้")} />
        </Card>
      )}

      {matching.length > FIRST ? (
        <div className="mt-5 flex justify-center">
          <Button variant="outline" onClick={() => setAll((v) => !v)}>
            {all ? tt("Show less", "แสดงน้อยลง") : tt(`See all ${matching.length}`, `ดูทั้งหมด ${matching.length} รายการ`)}
          </Button>
        </div>
      ) : null}
    </>
  );
}

function HistoryRow({ item }: { item: HistoryItem }) {
  const { tt, lang } = useT();
  const Icon = ICON[item.type];
  const title = pick(lang, item.titleEn, item.titleTh);
  const date = (iso: string | null) => (iso ? formatDateLocale(iso, lang === "th" ? "th-TH" : "en-GB") : null);
  const typeLabel =
    item.type === "course" ? tt("Course", "หลักสูตร") : item.type === "short" ? "Shorts" : tt("Learning path", "เส้นทางการเรียนรู้");
  const finished = item.completedAt !== null;

  return (
    <li className={cn("px-5 py-4 max-xl:space-y-3", COLUMNS)}>
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={cn(
            "relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-gradient-to-br text-white",
            coverClass(item.cover),
          )}
          style={coverPicture(item.cover)}
        >
          {item.poster ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.poster} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
          ) : isPicture(item.cover) ? null : (
            <Icon size={19} />
          )}
        </span>
        <div className="min-w-0">
          {item.href ? (
            <Link
              href={item.href}
              data-travel={item.type === "short" ? undefined : "sky"}
              className="line-clamp-2 text-sm font-bold text-ink transition-colors hover:text-brand"
            >
              {title}
            </Link>
          ) : (
            <p className="line-clamp-2 text-sm font-bold text-ink">{title}</p>
          )}
          <p className="line-clamp-1 text-xs text-muted">
            {typeLabel}
            {item.partOf ? ` · ${pick(lang, item.partOf.titleEn, item.partOf.titleTh)}` : null}
          </p>
        </div>
      </div>

      <div>
        {finished ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-success">
            <CheckCircle2 size={15} />
            {item.type === "short" ? tt("Watched", "ดูจบแล้ว") : tt("Finished", "เรียนจบแล้ว")}
          </p>
        ) : (
          <>
            <p className="mb-1.5 flex justify-between gap-3 text-xs text-muted">
              <span>{tt(`${item.done} of ${item.total} chapters`, `${item.done}/${item.total} บท`)}</span>
              <span className="font-semibold tabular-nums text-ink">{item.progress}%</span>
            </p>
            <Progress value={item.progress} />
          </>
        )}
      </div>

      {/* on a narrow screen only what there is to say, each with its name */}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 xl:contents">
        <Cell label="Pre-test">{item.preScore === null ? null : `${item.preScore}%`}</Cell>
        <Cell
          label="Post-test"
          className={
            item.postScore === null ? undefined : item.postScore >= PASS_MARK ? "font-bold text-success" : "font-bold text-accent"
          }
        >
          {item.postScore === null ? null : `${item.postScore}%`}
        </Cell>
        <Cell label={tt("Started", "เริ่มเรียน")}>{date(item.startedAt)}</Cell>
        <Cell label={item.type === "short" ? tt("Watched", "ดูจบ") : tt("Finished", "เรียนจบ")}>{date(item.completedAt)}</Cell>
      </dl>

      <div className={cn(!item.certificate && "max-xl:hidden")}>
        {item.certificate ? (
          <Link
            href="/badges#certificates"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline max-xl:min-h-11"
          >
            <Award size={15} /> {tt("View", "ดูใบรับรอง")}
          </Link>
        ) : (
          <span className="text-sm text-line-2">–</span>
        )}
      </div>
    </li>
  );
}

function Cell({ label, className, children }: { label: string; className?: string; children: string | null }) {
  return (
    <div className={cn(children === null && "max-xl:hidden")}>
      <dt className="text-[11px] text-muted xl:sr-only">{label}</dt>
      <dd className={cn("whitespace-nowrap text-sm tabular-nums", children === null ? "text-line-2" : (className ?? "text-ink"))}>
        {children ?? "–"}
      </dd>
    </div>
  );
}
