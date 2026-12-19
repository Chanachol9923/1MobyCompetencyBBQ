"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText, Sparkles } from "lucide-react";
import { Card, Pill, Progress } from "@/components/ui";
import { BackLink } from "@/components/ui/BackLink";
import { DocumentPanel } from "@/components/learning/DocumentPanel";
import { pick } from "@/components/learning/model";
import { formatBytes, type DocumentCard } from "@/components/learning/media-types";
import { useT } from "@/lib/i18n";

/** A document on a page of its own, for someone sent straight to it. */
export function DocumentReaderView({ doc, points }: { doc: DocumentCard; /** paid on the last page */ points: number }) {
  const { tt, lang } = useT();
  const [page, setPage] = useState(doc.lastPage);
  const [pages, setPages] = useState(doc.pages);
  const [completed, setCompleted] = useState(doc.completed);

  const title = pick(lang, doc.titleEn, doc.titleTh);
  const description = doc.descriptionEn ? pick(lang, doc.descriptionEn, doc.descriptionTh) : null;

  const percent = completed ? 100 : Math.round((page / Math.max(1, pages)) * 100);

  return (
    <div className="mx-auto max-w-[1200px] p-4 sm:p-6 lg:p-10">
      <BackLink href={doc.course ? `/lms/${doc.course.slug}` : "/lms"} className="mb-3" />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <h1 className="mb-3 text-xl font-bold tracking-tight text-ink sm:text-2xl">{title}</h1>
          <DocumentPanel
            doc={doc}
            onPage={(p, total) => {
              setPage(p);
              setPages(total);
            }}
            onFinished={() => setCompleted(true)}
          />
        </div>

        <aside className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <span className="grid size-9 place-items-center rounded-lg bg-brand-tint text-brand">
                <FileText size={18} />
              </span>
              <div className="min-w-0 text-xs text-muted">
                <p>
                  {pages} {tt("pages", "หน้า")} · {formatBytes(doc.fileBytes)}
                </p>
                <p>PDF</p>
              </div>
              {completed ? (
                <Pill tone="success" className="ml-auto">
                  {tt("Finished", "อ่านจบแล้ว")}
                </Pill>
              ) : null}
            </div>

            <div className="mt-4">
              <div className="mb-1 flex justify-between text-[11px] text-muted">
                <span>
                  {tt("Page", "หน้า")} {page} {tt("of", "จาก")} {pages}
                </span>
                <span className="font-medium text-ink">{percent}%</span>
              </div>
              <Progress value={percent} tone={completed ? "success" : "brand"} />
            </div>

            {completed ? (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-success">
                <CheckCircle2 size={14} />
                {tt("You read this to the end.", "คุณอ่านเอกสารนี้จนจบแล้ว")}
              </p>
            ) : points > 0 ? (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                <Sparkles size={14} className="text-amber" />
                {tt(
                  `Reach the last page to earn ${points} points.`,
                  `อ่านถึงหน้าสุดท้ายเพื่อรับ ${points} คะแนน`,
                )}
              </p>
            ) : null}

            {description ? (
              <p className="mt-4 border-t border-line/70 pt-4 text-sm leading-relaxed text-muted">
                {description}
              </p>
            ) : null}

            {doc.competency ? (
              <div className="mt-4">
                <p className="mb-1 text-[11px] font-medium text-muted">
                  {tt("Builds the competency", "ช่วยพัฒนาสมรรถนะ")}
                </p>
                <Pill tone="brand">{pick(lang, doc.competency.nameEn, doc.competency.nameTh)}</Pill>
              </div>
            ) : null}
          </Card>

          {doc.course ? (
            <Link href={`/lms/${doc.course.slug}`} className="block">
              <Card className="group p-4 transition hover:border-brand/40">
                <p className="text-[11px] font-medium text-muted">
                  {tt("Go deeper in the course", "อยากรู้ลึกขึ้น เรียนต่อในคอร์ส")}
                </p>
                <p className="mt-1 flex items-center gap-2 text-sm font-bold text-ink group-hover:text-brand">
                  <span className="min-w-0 flex-1">{pick(lang, doc.course.titleEn, doc.course.titleTh)}</span>
                  <ArrowRight size={16} className="shrink-0" />
                </p>
              </Card>
            </Link>
          ) : null}

        </aside>
      </div>
    </div>
  );
}
